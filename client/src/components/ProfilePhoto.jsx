import { useRef, useState } from "react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import Avatar from "./Avatar";
import ImageCropper from "./ImageCropper";

const MAX_BYTES = 2 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/webp"];

// The signed-in user's own picture on a profile page, with a camera button to
// choose a new one (cropped to a square before it's uploaded) and a "Remove
// photo" link. Saving updates the signed-in user,
// so every header shows the change straight away. className sizes the circle
// (as for Avatar).
export default function ProfilePhoto({ name, className }) {
  const { user, updateUser } = useAuth();
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cropping, setCropping] = useState(null); // the picked file, while it's being cropped
  const avatarUrl = user?.avatarUrl;

  // A picked file: checked, then opened in the cropper (nothing is uploaded yet).
  function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = ""; // choosing the same file again still triggers a change
    if (!file) return;
    setError("");
    // Checked here too for a quicker answer (and before cropping, so nobody crops a
    // file that would be refused); the server has the final say.
    if (!TYPES.includes(file.type)) return setError("Choose a JPG, PNG or WebP image.");
    if (file.size > MAX_BYTES) return setError("The picture must be 2 MB or smaller.");
    setCropping(file);
  }

  // The cropped square from the cropper: uploaded as a JPEG.
  async function upload(blob) {
    setCropping(null);
    const file = new File([blob], "avatar.jpg", { type: "image/jpeg" });
    if (file.size > MAX_BYTES) return setError("The picture must be 2 MB or smaller.");
    const form = new FormData();
    form.append("avatar", file);
    setBusy(true);
    try {
      const settings = await api.upload("/api/users/me/avatar", form);
      updateUser({ avatarUrl: settings.avatarUrl });
    } catch (err) {
      setError(err.message || "Could not upload the picture.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setError("");
    setBusy(true);
    try {
      await api.delete("/api/users/me/avatar");
      updateUser({ avatarUrl: null });
    } catch (err) {
      setError(err.message || "Could not remove the picture.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex shrink-0 flex-col items-center gap-1" data-testid="profile-photo">
      <div className="relative">
        <Avatar enlargeOnClick name={name} avatarUrl={avatarUrl} className={className} />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          aria-label={avatarUrl ? "Change profile photo" : "Add profile photo"}
          title={avatarUrl ? "Change photo" : "Add photo"}
          className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-primary text-white shadow hover:bg-primary-dark disabled:opacity-60"
        >
          {busy ? (
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" />
          ) : (
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M4 8h3l2-3h6l2 3h3v11H4z" strokeLinejoin="round" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
          )}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={pick}
          className="hidden"
          data-testid="profile-photo-input"
        />
      </div>
      {avatarUrl && (
        <button
          type="button"
          onClick={remove}
          disabled={busy}
          className="mt-1 text-xs font-medium text-slate-500 hover:text-red-600 hover:underline disabled:opacity-60"
        >
          Remove photo
        </button>
      )}
      {error && (
        <p role="alert" className="max-w-[12rem] text-center text-xs text-red-600">
          {error}
        </p>
      )}
      {cropping && <ImageCropper file={cropping} onCrop={upload} onCancel={() => setCropping(null)} />}
    </div>
  );
}
