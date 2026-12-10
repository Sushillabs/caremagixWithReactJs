import { useEffect, useRef, useState } from "react";
import SignatureCanvas from "react-signature-canvas";

export default function Cms485SignaturePad({ label, value, onChange }) {
  const padRef = useRef(null);
  const [drawnHere, setDrawnHere] = useState(false);
  const signed = Boolean(value);
  const showSaved = signed && !drawnHere;

  useEffect(() => {
    if (!value) {
      padRef.current?.clear();
      setDrawnHere(false);
    }
  }, [value]);

  // Canvas pixel size must follow its CSS size, or strokes land in the wrong place.
  useEffect(() => {
    const canvas = padRef.current?.getCanvas();
    if (!canvas) return undefined;
    const observer = new ResizeObserver(() => {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const width = Math.round(canvas.offsetWidth * ratio);
      if (!width || canvas.width === width) return;
      canvas.width = width;
      canvas.height = Math.round(canvas.offsetHeight * ratio);
      canvas.getContext("2d").scale(ratio, ratio);
      padRef.current.clear();
      setDrawnHere(false);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [showSaved]);

  const saveDrawing = () => {
    const pad = padRef.current;
    if (!pad || pad.isEmpty()) return;
    setDrawnHere(true);
    onChange(pad.getTrimmedCanvas().toDataURL("image/png"));
  };

  const clear = () => {
    padRef.current?.clear();
    setDrawnHere(false);
    onChange("");
  };

  return (
    <div className="max-w-md">
      <div className="flex justify-end">
        <button type="button" onClick={clear} className="-mt-1 min-h-8 px-2 text-xs text-emerald-700 hover:underline">
          {showSaved ? "Clear and sign again" : "Clear"}
        </button>
      </div>
      {showSaved ? (
        String(value).startsWith("data:image") ? (
          <img
            src={value}
            alt={`Saved ${label}`}
            className="h-28 w-full rounded border border-gray-300 bg-white object-contain p-2"
          />
        ) : (
          <p className="rounded border border-gray-300 bg-white p-2 text-sm text-gray-700">{value}</p>
        )
      ) : (
        <>
          <SignatureCanvas
            ref={padRef}
            penColor="#1e3a8a"
            clearOnResize={false}
            onEnd={saveDrawing}
            canvasProps={{
              "aria-label": `${label} pad`,
              className: "h-28 w-full touch-none rounded border border-dashed border-gray-300 bg-white",
            }}
          />
          {!signed && <p className="mt-1 text-xs text-gray-400">Sign above with your finger or mouse, or leave blank.</p>}
        </>
      )}
    </div>
  );
}
