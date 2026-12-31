import express from "express"
import dotenv from "dotenv"
import http from "http"
import cors from "cors"
import { randomUUID } from "crypto"
import { SocketEvent } from "./types/socket"
import { USER_CONNECTION_STATUS, User } from "./types/user"
import { Server } from "socket.io"
import path from "path"
import { MAX_PACKET_BYTES, record, identifier, roomName, username, filename, content, safeJson, fileTree, fileList, drawingSnapshot, chatText, roomChannel } from "./protocol"

dotenv.config()

const app = express()
app.disable("x-powered-by")
app.use(express.json({ limit: "64kb" }))
// Set CLIENT_ORIGINS to exact trusted frontend origins in production.
const origins = (process.env.CLIENT_ORIGINS || "").split(",").map(value => value.trim()).filter(Boolean)
const allowedOrigin = (origin: string | undefined) => !origin || !origins.length || origins.includes(origin)
app.use(cors({ origin: (origin, done) => done(null, allowedOrigin(origin)), credentials: false }))
app.use(express.static(path.join(__dirname, "..", "public")))

const server = http.createServer(app)
const io = new Server(server, {
    cors: { origin: (origin, done) => done(null, allowedOrigin(origin)) },
    allowRequest: (request, done) => done(null, allowedOrigin(request.headers.origin)),
    maxHttpBufferSize: MAX_PACKET_BYTES,
    pingTimeout: 60000,
})

const users = new Map<string, User>()
type Transfer = { sender: string; expires: number }
const pendingFiles = new Map<string, Transfer>()
const pendingDrawings = new Map<string, Transfer>()
const roomUsers = (id: string) => [...users.values()].filter(user => user.roomId === id)
function consumeTransfer(transfers: Map<string, Transfer>, sender: string, target: unknown) {
    if (typeof target !== "string") return false
    const pending = transfers.get(target)
    if (!pending || pending.sender !== sender || pending.expires < Date.now()) return false
    if (!users.get(sender) || users.get(sender)?.roomId !== users.get(target)?.roomId) return false
    transfers.delete(target)
    return true
}

