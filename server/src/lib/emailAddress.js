// Email addresses are stored trimmed and in lower case. That way the unique
// constraint on User.email also stops two accounts that differ only by letter
// case, and logging in works whatever case the person types (phones often
// capitalise the first letter).
function normalizeEmail(email) {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

module.exports = { normalizeEmail };
