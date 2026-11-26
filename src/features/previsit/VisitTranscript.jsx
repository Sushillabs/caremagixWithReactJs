import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp } from "lucide-react";
import { getAmbientSession } from "./previsitApi";

export default function VisitTranscript({ sessionId }) {
  const [open, setOpen] = useState(true);

  const session = useQuery({
    queryKey: ["ambientSession", sessionId],
    queryFn: () => getAmbientSession(sessionId),
    enabled: !!sessionId,
    retry: false,
  });

  const notFound = session.error?.response?.status === 404;
  const transcript = session.data?.transcript?.trim();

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
          {session.isLoading && <p className="text-gray-400">Loading transcript...</p>}
          {notFound && <p className="text-amber-700">Visit recording expired. Record again to see the transcript.</p>}
          {session.isError && !notFound && <p className="text-red-600">Could not load the transcript. Please try again.</p>}
          {session.isSuccess && <p className="whitespace-pre-wrap break-words">{transcript || "No transcript captured."}</p>}
        </div>
      )}

      <p className="text-xs text-gray-400">The transcript is only used to write the note and exam plan. It isn't saved to the chart.</p>
    </div>
  );
}
