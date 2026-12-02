-- CreateTable
CREATE TABLE "TrackedActivity" (
    "id" INTEGER NOT NULL,
    "unitCode" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "instanceCode" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "start" TIMESTAMP(3),
    "deadline" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TrackedActivity_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "TrackedStudent" (
    "login" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TrackedStudent_pkey" PRIMARY KEY ("login")
);
-- CreateTable
CREATE TABLE "TrackedEnrollment" (
    "activityId" INTEGER NOT NULL,
    "login" TEXT NOT NULL,
    "groupId" INTEGER NOT NULL,
    "groupName" TEXT,
    "lastPushAt" TIMESTAMP(3),
    "historySyncedAt" TIMESTAMP(3),
    CONSTRAINT "TrackedEnrollment_pkey" PRIMARY KEY ("activityId","login")
);
-- CreateTable
CREATE TABLE "TrackedTestRun" (
    "id" INTEGER NOT NULL,
    "activityId" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "visibility" TEXT NOT NULL,
    "mark" DOUBLE PRECISION,
    "virtualMark" DOUBLE PRECISION,
    "prerequisitesMark" DOUBLE PRECISION,
    "failureFlags" TEXT[],
    "styleFatal" INTEGER,
    "styleMajor" INTEGER,
    "styleMinor" INTEGER,
    "styleInfo" INTEGER,
    "coverageLines" DOUBLE PRECISION,
    "coverageBranches" DOUBLE PRECISION,
    "testsTotal" INTEGER NOT NULL,
    "testsPassed" INTEGER NOT NULL,
    "testsCrashed" INTEGER NOT NULL,
    "mandatoryFailed" INTEGER NOT NULL,
    CONSTRAINT "TrackedTestRun_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "TrackedTestRunMember" (
    "testRunId" INTEGER NOT NULL,
    "login" TEXT NOT NULL,
    CONSTRAINT "TrackedTestRunMember_pkey" PRIMARY KEY ("testRunId","login")
);
-- CreateIndex
CREATE INDEX "TrackedActivity_year_idx" ON "TrackedActivity"("year");
-- CreateIndex
CREATE INDEX "TrackedEnrollment_login_idx" ON "TrackedEnrollment"("login");
-- CreateIndex
CREATE INDEX "TrackedTestRun_activityId_date_idx" ON "TrackedTestRun"("activityId", "date");
-- CreateIndex
CREATE INDEX "TrackedTestRunMember_login_idx" ON "TrackedTestRunMember"("login");
-- AddForeignKey
ALTER TABLE "TrackedEnrollment" ADD CONSTRAINT "TrackedEnrollment_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "TrackedActivity"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "TrackedEnrollment" ADD CONSTRAINT "TrackedEnrollment_login_fkey" FOREIGN KEY ("login") REFERENCES "TrackedStudent"("login") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "TrackedTestRun" ADD CONSTRAINT "TrackedTestRun_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "TrackedActivity"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "TrackedTestRunMember" ADD CONSTRAINT "TrackedTestRunMember_testRunId_fkey" FOREIGN KEY ("testRunId") REFERENCES "TrackedTestRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "TrackedTestRunMember" ADD CONSTRAINT "TrackedTestRunMember_login_fkey" FOREIGN KEY ("login") REFERENCES "TrackedStudent"("login") ON DELETE CASCADE ON UPDATE CASCADE;
