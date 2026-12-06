-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3);

-- Accounts already verified (including those marked verified when email
-- verification was introduced) count as verified since they registered.
UPDATE "User" SET "emailVerifiedAt" = "createdAt" WHERE "emailVerified" = true;
