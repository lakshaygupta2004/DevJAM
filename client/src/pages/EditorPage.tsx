import SplitterComponent from "@/components/SplitterComponent"
import ConnectionStatusPage from "@/components/connection/ConnectionStatusPage"
import Sidebar from "@/components/sidebar/Sidebar"
import WorkSpace from "@/components/workspace"
import { useAppContext } from "@/context/AppContext"
import useFullScreen from "@/hooks/useFullScreen"
import useUserActivity from "@/hooks/useUserActivity"
import { USER_STATUS } from "@/types/user"
import { useEffect } from "react"
import { useNavigate, useParams } from "react-router-dom"

function EditorPage() {
    // Listen user online/offline status
    useUserActivity()
    // Enable fullscreen mode
    useFullScreen()
    const navigate = useNavigate()
    const { roomId } = useParams()
    const { status, currentUser } = useAppContext()

    useEffect(() => {
        if (status === USER_STATUS.INITIAL || status === USER_STATUS.DISCONNECTED || currentUser.roomId !== roomId) {
            navigate("/", { state: { roomId }, replace: true })
        }
    }, [currentUser.roomId, navigate, roomId, status])

    if (status === USER_STATUS.CONNECTION_FAILED) return <ConnectionStatusPage />
    if (status !== USER_STATUS.JOINED || currentUser.roomId !== roomId) {
        return <div role="status" className="flex h-screen items-center justify-center">Connecting to room…</div>
    }

    return (
        <SplitterComponent>
            <Sidebar />
            <WorkSpace/>
        </SplitterComponent>
    )
}

export default EditorPage
