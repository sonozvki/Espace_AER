import { guardsRepository } from "./guards.repository";
import { startOfDay } from "@/lib/dates";
import { prisma } from "@/db/prisma";
import { getCurrentYear, canTakeGuards } from "@/modules/school-year/school-year.service";

// Iterate over a date range using noon UTC to avoid DST/TZ day-boundary issues
function* dateRange(startStr: string, endStr: string): Generator<string> {
  const d = new Date(`${startStr}T12:00:00Z`);
  const end = new Date(`${endStr}T12:00:00Z`);
  while (d <= end) {
    yield d.toISOString().substring(0, 10);
    d.setUTCDate(d.getUTCDate() + 1);
  }
}

async function fetchPublicHolidays(year: number): Promise<Record<string, string>> {
  try {
    const res = await fetch(
      `https://calendrier.api.gouv.fr/jours-feries/metropole/${year}.json`
    );
    if (!res.ok) return {};
    return res.json() as Promise<Record<string, string>>;
  } catch {
    return {};
  }
}

export const guardsService = {
  listGuards() {
    return guardsRepository.findAll();
  },

  getGuard(id: number) {
    return guardsRepository.findById(id);
  },

  async generateYear(year: number) {
    const publicHolidays = await fetchPublicHolidays(year);

    const guards: Array<{
      date: Date;
      isPublicHoliday: boolean;
      publicHolidayName: string | null;
    }> = [];

    for (const key of dateRange(`${year}-01-01`, `${year}-12-31`)) {
      guards.push({
        date: new Date(`${key}T00:00:00.000Z`),
        isPublicHoliday: key in publicHolidays,
        publicHolidayName: publicHolidays[key] ?? null,
      });
    }

    return guardsRepository.upsertMany(guards);
  },

  async assign(id: number, guardAerId: number | null) {
    const guard = await guardsRepository.findById(id);
    if (!guard) throw new Error("NOT_FOUND");
    if (startOfDay(guard.date) < startOfDay(new Date())) throw new Error("PAST_GUARD");
    if (guardAerId !== null) {
      // Seuls les AER tek2/tek3 prennent des gardes (pas les tek5 ni les anciens AER)
      const aer = await prisma.user.findUnique({
        where: { id: guardAerId },
        select: { aerSince: true, tek5Year: true },
      });
      if (!aer) throw new Error("NOT_FOUND");
      if (!canTakeGuards(aer, await getCurrentYear())) throw new Error("INACTIVE_AER");
    }
    return guardsRepository.assign(id, guardAerId);
  },

  async declareAbsent(guardId: number, userId: number) {
    const guard = await guardsRepository.findById(guardId);
    if (!guard) throw new Error("NOT_FOUND");
    if (startOfDay(guard.date) < startOfDay(new Date())) throw new Error("PAST_GUARD");
    // Si cet AER tenait la garde, on la libère
    if (guard.guardAerId === userId) await guardsRepository.assign(guardId, null);
    return guardsRepository.addAbsent(guardId, userId);
  },

  async cancelAbsent(guardId: number, userId: number) {
    const guard = await guardsRepository.findById(guardId);
    if (!guard) throw new Error("NOT_FOUND");
    if (startOfDay(guard.date) < startOfDay(new Date())) throw new Error("PAST_GUARD");
    if (!guard.absentAers.some((u) => u.id === userId)) throw new Error("NOT_ABSENT");
    return guardsRepository.removeAbsent(guardId, userId);
  },

  async declareUnavailable(guardId: number, userId: number) {
    const guard = await guardsRepository.findById(guardId);
    if (!guard) throw new Error("NOT_FOUND");
    if (startOfDay(guard.date) < startOfDay(new Date())) throw new Error("PAST_GUARD");
    if (guard.guardAerId === userId) await guardsRepository.assign(guardId, null);
    return guardsRepository.addUnavailable(guardId, userId);
  },

  async cancelUnavailable(guardId: number, userId: number) {
    const guard = await guardsRepository.findById(guardId);
    if (!guard) throw new Error("NOT_FOUND");
    if (startOfDay(guard.date) < startOfDay(new Date())) throw new Error("PAST_GUARD");
    if (!guard.unavailableAers.some((u) => u.id === userId)) throw new Error("NOT_UNAVAILABLE");
    return guardsRepository.removeUnavailable(guardId, userId);
  },
};
