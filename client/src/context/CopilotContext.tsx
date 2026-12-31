import { ICopilotContext } from "@/types/copilot"
import { createContext, ReactNode, useContext, useState } from "react"
import toast from "react-hot-toast"
import axiosInstance from "../api/pollinationsApi"

const CopilotContext = createContext<ICopilotContext | null>(null)

// eslint-disable-next-line react-refresh/only-export-components
export const useCopilot = () => {
    const context = useContext(CopilotContext)
    if (context === null) {
        throw new Error(
            "useCopilot must be used within a CopilotContextProvider",
        )
    }
    return context
}

const CopilotContextProvider = ({ children }: { children: ReactNode }) => {
    const [input, setInput] = useState<string>("")
    const [output, setOutput] = useState<string>("")
    const [isRunning, setIsRunning] = useState<boolean>(false)

    const generateCode = async () => {
        try {
            if (input.trim().length === 0) {
                toast.error("Please write a prompt")
                return
            }

            toast.loading("Generating code...")
            setIsRunning(true)
            const response = await axiosInstance.post("/", {
                messages: [
                    {
                        role: "system",
                        content:
                            "You are a code generator copilot for project named DevJAM. Generate code based on the given prompt without any explanation. Return only the code, formatted in Markdown using the appropriate language syntax (e.g., js for JavaScript, py for Python). Do not include any additional text or explanations. If you don't know the answer, respond with 'I don't know'.",
                    },
                    {
                        role: "user",
                        content: input,
                    },
                ],
                model: import.meta.env.VITE_COPILOT_MODEL || "openai-fast",
                private: true,
            })
            const code = typeof response.data === "string" ? response.data : response.data?.choices?.[0]?.message?.content
            if (typeof code !== "string" || !code.trim()) throw new Error("Invalid response")
            setOutput(code)
            toast.dismiss()
            toast.success("Code generated successfully")
        } catch {
            toast.dismiss()
            toast.error("Failed to generate the code")
        } finally {
            setIsRunning(false)
        }
    }

    return (
        <CopilotContext.Provider
            value={{
                setInput,
                output,
                isRunning,
                generateCode,
            }}
        >
            {children}
        </CopilotContext.Provider>
    )
}

export { CopilotContextProvider }
export default CopilotContext
