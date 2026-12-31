import { useAppContext } from "@/context/AppContext";
import { useSocket } from "@/context/SocketContext";
import { USER_STATUS } from "@/types/user";
import { ChangeEvent, FormEvent, useEffect, useRef } from "react";
import { toast } from "react-hot-toast";
import { useLocation, useNavigate } from "react-router-dom";
import { v4 as uuidv4 } from "uuid";
import logo from "@/assets/logo.svg";

const FormComponent = () => {
  const location = useLocation();
  const { currentUser, setCurrentUser, status } = useAppContext();
  const { joinRoom: connectToRoom, leaveRoom } = useSocket();
  const joining = useRef(false);

  const usernameRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();

  const createNewRoomId = () => {
    setCurrentUser({ ...currentUser, roomId: uuidv4() });
    toast.success("Created a new Room Id");
    usernameRef.current?.focus();
  };

  const handleInputChanges = (e: ChangeEvent<HTMLInputElement>) => {
    const name = e.target.name;
    const value = e.target.value;
    setCurrentUser({ ...currentUser, [name]: value });
  };

  const joinRoom = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (status === USER_STATUS.ATTEMPTING_JOIN || status === USER_STATUS.CONNECTING) return;
    const username = currentUser.username.trim();
    const roomId = currentUser.roomId.trim();
    if (!/^[a-zA-Z0-9_-]{5,128}$/.test(roomId)) {
      toast.error("Room ID must have 5–128 letters, numbers, hyphens or underscores.");
      return;
    }
    if (username.length < 3 || username.length > 64) {
      toast.error("Username must have 3–64 characters.");
      return;
    }
    joining.current = true;
    toast.loading("Joining room...");
    connectToRoom({ username, roomId });
  };

  useEffect(() => {
    if (currentUser.roomId.length > 0) return;
    if (location.state?.roomId) {
      setCurrentUser({ ...currentUser, roomId: location.state.roomId });
      if (currentUser.username.length === 0) {
        toast.success("Enter your username");
      }
    }
  }, [currentUser, location.state?.roomId, setCurrentUser]);

  useEffect(() => {
    if (!joining.current && [USER_STATUS.JOINED, USER_STATUS.CONNECTING, USER_STATUS.ATTEMPTING_JOIN, USER_STATUS.CONNECTION_FAILED].includes(status)) {
      leaveRoom();
      return;
    }
    if (status !== USER_STATUS.JOINED) return;
    if (joining.current) {
      navigate(`/editor/${currentUser.roomId}`, { replace: true });
    } else {
      // Returning home through browser history must also leave the old room.
      leaveRoom();
    }
  }, [currentUser.roomId, navigate, leaveRoom, status]);

  return (
    <div className="flex w-full max-w-[400px] h-full max-h-[500px] flex-col items-center justify-center gap-4 p-4 sm:w-[500px] sm:p-8 bg-devjam-light dark:bg-white rounded-lg shadow-md transition-colors">
      <img src={logo} alt="Logo" className="w-full object-contain mb-2" />

      <form onSubmit={joinRoom} className="flex w-full flex-col gap-4">
        <input
          type="text"
          name="roomId"
          maxLength={128}
          placeholder="Room ID"
          className="w-full rounded-md border border-devjam-accent bg-devjam text-white dark:bg-gray-100 dark:text-devjam px-3 py-3 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-devjam-primary transition"
          onChange={handleInputChanges}
          value={currentUser.roomId}
        />
        <input
          type="text"
          name="username"
          maxLength={64}
          placeholder="Username"
          className="w-full rounded-md border border-devjam-accent bg-devjam text-white dark:bg-gray-100 dark:text-devjam px-3 py-3 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-devjam-primary transition"
          onChange={handleInputChanges}
          value={currentUser.username}
          ref={usernameRef}
        />
        <button
          type="submit"
          disabled={status === USER_STATUS.ATTEMPTING_JOIN || status === USER_STATUS.CONNECTING}
          className="mt-2 w-full rounded-md bg-devjam-primary hover:bg-violet-700 px-8 py-3 text-lg font-semibold text-white transition"
        >
          Join
        </button>
      </form>

      <button
        className="cursor-pointer select-none text-sm text-devjam-primary underline hover:text-violet-500 transition"
        onClick={createNewRoomId}
      >
        Generate Unique Room ID
      </button>
    </div>
  );
};

export default FormComponent;
