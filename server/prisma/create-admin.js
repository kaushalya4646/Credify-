// Creates the first admin account. Public sign-up can't create admins, so this is
// how a new installation gets one.
//
//   ADMIN_EMAIL=you@company.com ADMIN_PASSWORD=... npm run create-admin
//   (or put ADMIN_EMAIL / ADMIN_PASSWORD in .env and run npm run create-admin)
//
// Safe to run more than once: if any admin account already exists it does nothing.
// It never changes an existing account (account types can't be switched).
require("dotenv").config();
const bcrypt = require("bcrypt");
const prisma = require("../src/lib/prisma");
const { normalizeEmail } = require("../src/lib/emailAddress");

const MIN_PASSWORD_LENGTH = 8; // same rule as changing/resetting a password
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function main() {
  const existingAdmin = await prisma.user.findFirst({ where: { role: "ADMIN" }, select: { email: true } });
  if (existingAdmin) {
    console.log(`An admin account already exists (${existingAdmin.email}). Nothing to do.`);
    return;
  }

  const email = normalizeEmail(process.env.ADMIN_EMAIL);
  const password = process.env.ADMIN_PASSWORD || "";
  if (!email || !password) {
    console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD (in the environment or .env) first.");
    process.exitCode = 1;
    return;
  }
  if (!EMAIL_PATTERN.test(email)) {
    console.error("ADMIN_EMAIL isn't a valid email address.");
    process.exitCode = 1;
    return;
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    console.error(`ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    process.exitCode = 1;
    return;
  }
  const taken = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { role: true } });
  if (taken) {
    console.error(`${email} already belongs to a ${taken.role.toLowerCase()} account. Use a different ADMIN_EMAIL.`);
    process.exitCode = 1;
    return;
  }

  // Hashed exactly like every other account (bcrypt, 10 rounds); never stored as plain text.
  const passwordHash = await bcrypt.hash(password, 10);
  const admin = await prisma.user.create({
    // The person running this typed the address themselves, so it counts as verified.
    data: { email, passwordHash, name: "Admin", role: "ADMIN", emailVerified: true, emailVerifiedAt: new Date() },
    select: { email: true },
  });
  console.log(`Admin account created for ${admin.email}. Sign in and change the name on the Admin Profile page.`);
}

main()
  .catch((err) => {
    console.error("Could not create the admin account:", err.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
