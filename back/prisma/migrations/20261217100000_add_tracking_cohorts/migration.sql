-- AlterTable
ALTER TABLE "TrackedActivity" ADD COLUMN     "cohorts" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "TrackedStudent" ADD COLUMN     "cohort" TEXT;

