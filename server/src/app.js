const path = require("path");
const express = require("express");
const cors = require("cors");
const authRoutes = require("./routes/authRoutes");
const skillsRoutes = require("./routes/skillsRoutes");
const careerRolesRoutes = require("./routes/careerRolesRoutes");
const skillVerificationRoutes = require("./routes/skillVerificationRoutes");
const assessmentsRoutes = require("./routes/assessmentsRoutes");
const recruiterRoutes = require("./routes/recruiterRoutes");
const adminRoutes = require("./routes/adminRoutes");
const candidatesRoutes = require("./routes/candidatesRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const jobsRoutes = require("./routes/jobsRoutes");
const savedCandidatesRoutes = require("./routes/savedCandidatesRoutes");
const feedbackRoutes = require("./routes/feedbackRoutes");
const usersRoutes = require("./routes/usersRoutes");
const notificationsRoutes = require("./routes/notificationsRoutes");
const contentRoutes = require("./routes/contentRoutes");
const { submissionsRouter: marketingSubmissionsRoutes, verifyRouter: verifyRoutes } = require("./routes/marketingRoutes");
const { optionalAuth } = require("./middleware/authMiddleware");
const { getMaintenanceStatus } = require("./controllers/maintenanceController");
require("./lib/uploads"); // creates server/uploads/avatars/ if it's missing

const app = express();

app.use(cors());
app.use(express.json());

// Uploaded files (profile pictures), loaded directly by the browser.
app.use("/uploads", express.static(path.join(__dirname, "../uploads")));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// Polled by signed-in pages for the scheduled-maintenance countdown, and by the
// public /maintenance page (no session) for the "back online" estimate. A
// session is still checked when sent: once maintenance is on, candidates and
// recruiters get the usual PLATFORM_DISABLED response, which signs them out.
app.get("/api/maintenance-status", optionalAuth, getMaintenanceStatus);

app.use("/api/auth", authRoutes);
app.use("/api/skills", skillsRoutes);
app.use("/api/career-roles", careerRolesRoutes);
app.use("/api/skill-verifications", skillVerificationRoutes);
app.use("/api/assessments", assessmentsRoutes);
app.use("/api/recruiter", recruiterRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/candidates", candidatesRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/jobs", jobsRoutes);
app.use("/api/saved-candidates", savedCandidatesRoutes);
app.use("/api/feedback", feedbackRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/content", contentRoutes);
app.use("/api/marketing-submissions", marketingSubmissionsRoutes);
app.use("/api/verify", verifyRoutes);

module.exports = app;