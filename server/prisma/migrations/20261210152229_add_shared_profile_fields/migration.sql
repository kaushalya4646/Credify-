-- Shared profile details for every role. The phone number moves from
-- RecruiterProfile to User: add the new User columns, copy each recruiter's
-- phone across, and only then drop the old column, so no number is lost.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "avatarUrl" TEXT,
ADD COLUMN     "githubUrl" TEXT,
ADD COLUMN     "linkedinUrl" TEXT,
ADD COLUMN     "phone" TEXT;

-- Copy recruiter phone numbers forward
UPDATE "User" SET "phone" = "RecruiterProfile"."phone" FROM "RecruiterProfile" WHERE "RecruiterProfile"."userId" = "User"."id" AND "RecruiterProfile"."phone" IS NOT NULL;

-- AlterTable
ALTER TABLE "RecruiterProfile" DROP COLUMN "phone";
