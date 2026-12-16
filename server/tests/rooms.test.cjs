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
  const payload = { fileStructure: [], openFiles: [], activeFile: null }
  const received = once(bob, 'sync-file-structure')
  alice.emit('sync-file-structure', { ...payload, socketId: bob.id })
  assert.deepEqual(await received, payload)
  let leaked = false
  outsider.on('sync-file-structure', () => { leaked = true })
  outsider.on('sync-drawing', () => { leaked = true })
  alice.emit('sync-file-structure', { ...payload, socketId: outsider.id })
  alice.emit('sync-drawing', { drawingData: {}, socketId: outsider.id })
  await wait(250)
  assert.equal(leaked, false)
})
