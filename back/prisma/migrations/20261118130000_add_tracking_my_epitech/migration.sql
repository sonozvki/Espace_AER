-- AlterTable
ALTER TABLE "TrackedActivity" ADD COLUMN     "achievements" JSONB,
ADD COLUMN     "myActivities" JSONB,
ADD COLUMN     "myProjectId" INTEGER,
ADD COLUMN     "mySyncedAt" TIMESTAMP(3),
ADD COLUMN     "myUnitPath" TEXT;

-- CreateTable
CREATE TABLE "TrackedProjectStudent" (
    "activityId" INTEGER NOT NULL,
    "login" TEXT NOT NULL,
    "registered" BOOLEAN NOT NULL,
    "absenceCount" INTEGER NOT NULL DEFAULT 0,
    "criticalIssues" INTEGER NOT NULL DEFAULT 0,
    "warningIssues" INTEGER NOT NULL DEFAULT 0,
    "issues" JSONB,
    "achievementResults" JSONB,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrackedProjectStudent_pkey" PRIMARY KEY ("activityId","login")
);

-- CreateIndex
CREATE INDEX "TrackedProjectStudent_login_idx" ON "TrackedProjectStudent"("login");

-- AddForeignKey
ALTER TABLE "TrackedProjectStudent" ADD CONSTRAINT "TrackedProjectStudent_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "TrackedActivity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

