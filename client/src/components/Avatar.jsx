import { useState } from "react";
import { apiFileUrl } from "../api/client";
import { userInitials } from "../utils/userDisplay";
import Lightbox from "./Lightbox";

// A person's profile picture, or their initials in a circle when they haven't
// uploaded one (or it can't be loaded). className carries the circle's size,
// colours and text size, e.g.
// "flex h-8 w-8 items-center justify-center rounded-full bg-[#EAF1FF] text-xs font-semibold text-primary".
// enlargeOnClick: the picture becomes a button that shows it large (for the big
// picture on a profile, not for list thumbnails or headers). Initials never are.
export default function Avatar({ name, avatarUrl, className = "", enlargeOnClick = false }) {
  // The picture that failed to load, so a broken link falls back to initials
  // (and a new picture is tried again).
  const [failed, setFailed] = useState(null);
  // The picture that has loaded (only a loaded picture can be enlarged).
  const [loaded, setLoaded] = useState(null);
  const [enlarged, setEnlarged] = useState(false);

  if (avatarUrl && failed !== avatarUrl) {
    const src = apiFileUrl(avatarUrl);
    const img = (
      <img
        src={src}
        alt=""
        data-testid="avatar-image"
        className={`${className} rounded-full object-cover`}
        onLoad={() => setLoaded(avatarUrl)}
        onError={() => setFailed(avatarUrl)}
      />
    );
    if (!enlargeOnClick) return img;
    const label = name ? `Profile picture of ${name}` : "Profile picture";
    return (
      <>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setEnlarged(true);
          }}
          disabled={loaded !== avatarUrl}
          aria-label={`Enlarge ${label.charAt(0).toLowerCase()}${label.slice(1)}`}
          title="View larger"
          data-testid="avatar-enlarge"
          className="block shrink-0 cursor-pointer rounded-full disabled:cursor-default"
        >
          {img}
        </button>
        {enlarged && <Lightbox src={src} alt={label} onClose={() => setEnlarged(false)} />}
      </>
    );
  }
  return (
    <div className={className} data-testid="avatar-initials">
      {userInitials(name)}
    </div>
  );
}
