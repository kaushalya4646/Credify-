const express = require("express");
const multer = require("multer");
const {
  getMySettings,
  updateMySettings,
  uploadAvatar,
  removeAvatar,
  AVATAR_MAX_BYTES,
  AVATAR_TYPE_ERROR,
} = require("../controllers/usersController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();

// Profile pictures are held in memory (at most 2 MB) and only written to
// server/uploads/avatars/ by the controller once they pass its checks.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: AVATAR_MAX_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    if (["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) return cb(null, true);
    cb(Object.assign(new Error(AVATAR_TYPE_ERROR), { status: 400 }));
  },
});

// Upload problems (too big, wrong type, wrong field) are the sender's mistake: answer
// with a 400 and a clear message rather than Express's default error page.
function avatarUpload(req, res, next) {
  upload.single("avatar")(req, res, (err) => {
    if (!err) return next();
    if (err.code === "LIMIT_FILE_SIZE") return res.status(400).json({ error: "The profile picture must be 2 MB or smaller." });
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: "Send one image in the \"avatar\" form field." });
    }
    if (err.status === 400) return res.status(400).json({ error: err.message });
    console.error(err);
    res.status(400).json({ error: "Could not read the uploaded file." });
  });
}

// Personal settings for any signed-in role.
router.get("/me/settings", requireAuth, getMySettings);
router.put("/me/settings", requireAuth, updateMySettings);
router.post("/me/avatar", requireAuth, avatarUpload, uploadAvatar);
router.delete("/me/avatar", requireAuth, removeAvatar);

module.exports = router;
