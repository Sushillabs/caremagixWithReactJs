import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

export default function VisitTranscript({ visit }) {
  const [open, setOpen] = useState(true);
  const transcript = visit?.transcript?.trim();
  const isRecording = visit?.status === "listening" && !transcript;

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-8 w-full items-center justify-between rounded-md border border-gray-100 bg-gray-50 px-3 py-2 text-xs text-gray-500"
      >
        <span>Transcript · reference only</span>
        {open ? <ChevronUp size={14} className="text-gray-400" /> : <ChevronDown size={14} className="text-gray-400" />}
      </button>

      {open && (
        <div className="max-h-72 overflow-y-auto rounded-md border border-gray-100 bg-gray-50 p-3 text-xs leading-relaxed text-gray-600">
          {isRecording ? (
            <p className="text-gray-400">Recording in progress...</p>
          ) : (
            <p className="whitespace-pre-wrap break-words">{transcript || "No transcript captured."}</p>
          )}
        </div>
      )}

      <p className="text-xs text-gray-400">The transcript is only used to write the note and exam plan. It isn't saved to the chart.</p>
    </div>
  );
}
