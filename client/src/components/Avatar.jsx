import { useState } from "react";
import { apiFileUrl } from "../api/client";
import { userInitials } from "../utils/userDisplay";

// A person's profile picture, or their initials in a circle when they haven't
// uploaded one (or it can't be loaded). className carries the circle's size,
// colours and text size, e.g.
// "flex h-8 w-8 items-center justify-center rounded-full bg-[#EAF1FF] text-xs font-semibold text-primary".
export default function Avatar({ name, avatarUrl, className = "" }) {
  // The picture that failed to load, so a broken link falls back to initials
  // (and a new picture is tried again).
  const [failed, setFailed] = useState(null);

  if (avatarUrl && failed !== avatarUrl) {
    return (
      <img
        src={apiFileUrl(avatarUrl)}
        alt=""
        data-testid="avatar-image"
        className={`${className} rounded-full object-cover`}
        onError={() => setFailed(avatarUrl)}
      />
    );
  }
  return (
    <div className={className} data-testid="avatar-initials">
      {userInitials(name)}
    </div>
  );
}
