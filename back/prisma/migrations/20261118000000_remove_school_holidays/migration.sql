-- Epitech n'a pas de vacances scolaires : seuls les jours fériés sont conservés
-- AlterTable
ALTER TABLE "Guard" DROP COLUMN "isSchoolHoliday",
DROP COLUMN "schoolHolidayName";
