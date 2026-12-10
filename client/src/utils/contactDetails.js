// The shared contact details on the profile pages: phone, LinkedIn and GitHub.
// They live on the user (not a role's profile), so they're loaded and saved
// through GET/PUT /api/users/me/settings.
export const CONTACT_FIELDS = ["phone", "linkedinUrl", "githubUrl"];

// Just the contact fields of a settings response, with "" for empty ones
// (ready for form inputs).
export function pickContact(settings) {
  return Object.fromEntries(CONTACT_FIELDS.map((f) => [f, settings?.[f] ?? ""]));
}

// Form values -> the body for PUT /api/users/me/settings ("" clears a field).
export function contactBody(values) {
  return Object.fromEntries(CONTACT_FIELDS.filter((f) => f in values).map((f) => [f, String(values[f] ?? "").trim()]));
}
