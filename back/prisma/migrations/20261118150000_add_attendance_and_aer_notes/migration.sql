-- AlterTable
ALTER TABLE "TrackedProjectStudent" ADD COLUMN     "attendance" JSONB;

-- CreateTable
CREATE TABLE "TrackedStudentNote" (
    "id" SERIAL NOT NULL,
    "login" TEXT NOT NULL,
    "activityId" INTEGER,
    "authorId" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrackedStudentNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TrackedStudentNote_login_createdAt_idx" ON "TrackedStudentNote"("login", "createdAt");

-- AddForeignKey
ALTER TABLE "TrackedStudentNote" ADD CONSTRAINT "TrackedStudentNote_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

