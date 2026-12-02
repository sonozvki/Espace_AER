-- AlterTable
ALTER TABLE "User" ADD COLUMN     "myEpitechAuth" TEXT,
ADD COLUMN     "myEpitechExpiresAt" TIMESTAMP(3),
ADD COLUMN     "myEpitechLogin" TEXT;
