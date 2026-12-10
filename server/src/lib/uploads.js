const fs = require("fs");
const path = require("path");

// Uploaded files live outside the code, in server/uploads/ (ignored by git), and
// are served at /uploads. The folders are created on startup, so a fresh clone or
// server doesn't need them made by hand.
const UPLOADS_DIR = path.join(__dirname, "../../uploads");
const AVATAR_DIR = path.join(UPLOADS_DIR, "avatars");
const AVATAR_PUBLIC_PATH = "/uploads/avatars";

fs.mkdirSync(AVATAR_DIR, { recursive: true });

module.exports = { UPLOADS_DIR, AVATAR_DIR, AVATAR_PUBLIC_PATH };
