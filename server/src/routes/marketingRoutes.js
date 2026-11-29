const express = require("express");
const { submitMarketingForm, verifyCredential } = require("../controllers/marketingController");

// Public site endpoints: no sign-in. Admins read submissions at
// GET /api/admin/marketing-submissions.
const submissionsRouter = express.Router();
submissionsRouter.post("/", submitMarketingForm);

const verifyRouter = express.Router();
verifyRouter.get("/:verificationId", verifyCredential);

module.exports = { submissionsRouter, verifyRouter };