io.on("connection", socket => {
    // Bounded per-connection burst; silently discard excess packets instead of crashing other rooms.
    let tokens = 200
    let last = Date.now()
    const allowEvent = () => {
        const now = Date.now()
        tokens = Math.min(200, tokens + (now - last) * 0.1)
        last = now
        if (tokens < 1) return false
        tokens--
        return true
    }
    const onPayload = (event: SocketEvent, handler: (payload: Record<string, unknown>, user: User) => void) => {
        socket.on(event, (payload: unknown) => {
            const user = users.get(socket.id)
            if (!user || !allowEvent() || !record(payload) || !safeJson(payload)) return
            handler(payload, user)
        })
    }
    const broadcast = (user: User, event: SocketEvent, payload: unknown) =>
        socket.broadcast.to(roomChannel(user.roomId)).emit(event, payload)

    socket.on(SocketEvent.JOIN_REQUEST, (payload: unknown) => {
        if (!allowEvent()) return
        if (!record(payload) || !roomName(payload.roomId) || !username(payload.username)) {
            socket.emit(SocketEvent.JOIN_REJECTED, { message: "Use a valid room ID and username." })
            return
        }
        if (users.has(socket.id)) return
        const name = payload.username.trim()
        const roomId = payload.roomId
        const peers = roomUsers(roomId)
        if (peers.some(user => user.username.toLowerCase() === name.toLowerCase())) {
            socket.emit(SocketEvent.USERNAME_EXISTS)
            return
        }
        const user: User = { username: name, roomId, status: USER_CONNECTION_STATUS.ONLINE, cursorPosition: 0, typing: false, socketId: socket.id, currentFile: null }
        users.set(socket.id, user)
        socket.join(roomChannel(roomId))
        if (peers.length) {
            const transfer = { sender: peers[0].socketId, expires: Date.now() + 30000 }
            pendingFiles.set(socket.id, transfer)
            pendingDrawings.set(socket.id, transfer)
        }
        socket.emit(SocketEvent.JOIN_ACCEPTED, { user, users: roomUsers(roomId) })
        broadcast(user, SocketEvent.USER_JOINED, { user })
    })

    socket.on("disconnecting", () => {
        const user = users.get(socket.id)
        if (!user) return
        users.delete(socket.id)
        pendingFiles.delete(socket.id)
        pendingDrawings.delete(socket.id)
        for (const transfers of [pendingFiles, pendingDrawings]) {
            for (const [target, transfer] of transfers) if (transfer.sender === socket.id) transfers.delete(target)
        }
        broadcast(user, SocketEvent.USER_DISCONNECTED, { user })
    })

    onPayload(SocketEvent.SYNC_FILE_STRUCTURE, ({ fileStructure, openFiles, activeFile, socketId }) => {
        if (!fileTree(fileStructure, "directory") || !fileList(openFiles) || (activeFile !== null && !fileTree(activeFile, "file"))) return
        if (!consumeTransfer(pendingFiles, socket.id, socketId)) return
        io.to(socketId as string).emit(SocketEvent.SYNC_FILE_STRUCTURE, { fileStructure, openFiles, activeFile })
    })
    onPayload(SocketEvent.DIRECTORY_CREATED, ({ parentDirId, newDirectory }, user) => {
        if (identifier(parentDirId) && fileTree(newDirectory, "directory")) broadcast(user, SocketEvent.DIRECTORY_CREATED, { parentDirId, newDirectory })
    })
    onPayload(SocketEvent.DIRECTORY_UPDATED, ({ dirId, children }, user) => {
        if (identifier(dirId) && fileList(children)) broadcast(user, SocketEvent.DIRECTORY_UPDATED, { dirId, children })
    })
    onPayload(SocketEvent.DIRECTORY_RENAMED, ({ dirId, newName }, user) => {
        if (identifier(dirId) && filename(newName)) broadcast(user, SocketEvent.DIRECTORY_RENAMED, { dirId, newName })
    })
    onPayload(SocketEvent.DIRECTORY_DELETED, ({ dirId }, user) => {
        if (identifier(dirId)) broadcast(user, SocketEvent.DIRECTORY_DELETED, { dirId })
    })
    onPayload(SocketEvent.FILE_CREATED, ({ parentDirId, newFile }, user) => {
        if (identifier(parentDirId) && fileTree(newFile, "file")) broadcast(user, SocketEvent.FILE_CREATED, { parentDirId, newFile })
    })
    onPayload(SocketEvent.FILE_UPDATED, ({ fileId, newContent }, user) => {
        if (identifier(fileId) && content(newContent)) broadcast(user, SocketEvent.FILE_UPDATED, { fileId, newContent })
    })
    onPayload(SocketEvent.FILE_RENAMED, ({ fileId, newName }, user) => {
        if (identifier(fileId) && filename(newName)) broadcast(user, SocketEvent.FILE_RENAMED, { fileId, newName })
    })
    onPayload(SocketEvent.FILE_DELETED, ({ fileId }, user) => {
        if (identifier(fileId)) broadcast(user, SocketEvent.FILE_DELETED, { fileId })
    })
    for (const event of [SocketEvent.USER_OFFLINE, SocketEvent.USER_ONLINE]) {
        onPayload(event, ({ socketId }, user) => {
            if (socketId !== socket.id) return
            user.status = event === SocketEvent.USER_ONLINE ? USER_CONNECTION_STATUS.ONLINE : USER_CONNECTION_STATUS.OFFLINE
            broadcast(user, event, { socketId: socket.id })
        })
    }
    onPayload(SocketEvent.SEND_MESSAGE, ({ message }, user) => {
        if (!record(message) || !chatText(message.message)) return
        // The server supplies the identity and timestamp, not the remote client.
        broadcast(user, SocketEvent.RECEIVE_MESSAGE, { message: {
            id: identifier(message.id) ? message.id : randomUUID(),
            message: message.message.trim(), username: user.username, timestamp: new Date().toISOString(),
        } })
    })
    onPayload(SocketEvent.TYPING_START, ({ cursorPosition }, user) => {
        if (typeof cursorPosition !== "number" || !Number.isSafeInteger(cursorPosition) || cursorPosition < 0) return
        user.typing = true
        user.cursorPosition = cursorPosition
        broadcast(user, SocketEvent.TYPING_START, { user })
    })
    socket.on(SocketEvent.TYPING_PAUSE, () => {
        const user = users.get(socket.id)
        if (!user || !allowEvent()) return
        user.typing = false
        broadcast(user, SocketEvent.TYPING_PAUSE, { user })
    })
    socket.on(SocketEvent.REQUEST_DRAWING, () => {
        const user = users.get(socket.id)
        if (!user || !allowEvent()) return
        const peer = roomUsers(user.roomId).find(other => other.socketId !== socket.id)
        if (!peer) return
        pendingDrawings.set(socket.id, { sender: peer.socketId, expires: Date.now() + 30000 })
        io.to(peer.socketId).emit(SocketEvent.REQUEST_DRAWING, { socketId: socket.id })
    })
    onPayload(SocketEvent.SYNC_DRAWING, ({ drawingData, socketId }) => {
        if (drawingData !== null && !record(drawingData)) return
        if (!consumeTransfer(pendingDrawings, socket.id, socketId)) return
        io.to(socketId as string).emit(SocketEvent.SYNC_DRAWING, { drawingData })
    })
    onPayload(SocketEvent.DRAWING_UPDATE, ({ snapshot }, user) => {
        if (drawingSnapshot(snapshot)) broadcast(user, SocketEvent.DRAWING_UPDATE, { snapshot })
    })
})

app.get("/health", (_req, res) => res.status(200).json({ status: "ok" }))
app.get("/", (_req, res) => res.sendFile(path.join(__dirname, "..", "public", "index.html")))

const PORT = Number(process.env.PORT ?? 3000)
server.listen(PORT, "0.0.0.0", () => {
    const address = server.address()
    console.log(`Listening on port ${typeof address === "object" && address ? address.port : PORT}`)
})
