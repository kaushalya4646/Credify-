const express = require("express");
const { searchCandidates, getCandidateProfile } = require("../controllers/recruiterController");
const { getMyRecruiterProfile, updateMyRecruiterProfile } = require("../controllers/recruiterProfileController");
const { requireAuth, requireRole } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/me/profile", requireAuth, requireRole("RECRUITER"), getMyRecruiterProfile);
router.put("/me/profile", requireAuth, requireRole("RECRUITER"), updateMyRecruiterProfile);
router.get("/candidates", requireAuth, requireRole("RECRUITER"), searchCandidates);
router.get("/candidates/:id", requireAuth, requireRole("RECRUITER"), getCandidateProfile);

module.exports = router;