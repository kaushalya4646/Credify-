import { api } from "../api/client";

// Status of each required skill of the candidate's target career role:
// "verified" (a Verified verification), "in-progress" (attempted, not verified
// yet; a failed attempt also leaves a "Not Verified" record) or "missing".
// Used by the Skill Gaps page and the dashboard's recommendation.
export function computeSkillGaps(role, verifications = [], attempts = [], assessments = []) {
  function statusFor(skillId) {
    if (verifications.some((v) => v.skillId === skillId && v.status === "Verified")) return "verified";
    if (attempts.some((a) => a.assessment?.skillId === skillId)) return "in-progress";
    return "missing";
  }
  // Newest published assessment per skill (the list comes newest first).
  const assessmentFor = (skillId) => assessments.find((a) => a.skillId === skillId && a.status === "Active") || null;

  const required = role?.requiredSkills || [];
  const skills = required.map((s) => ({ ...s, status: statusFor(s.skillId), assessment: assessmentFor(s.skillId) }));
  const matched = skills.filter((s) => s.status === "verified");
  const inProgress = skills.filter((s) => s.status === "in-progress");
  const missing = skills.filter((s) => s.status === "missing");
  return {
    skills,
    matched,
    inProgress,
    missing,
    // Missing skills first (in the role's order), then the ones still in progress.
    gaps: [...missing, ...inProgress],
    matchPct: required.length ? Math.round((matched.length / required.length) * 100) : 0,
  };
}

// Loads everything computeSkillGaps needs. role is null when none is selected.
export async function loadSkillGaps() {
  const role = await api.get("/api/career-roles/me/selected");
  if (!role) return { role: null, ...computeSkillGaps(null) };
  const [verifications, attempts, assessments] = await Promise.all([
    api.get("/api/skill-verifications/me"),
    api.get("/api/assessments/attempts/me"),
    api.get("/api/assessments"),
  ]);
  return { role, ...computeSkillGaps(role, verifications || [], attempts || [], assessments || []) };
}

// Where to send a candidate to work on a gap: the assessment's instructions page
// when one exists, otherwise the assessments list.
export function gapLink(gap) {
  return gap.assessment ? `/candidate/assessments/${gap.assessment.id}/start` : "/candidate/assessments";
}
