import axios, { AxiosInstance } from "axios"

const pollinationsBaseUrl = import.meta.env.VITE_COPILOT_API_URL || "https://text.pollinations.ai"

const instance: AxiosInstance = axios.create({
    baseURL: pollinationsBaseUrl,
    timeout: 30000,
    headers: {
        "Content-Type": "application/json",
    },
})

export default instance
