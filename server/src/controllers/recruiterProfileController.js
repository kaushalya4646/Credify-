const prisma = require("../lib/prisma");

// Free-text profile fields; an empty string clears a field to null.
const TEXT_FIELDS = [
  "jobTitle",
  "phone",
  "location",
  "companyName",
  "industry",
  "companySize",
  "companyWebsite",
  "companyLocation",
];
const PROFILE_NOT_FOUND = { error: "Recruiter profile not found." };

// Same rule as the candidate profile: trimmed, "" stored as null.
function optionalText(field, value) {
  if (value === null) return { value: null };
  if (typeof value !== "string") return { error: `${field} must be text.` };
  const trimmed = value.trim();
  return { value: trimmed === "" ? null : trimmed };
}

async function buildProfile(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, recruiterProfile: true },
  });
  if (!user?.recruiterProfile) return null;

  const [activeJobs, savedCandidates, candidatesContacted, applicationsReceived] = await Promise.all([
    prisma.job.count({ where: { recruiterId: userId, status: "Active" } }),
    prisma.savedCandidate.count({ where: { recruiterId: userId } }),
    prisma.savedCandidate.count({ where: { recruiterId: userId, contactedAt: { not: null } } }),
    prisma.application.count({ where: { job: { recruiterId: userId } } }),
  ]);

  const { id, userId: _uid, createdAt, ...fields } = user.recruiterProfile;
  return {
    name: user.name,
    email: user.email, // the login email, shown read-only
    ...fields,
    stats: { activeJobs, savedCandidates, candidatesContacted, applicationsReceived },
  };
}

// GET /api/recruiter/me/profile
async function getMyRecruiterProfile(req, res) {
  try {
    const profile = await buildProfile(req.user.userId);
    if (!profile) return res.status(404).json(PROFILE_NOT_FOUND);
    res.json(profile);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not load your profile." });
  }
}

// PUT /api/recruiter/me/profile — updates only the fields provided.
async function updateMyRecruiterProfile(req, res) {
  try {
    const userId = req.user.userId;
    const existing = await prisma.recruiterProfile.findUnique({ where: { userId } });
    if (!existing) return res.status(404).json(PROFILE_NOT_FOUND);

    const body = req.body || {};
    const userData = {};
    const profileData = {};

    if (body.name !== undefined) {
      if (typeof body.name !== "string" || !body.name.trim()) {
        return res.status(400).json({ error: "name cannot be empty." });
      }
      userData.name = body.name.trim();
    }
    for (const field of TEXT_FIELDS) {
      if (body[field] === undefined) continue;
      const r = optionalText(field, body[field]);
      if (r.error) return res.status(400).json({ error: r.error });
      profileData[field] = r.value;
    }
    if (body.experienceYears !== undefined) {
      const y = body.experienceYears;
      if (y !== null && (!Number.isInteger(y) || y < 0 || y > 80)) {
        return res.status(400).json({ error: "experienceYears must be a whole number from 0 to 80 (or null)." });
      }
      profileData.experienceYears = y;
    }

    if (Object.keys(userData).length === 0 && Object.keys(profileData).length === 0) {
      return res.status(400).json({
        error: `Provide at least one of: name, ${TEXT_FIELDS.join(", ")}, experienceYears.`,
      });
    }

    await prisma.$transaction([
      ...(Object.keys(userData).length ? [prisma.user.update({ where: { id: userId }, data: userData })] : []),
      ...(Object.keys(profileData).length
        ? [prisma.recruiterProfile.update({ where: { userId }, data: profileData })]
        : []),
    ]);

    // Return the full, fresh profile so the client can just replace its copy.
    res.json(await buildProfile(userId));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not update your profile." });
  }
}

module.exports = { getMyRecruiterProfile, updateMyRecruiterProfile };
