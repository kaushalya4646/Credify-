const prisma = require("../lib/prisma");
const { notifyAdmins } = require("../lib/notifications");

const TYPE_WORDS = { contact: "contact", demo: "demo request", sales: "sales inquiry", careers: "careers" };

const TYPES = ["contact", "demo", "sales", "careers"];
const CONTACT_ROLES = ["candidate", "employer"];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LIMITS = { name: 200, email: 254, message: 5000, company: 200, teamSize: 50, jobTitle: 200 };

// Optional text: trimmed, "" -> null. Returns { value } or { error }.
function optionalText(field, value) {
  if (value === undefined || value === null) return { value: null };
  if (typeof value !== "string") return { error: `${field} must be text.` };
  const v = value.trim();
  if (v.length > LIMITS[field]) return { error: `${field} can be at most ${LIMITS[field]} characters.` };
  return { value: v || null };
}

// POST /api/marketing-submissions (public) — contact, demo-request, talk-to-sales and careers forms.
// Only the fields that belong to the submission's type are stored.
async function submitMarketingForm(req, res) {
  try {
    const body = req.body || {};
    if (!TYPES.includes(body.type)) {
      return res.status(400).json({ error: `type must be one of: ${TYPES.join(", ")}.` });
    }
    const name = optionalText("name", body.name);
    if (name.error) return res.status(400).json({ error: name.error });
    if (!name.value) return res.status(400).json({ error: "Please enter your name." });
    const email = optionalText("email", body.email);
    if (email.error) return res.status(400).json({ error: email.error });
    if (!email.value) return res.status(400).json({ error: "Please enter your email." });
    if (!EMAIL_PATTERN.test(email.value)) return res.status(400).json({ error: "Please enter a valid email address." });
    const message = optionalText("message", body.message);
    if (message.error) return res.status(400).json({ error: message.error });

    const data = { type: body.type, name: name.value, email: email.value, message: message.value };
    if (body.type === "contact" && body.role !== undefined && body.role !== null) {
      if (!CONTACT_ROLES.includes(body.role)) {
        return res.status(400).json({ error: `role must be one of: ${CONTACT_ROLES.join(", ")}.` });
      }
      data.role = body.role;
    }
    // Demo and sales requests are from companies; only demo requests ask for team size.
    if (body.type === "demo" || body.type === "sales") {
      for (const f of body.type === "demo" ? ["company", "teamSize"] : ["company"]) {
        const r = optionalText(f, body[f]);
        if (r.error) return res.status(400).json({ error: r.error });
        data[f] = r.value;
      }
      if (!data.company) return res.status(400).json({ error: "Please enter your company." });
    }
    if (body.type === "careers") {
      const r = optionalText("jobTitle", body.jobTitle);
      if (r.error) return res.status(400).json({ error: r.error });
      if (!r.value) return res.status(400).json({ error: "jobTitle (the opening you're applying for) is required." });
      data.jobTitle = r.value;
    }

    const submission = await prisma.marketingSubmission.create({ data, select: { id: true, type: true, createdAt: true } });
    const about = data.type === "careers" ? ` for ${data.jobTitle}` : data.company ? ` at ${data.company}` : "";
    await notifyAdmins({
      type: "marketing_submission",
      title: `New ${TYPE_WORDS[data.type]} submission from ${data.name}`,
      detail: `${data.email}${about}`,
      link: "/admin/marketing-submissions",
    });
    res.status(201).json(submission);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not send your submission. Please try again." });
  }
}

// GET /api/admin/marketing-submissions?type= — newest first.
async function listMarketingSubmissions(req, res) {
  try {
    const { type } = req.query;
    if (type && !TYPES.includes(type)) {
      return res.status(400).json({ error: `type must be one of: ${TYPES.join(", ")}.` });
    }
    const submissions = await prisma.marketingSubmission.findMany({
      where: type ? { type } : {},
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    });
    res.json(submissions);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not fetch submissions." });
  }
}

const NOT_FOUND = { error: "No verified credential found with that ID." };

// GET /api/verify/:verificationId (public) — exact credential ID only, no searching.
// A missing ID and a non-Verified one get the same answer, so the endpoint
// never reveals that an unverified record exists.
async function verifyCredential(req, res) {
  try {
    const id = String(req.params.verificationId || "").trim();
    const v = id
      ? await prisma.skillVerification.findUnique({
          where: { id },
          include: { user: { select: { name: true } }, skill: { select: { name: true } } },
        })
      : null;
    if (!v || v.status !== "Verified") return res.status(404).json(NOT_FOUND);

    // Same score the candidate's profile shows: their best completed score for the skill.
    const best = await prisma.assessmentAttempt.aggregate({
      where: { userId: v.userId, status: "Completed", score: { not: null }, assessment: { skillId: v.skillId } },
      _max: { score: true },
    });
    res.json({
      credentialId: v.id,
      candidateName: v.user.name,
      skillName: v.skill.name,
      score: best._max.score,
      verifiedAt: v.verifiedAt,
      issuer: "Credify",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not check that credential." });
  }
}

module.exports = { submitMarketingForm, listMarketingSubmissions, verifyCredential };
