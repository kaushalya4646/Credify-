import { useCallback, useEffect, useState } from "react";
import Cropper from "react-easy-crop";

// The cropped picture is at most this many pixels square (bigger crops are scaled
// down; it only ever shows as a small circle or in the enlarged view).
const MAX_OUTPUT = 1024;
const JPEG_QUALITY = 0.9;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read that image."));
    img.src = src;
  });
}

// Draws the chosen square of the image onto a canvas and returns it as a JPEG Blob.
// area is react-easy-crop's croppedAreaPixels (in the image's own pixels).
async function cropToBlob(src, area) {
  const img = await loadImage(src);
  const size = Math.max(1, Math.min(MAX_OUTPUT, Math.round(area.width)));
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  // JPEG has no transparency: give see-through PNGs and WebPs a white background
  // rather than a black one.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, size, size);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not crop the picture."))),
      "image/jpeg",
      JPEG_QUALITY
    );
  });
}

// A modal for choosing the square part of a picture to use: drag to move, zoom with
// the slider (or the mouse wheel / a pinch). Save calls onCrop with the cropped JPEG
// Blob; Cancel, ✕, Escape or a click outside call onCancel.
export default function ImageCropper({ file, onCrop, onCancel }) {
  const [src, setSrc] = useState(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // The picked file as a data URL, for the cropper and the canvas.
  useEffect(() => {
    let current = true;
    const reader = new FileReader();
    reader.onload = () => current && setSrc(reader.result);
    reader.onerror = () => current && setError("Could not read that image.");
    reader.readAsDataURL(file);
    return () => {
      current = false;
      reader.abort();
    };
  }, [file]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !saving) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel, saving]);

  const onCropComplete = useCallback((_, pixels) => setArea(pixels), []);

  async function save() {
    if (!area || !src) return;
    setError("");
    setSaving(true);
    try {
      onCrop(await cropToBlob(src, area));
    } catch (err) {
      setError(err.message || "Could not crop the picture.");
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
      onClick={() => !saving && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="image-cropper-title"
        data-testid="image-cropper"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="image-cropper-title" className="text-lg font-semibold text-slate-900">
            Crop your photo
          </h2>
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            aria-label="Close"
            className="text-slate-400 hover:text-slate-600"
          >
            ✕
          </button>
        </div>
        <p className="mb-3 text-sm text-slate-500">Drag to move the picture and use the slider to zoom.</p>

        <div className="relative h-72 w-full overflow-hidden rounded-xl bg-slate-900">
          {src && (
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              aspect={1}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
            />
          )}
        </div>

        <label htmlFor="image-cropper-zoom" className="mt-4 block text-xs font-semibold text-slate-700">
          Zoom
        </label>
        <input
          id="image-cropper-zoom"
          type="range"
          min={1}
          max={3}
          step={0.01}
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          className="mt-1.5 w-full accent-primary"
        />

        {error && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {error}
          </p>
        )}

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="min-h-11 flex-1 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving || !area}
            className="min-h-11 flex-1 rounded-lg bg-primary text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
