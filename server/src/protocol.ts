// Treat Socket.IO events as untrusted, regardless of their frontend TypeScript types.
export const MAX_PACKET_BYTES = 4 * 1024 * 1024
const MAX_CONTENT = 1024 * 1024
const isText = (value: unknown, max: number): value is string =>
    typeof value === "string" && value.length > 0 && value.length <= max
const noControls = (value: string) =>
    !Array.from(value).some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
export const record = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === "object" && !Array.isArray(value)
export const identifier = (value: unknown): value is string =>
    isText(value, 128) && /^[a-zA-Z0-9_-]+$/.test(value)
export const roomName = (value: unknown): value is string =>
    identifier(value) && value.length >= 5
export const username = (value: unknown): value is string =>
    isText(value, 64) && value.trim().length >= 3 && noControls(value)
export const filename = (value: unknown): value is string =>
    isText(value, 255) && value.trim().length > 0 && value !== "." && value !== ".." &&
    noControls(value) && !value.includes("/") && !value.includes("\\")
export const content = (value: unknown): value is string =>
    typeof value === "string" && value.length <= MAX_CONTENT

// Bound recursion, total nodes, and dangerous keys in nested data sent by peers.
export function safeJson(value: unknown): boolean {
    let nodes = 0
    const visit = (item: unknown, depth: number): boolean => {
        if (++nodes > 50000 || depth > 40) return false
        if (item === null || typeof item === "boolean" || typeof item === "string") return true
        if (typeof item === "number") return Number.isFinite(item)
        if (Array.isArray(item)) return item.every(child => visit(child, depth + 1))
        if (!record(item)) return false
        return Object.entries(item).every(([key, val]) =>
            !["__proto__", "constructor", "prototype"].includes(key) && visit(val, depth + 1))
    }
    return visit(value, 0)
}

export function fileTree(value: unknown, expected?: "file" | "directory"): boolean {
    let nodes = 0
    const visit = (item: unknown, depth: number, type?: "file" | "directory"): boolean => {
        if (++nodes > 2000 || depth > 30 || !record(item) || !identifier(item.id) || !filename(item.name)) return false
        if (type && type !== item.type) return false
        if (item.isOpen !== undefined && typeof item.isOpen !== "boolean") return false
        if (item.type === "file") return (item.content === undefined || content(item.content)) && item.children === undefined
        return item.type === "directory" && (item.children === undefined ||
            (Array.isArray(item.children) && item.children.every(child => visit(child, depth + 1))))
    }
    return visit(value, 0, expected)
}

export const fileList = (value: unknown): boolean =>
    Array.isArray(value) && value.length <= 2000 && value.every(item => fileTree(item))
export const drawingSnapshot = (value: unknown): boolean =>
    record(value) && record(value.added) && record(value.updated) && record(value.removed) &&
    Object.values(value.updated).every(item => Array.isArray(item) && item.length === 2 && item.every(record)) &&
    Object.values(value.added).every(record) && Object.values(value.removed).every(record) && safeJson(value)

export const chatText = (value: unknown): value is string =>
    isText(value, 4000) && value.trim().length > 0
export const roomChannel = (id: string) => `collaboration:${id}`
