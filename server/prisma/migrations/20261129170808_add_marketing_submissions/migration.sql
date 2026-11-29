-- CreateTable
CREATE TABLE "MarketingSubmission" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "message" TEXT,
    "company" TEXT,
    "teamSize" TEXT,
    "jobTitle" TEXT,
    "role" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketingSubmission_pkey" PRIMARY KEY ("id")
);
