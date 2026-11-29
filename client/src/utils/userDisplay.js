// Initials for the header avatar, e.g. "Admin Test" -> "AT".
export function userInitials(name) {
  return (name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}
