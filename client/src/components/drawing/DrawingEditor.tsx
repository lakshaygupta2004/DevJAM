import { useAppContext } from "@/context/AppContext";
import { useSocket } from "@/context/SocketContext";
import useWindowDimensions from "@/hooks/useWindowDimensions";
import { SocketEvent } from "@/types/socket";
import { useCallback, useEffect, useRef } from "react";
import { DrawingData } from "@/types/app";
import { getAssetUrlsByImport } from "@tldraw/assets/imports.vite";
import toast from "react-hot-toast";
import { HistoryEntry, RecordsDiff, TLRecord, Tldraw, useEditor } from "tldraw";

const drawingAssetUrls = getAssetUrlsByImport();

function DrawingEditor() {
  const { isMobile } = useWindowDimensions();

  return (
    <Tldraw
      assetUrls={drawingAssetUrls}
      inferDarkMode
      forceMobile={isMobile}
      defaultName="Editor"
      className="bg-devjam text-devjam-text dark:bg-white dark:text-devjam transition-colors z-0"
      >
      <ReachEditor />
  </Tldraw>
  );
}

function ReachEditor() {
  const editor = useEditor();
  const { drawingData, setDrawingData } = useAppContext();
  const { socket } = useSocket();
  const initialDrawing = useRef(drawingData);

  const handleChangeEvent = useCallback(
    (change: HistoryEntry<TLRecord>) => {
      const snapshot = change.changes;
      // Update the drawing data in the context
      setDrawingData(editor.store.getSnapshot());
      // Emit the snapshot to the server
      socket.emit(SocketEvent.DRAWING_UPDATE, { snapshot });
    },
    [editor.store, setDrawingData, socket]
  );

  // Handle drawing updates from other clients
  const handleRemoteDrawing = useCallback(
    ({ snapshot }: { snapshot: RecordsDiff<TLRecord> }) => {
      try {
        editor.store.mergeRemoteChanges(() => {
        const { added, updated, removed } = snapshot;

        for (const record of Object.values(added)) {
          editor.store.put([record]);
        }
        for (const [, to] of Object.values(updated)) {
          editor.store.put([to]);
        }
        for (const record of Object.values(removed)) {
          editor.store.remove([record.id]);
        }
      });

      setDrawingData(editor.store.getSnapshot());
      } catch {
        toast.error("A drawing update could not be applied.");
      }
    },
    [editor.store, setDrawingData]
  );

  useEffect(() => {
    const sync = ({ drawingData }: { drawingData: DrawingData }) => {
      if (!drawingData) return;
      try {
        editor.store.mergeRemoteChanges(() => editor.store.loadSnapshot(drawingData));
      } catch {
        toast.error("Unable to load the remote drawing.");
      }
    };
    sync({ drawingData: initialDrawing.current });
    const cleanup = editor.store.listen(handleChangeEvent, { source: "user", scope: "document" });
    socket.on(SocketEvent.DRAWING_UPDATE, handleRemoteDrawing);
    socket.on(SocketEvent.SYNC_DRAWING, sync);
    socket.emit(SocketEvent.REQUEST_DRAWING);
    return () => {
      cleanup();
      socket.off(SocketEvent.DRAWING_UPDATE, handleRemoteDrawing);
      socket.off(SocketEvent.SYNC_DRAWING, sync);
    };
  }, [editor.store, handleChangeEvent, handleRemoteDrawing, socket]);

  return null;
}

export default DrawingEditor;
