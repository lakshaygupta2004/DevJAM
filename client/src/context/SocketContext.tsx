import { DrawingData, ACTIVITY_STATE } from "@/types/app"
import { SocketContext as SocketContextType, SocketEvent, SocketId } from "@/types/socket"
import { RemoteUser, USER_STATUS, User } from "@/types/user"
import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react"
import { toast } from "react-hot-toast"
import { io } from "socket.io-client"
import { useAppContext } from "./AppContext"

const SocketContext = createContext<SocketContextType | null>(null)

export const useSocket = (): SocketContextType => {
    const context = useContext(SocketContext)
    if (!context) throw new Error("useSocket must be used within a SocketProvider")
    return context
}

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "https://devjam-backend.onrender.com"

const SocketProvider = ({ children }: { children: ReactNode }) => {
    const { setUsers, setStatus, setCurrentUser, drawingData, setDrawingData, setActivityState } = useAppContext()
    const socket = useMemo(() => io(BACKEND_URL, { autoConnect: false, reconnectionAttempts: 5, timeout: 30000 }), [])
    const requested = useRef<User | null>(null)
    const drawing = useRef(drawingData)
    drawing.current = drawingData

    const joinRoom = useCallback((user: User) => {
        requested.current = { username: user.username.trim(), roomId: user.roomId.trim() }
        setStatus(USER_STATUS.ATTEMPTING_JOIN)
        if (socket.connected) socket.emit(SocketEvent.JOIN_REQUEST, requested.current)
        else socket.connect()
    }, [socket, setStatus])

    const leaveRoom = useCallback(() => {
        requested.current = null
        socket.disconnect()
        setUsers([])
        setDrawingData(null)
        setActivityState(ACTIVITY_STATE.CODING)
        setCurrentUser({ username: "", roomId: "" })
        setStatus(USER_STATUS.DISCONNECTED)
        toast.dismiss()
    }, [socket, setUsers, setDrawingData, setActivityState, setCurrentUser, setStatus])

    useEffect(() => {
        const connect = () => {
            if (requested.current) socket.emit(SocketEvent.JOIN_REQUEST, requested.current)
        }
        const disconnect = () => {
            if (requested.current) setStatus(USER_STATUS.CONNECTING)
        }
        const failure = () => {
            if (!requested.current) return
            toast.dismiss()
            setStatus(USER_STATUS.CONNECTION_FAILED)
            toast.error("Failed to connect to the server. Please try again.")
        }
        const rejection = (message: string) => {
            requested.current = null
            toast.dismiss()
            setStatus(USER_STATUS.INITIAL)
            toast.error(message)
        }
        const usernameExists = () => rejection("That username is already in use in this room.")
        const joinRejected = (payload?: { message?: string }) => rejection(payload?.message || "Unable to join this room.")
        const accepted = ({ user, users }: { user: User; users: RemoteUser[] }) => {
            requested.current = { username: user.username, roomId: user.roomId }
            setCurrentUser(user)
            setUsers(users)
            toast.dismiss()
            setStatus(USER_STATUS.JOINED)
        }
        const left = ({ user }: { user: RemoteUser }) => {
            toast.success(`${user.username} left the room`)
            setUsers(previous => previous.filter(other => other.socketId !== user.socketId))
        }
        const requestDrawing = ({ socketId }: { socketId: SocketId }) => {
            socket.emit(SocketEvent.SYNC_DRAWING, { socketId, drawingData: drawing.current })
        }
        const syncDrawing = ({ drawingData }: { drawingData: DrawingData }) => setDrawingData(drawingData)
        const connectionError = () => {
            if (!socket.active) failure()
        }

        socket.on("connect", connect)
        socket.on("disconnect", disconnect)
        socket.on("connect_error", connectionError)
        socket.io.on("reconnect_failed", failure)
        socket.on(SocketEvent.USERNAME_EXISTS, usernameExists)
        socket.on(SocketEvent.JOIN_REJECTED, joinRejected)
        socket.on(SocketEvent.JOIN_ACCEPTED, accepted)
        socket.on(SocketEvent.USER_DISCONNECTED, left)
        socket.on(SocketEvent.REQUEST_DRAWING, requestDrawing)
        socket.on(SocketEvent.SYNC_DRAWING, syncDrawing)
        return () => {
            socket.off("connect", connect)
            socket.off("disconnect", disconnect)
            socket.off("connect_error", connectionError)
            socket.io.off("reconnect_failed", failure)
            socket.off(SocketEvent.USERNAME_EXISTS, usernameExists)
            socket.off(SocketEvent.JOIN_REJECTED, joinRejected)
            socket.off(SocketEvent.JOIN_ACCEPTED, accepted)
            socket.off(SocketEvent.USER_DISCONNECTED, left)
            socket.off(SocketEvent.REQUEST_DRAWING, requestDrawing)
            socket.off(SocketEvent.SYNC_DRAWING, syncDrawing)
            socket.disconnect()
        }
    }, [socket, setUsers, setStatus, setCurrentUser, setDrawingData])

    return <SocketContext.Provider value={{ socket, joinRoom, leaveRoom }}>{children}</SocketContext.Provider>
}

export { SocketProvider }
export default SocketContext
