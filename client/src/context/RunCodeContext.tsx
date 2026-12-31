import axiosInstance from "@/api/pistonApi"
import { isAxiosError } from "axios"
import { Language, RunContext as RunContextType } from "@/types/run"
import langMap from "lang-map"
import {
    ReactNode,
    createContext,
    useContext,
    useEffect,
    useState,
    useRef,
} from "react"
import toast from "react-hot-toast"
import { useFileSystem } from "./FileContext"

const RunCodeContext = createContext<RunContextType | null>(null)

export const useRunCode = () => {
    const context = useContext(RunCodeContext)
    if (context === null) {
        throw new Error(
            "useRunCode must be used within a RunCodeContextProvider",
        )
    }
    return context
}

const RunCodeContextProvider = ({ children }: { children: ReactNode }) => {
    const { activeFile } = useFileSystem()
    const [input, setInput] = useState<string>("")
    const [output, setOutput] = useState<string>("")
    const running = useRef(false)
    const [isRunning, setIsRunning] = useState<boolean>(false)
    const [supportedLanguages, setSupportedLanguages] = useState<Language[]>([])
    const [selectedLanguage, setSelectedLanguage] = useState<Language>({
        language: "",
        version: "",
        aliases: [],
    })

    useEffect(() => {
        const fetchSupportedLanguages = async () => {
            try {
                const languages = await axiosInstance.get("/runtimes")
                setSupportedLanguages(Array.isArray(languages.data) ? languages.data : [])
            } catch {
                toast.error("Failed to fetch supported languages")
            }
        }

        fetchSupportedLanguages()
    }, [])

    // Set the selected language based on the file extension
    useEffect(() => {
        const extension = activeFile?.name.includes(".") ? activeFile.name.split(".").pop()?.toLowerCase() : undefined
        const language = extension ? supportedLanguages.find(lang =>
            lang.aliases.includes(extension) || langMap.languages(extension).includes(lang.language.toLowerCase())
        ) : undefined
        setSelectedLanguage(language || { language: "", version: "", aliases: [] })
    }, [activeFile?.name, supportedLanguages])

    const runCode = async () => {
        if (running.current) return
        if (!selectedLanguage.language || !selectedLanguage.version) {
            toast.error("Please select a language to run the code")
            return
        }
        if (!activeFile) {
            toast.error("Please open a file to run the code")
            return
        }
        const toastId = toast.loading("Running code...")
        running.current = true
        setIsRunning(true)
        setOutput("")
        try {
            const { language, version } = selectedLanguage
            const { data } = await axiosInstance.post("/execute", {
                language, version,
                files: [{ name: activeFile.name, content: activeFile.content || "" }],
                stdin: input,
            })
            const result = data.compile?.code ? data.compile : data.run
            if (!result) throw new Error("Invalid execution response")
            setOutput(result.output ?? [result.stdout, result.stderr].filter(Boolean).join("\n"))
        } catch (error) {
            const status = isAxiosError(error) ? error.response?.status : undefined
            setOutput(status === 401 || status === 403
                ? "The execution service requires authorization. Configure an approved or self-hosted Piston-compatible endpoint."
                : "Code execution is unavailable. Check the configured execution service and try again.")
            toast.error("Failed to run the code")
        } finally {
            running.current = false
            setIsRunning(false)
            toast.dismiss(toastId)
        }
    }

    return (
        <RunCodeContext.Provider
            value={{
                setInput,
                output,
                isRunning,
                supportedLanguages,
                selectedLanguage,
                setSelectedLanguage,
                runCode,
            }}
        >
            {children}
        </RunCodeContext.Provider>
    )
}

export { RunCodeContextProvider }
export default RunCodeContext
