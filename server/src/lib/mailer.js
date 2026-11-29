const nodemailer = require("nodemailer");

// Gmail SMTP with an app password, from EMAIL_USER / EMAIL_APP_PASSWORD in .env.
// The transport is created on first use so the server starts without them.
let transport = null;

function isEmailConfigured() {
  return Boolean(process.env.EMAIL_USER && process.env.EMAIL_APP_PASSWORD);
}

function getTransport() {
  if (!isEmailConfigured()) {
    throw new Error("Email isn't configured: set EMAIL_USER and EMAIL_APP_PASSWORD in server/.env.");
  }
  if (!transport) {
    transport = nodemailer.createTransport({
      service: "gmail",
      // Google shows app passwords in groups of four ("abcd efgh ijkl mnop"); drop the spaces.
      auth: { user: process.env.EMAIL_USER.trim(), pass: process.env.EMAIL_APP_PASSWORD.replace(/\s/g, "") },
    });
  }
  return transport;
}

// Sends one email from the configured account. Rejects if sending fails.
// EMAIL_DISABLED=true (development/testing only) skips sending and logs it.
async function sendMail({ to, subject, text, html }) {
  if (process.env.EMAIL_DISABLED === "true") {
    console.log(`[EMAIL_DISABLED] Not sending "${subject}".`);
    return { messageId: "email-disabled" };
  }
  return getTransport().sendMail({
    from: `"Credify" <${process.env.EMAIL_USER.trim()}>`,
    to,
    subject,
    text,
    html,
  });
}

module.exports = { sendMail, isEmailConfigured };
