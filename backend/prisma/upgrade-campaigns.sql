-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "JobStatus" ADD VALUE 'PAUSED';
ALTER TYPE "JobStatus" ADD VALUE 'CANCELLED';
ALTER TYPE "JobStatus" ADD VALUE 'UNKNOWN';

-- AlterTable
ALTER TABLE "EmailJob" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "campaignId" TEXT,
ADD COLUMN     "sentAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Campaign_userId_createdAt_idx" ON "Campaign"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Campaign_userId_requestId_key" ON "Campaign"("userId", "requestId");

-- CreateIndex
CREATE INDEX "EmailJob_campaignId_status_idx" ON "EmailJob"("campaignId", "status");

-- CreateIndex
CREATE INDEX "EmailJob_status_scheduledAt_id_idx" ON "EmailJob"("status", "scheduledAt", "id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "EmailJob_userId_status_scheduledAt_id_idx" ON "EmailJob"("userId", "status", "scheduledAt", "id");

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailJob" ADD CONSTRAINT "EmailJob_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Older messages have no batch identifiers. Preserve them individually.
INSERT INTO "Campaign" ("id","userId","requestId","fingerprint","name","createdAt")
SELECT "id","userId",'legacy-' || "id",'legacy',"subject","createdAt"
FROM "EmailJob" WHERE "campaignId" IS NULL;

UPDATE "EmailJob" SET "campaignId" = "id" WHERE "campaignId" IS NULL;
