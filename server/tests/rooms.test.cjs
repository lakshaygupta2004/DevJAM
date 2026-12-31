const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { io } = require('socket.io-client')

const once = (socket, event) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`Timed out: ${event}`)), 3000)
  socket.once(event, (payload) => { clearTimeout(timer); resolve(payload) })
})
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms))

test('health and room-isolated socket forwarding', { timeout: 15000 }, async (t) => {
  const child = spawn(process.execPath, ['dist/server.js'], {
    env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe']
  })
  t.after(() => child.kill())
  const port = await new Promise((resolve, reject) => {
    let output = ''
    const timer = setTimeout(() => reject(new Error('server did not start')), 4000)
    child.stdout.on('data', chunk => {
      output += chunk
      const match = output.match(/Listening on port (\d+)/)
      if (match) { clearTimeout(timer); resolve(match[1]) }
    })
    child.once('error', reject)
  })
  const url = `http://127.0.0.1:${port}`
  assert.deepEqual(await (await fetch(url + '/health')).json(), { status: 'ok' })
  const join = async (roomId, username) => {
    const socket = io(url, { transports: ['websocket'] })
    t.after(() => socket.disconnect())
    await once(socket, 'connect')
    const accepted = once(socket, 'join-accepted')
    socket.emit('join-request', { roomId, username })
    await accepted
    return socket
  }
  const alice = await join('room-a', 'alice')
  const bob = await join('room-a', 'bob')
  const outsider = await join('room-b', 'outsider')
  const payload = { fileStructure: { id: 'root', name: 'root', type: 'directory', children: [] }, openFiles: [], activeFile: null }
  const received = once(bob, 'sync-file-structure')
  alice.emit('sync-file-structure', { ...payload, socketId: bob.id })
  assert.deepEqual(await received, payload)
  const collision = await join(bob.id, 'collision')
  let leaked = false
  collision.on('sync-drawing', () => { leaked = true })
  collision.on('sync-file-structure', () => { leaked = true })
  const drawing = once(bob, 'sync-drawing')
  alice.emit('sync-drawing', { drawingData: null, socketId: bob.id })
  assert.deepEqual(await drawing, { drawingData: null })
  let duplicate = false
  bob.on('sync-file-structure', () => { duplicate = true })
  alice.emit('sync-file-structure', { ...payload, socketId: bob.id })
  const rejected = once(collision, 'join-rejected')
  collision.emit('join-request', null)
  assert.match((await rejected).message, /valid room/)
  for (const event of ['file-created', 'file-updated', 'file-renamed', 'file-deleted',
    'directory-created', 'directory-updated', 'directory-renamed', 'directory-deleted',
    'sync-file-structure', 'sync-drawing', 'drawing-update', 'send-message', 'typing-start', 'offline', 'online']) {
    alice.emit(event, null)
  }
  alice.emit('file-created', { parentDirId: 'root', newFile: { id: 'bad', name: '../secret', type: 'file' } })
  alice.emit('file-updated', { fileId: 'test', newContent: 42 })
  alice.emit('offline', { socketId: bob.id })
  const receivedFile = once(bob, 'file-updated')
  alice.emit('file-updated', { fileId: 'test', newContent: 'hello' })
  assert.deepEqual(await receivedFile, { fileId: 'test', newContent: 'hello' })
  let wrongRoomChat = false
  const wrongRoomListener = () => { wrongRoomChat = true }
  collision.on('receive-message', wrongRoomListener)
  const chat = once(bob, 'receive-message')
  alice.emit('send-message', { message: { id: 'msg', username: 'bob', timestamp: 'fake', message: '  hi  ' } })
  const { message } = await chat
  assert.equal(message.username, 'alice')
  assert.equal(message.message, 'hi')
  assert.ok(Number.isFinite(Date.parse(message.timestamp)))
  await wait(100)
  collision.off('receive-message', wrongRoomListener)
  const collisionPeer = await join(bob.id, 'other')
  let collisionLeak = false
  bob.on('receive-message', () => { collisionLeak = true })
  const collisionChat = once(collision, 'receive-message')
  collisionPeer.emit('send-message', { message: { message: 'only collision room' } })
  assert.equal((await collisionChat).message.username, 'other')
  outsider.on('sync-file-structure', () => { leaked = true })
  outsider.on('sync-drawing', () => { leaked = true })
  alice.emit('sync-file-structure', { ...payload, socketId: outsider.id })
  alice.emit('sync-drawing', { drawingData: {}, socketId: outsider.id })
  await wait(250)
  assert.equal(leaked, false)
  assert.equal(duplicate, false)
  assert.equal(wrongRoomChat, false)
  assert.equal(collisionLeak, false)
  assert.deepEqual(await (await fetch(url + "/health")).json(), { status: "ok" })
})
