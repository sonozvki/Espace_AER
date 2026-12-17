import { prisma } from "@/db/prisma";
import { decrypt } from "@/lib/crypto";
import { isoDay } from "@/lib/dates";
import { getUserCookie, fetchIntra, EpitechTokenMissingError } from "@/modules/epitech/epitech.service";
import { getSchoolYearBounds, activeAerWhere, guardAerWhere } from "@/modules/school-year/school-year.service";
import { getSharedAccessToken } from "@/modules/my-epitech/my-epitech.service";
import { fetchInstructorActivities } from "@/modules/my-epitech/my-epitech.activities";

/**
 * Bornes et AER concernés pour une année scolaire (courante par défaut).
 * Les AER sortis de la FIFO n'apparaissent plus dans les stats de l'année courante,
 * mais restent visibles dans les stats des années où ils étaient actifs.
 */
async function statsScope(year?: number) {
  const bounds = await getSchoolYearBounds(year);
  const end = bounds.end ?? new Date();
  return {
    start: bounds.start,
    end,
    startDay: isoDay(bounds.start),
    endDay: isoDay(end < new Date() ? end : new Date()),
    schoolYear: bounds.year,
    userWhere: activeAerWhere(bounds.year),
    // Les tek5 ne font pas de gardes : absents des stats de gardes
    guardUserWhere: guardAerWhere(bounds.year),
  };
}

function deriveStudentLogin(aerEmail: string): string {
  // prénom1.nom@epitech.eu → prénom.nom@epitech.eu
  return aerEmail.replace(/\d+/, "");
}

// Gardes

export type GuardStat = {
  userId: number;
  name: string;
  email: string;
  count: number;
};

export async function getGuardStats(year?: number): Promise<GuardStat[]> {
  const { start, end, guardUserWhere } = await statsScope(year);

  const users = await prisma.user.findMany({
    where: guardUserWhere,
    select: { id: true, name: true, email: true },
  });

  const counts = await prisma.guard.groupBy({
    by: ["guardAerId"],
    where: {
      date: { gte: start, lte: end },
      guardAerId: { not: null },
    },
    _count: { id: true },
  });

  const countMap = new Map(counts.map((c) => [c.guardAerId, c._count.id]));
  return users
    .map((u) => ({
      userId: u.id,
      name: u.name,
      email: u.email,
      count: countMap.get(u.id) ?? 0,
    }))
    .sort((a, b) => b.count - a.count);
}

// Netsoul

export type AerNetsoulStat = {
  userId: number;
  name: string;
  email: string;
  studentLogin: string;
  totalHours: number | null;
};

export async function getAerNetsoulStats(requestingUserId: number, year?: number): Promise<AerNetsoulStat[]> {
  const { startDay: start, endDay: end, userWhere } = await statsScope(year);

  let cookie: string;
  try {
    cookie = await getUserCookie(requestingUserId);
  } catch {
    throw new EpitechTokenMissingError();
  }

  const users = await prisma.user.findMany({
    where: userWhere,
    select: { id: true, name: true, email: true },
  });

  const results = await Promise.all(
    users.map(async (u) => {
      const studentLogin = deriveStudentLogin(u.email);
      try {
        const netsoul = await fetchIntra<number[][]>(
          cookie,
          `/user/${encodeURIComponent(studentLogin)}/netsoul?format=json&start=${start}&end=${end}`
        );
        const secs = netsoul.reduce((acc, row) => acc + (row[1] && row[1] > 0 ? row[1] : 0), 0);
        return { userId: u.id, name: u.name, email: u.email, studentLogin, totalHours: Math.round(secs / 3600) };
      } catch {
        return { userId: u.id, name: u.name, email: u.email, studentLogin, totalHours: null };
      }
    })
  );

  return results.sort((a, b) => (b.totalHours ?? -1) - (a.totalHours ?? -1));
}

// Activités

export type ActivitySource = "intra" | "my";

export type AerActivityItem = {
  title: string;
  type: string;
  moduleTitle: string;
  /** Heure de Paris, « YYYY-MM-DDTHH:mm:ss » */
  start: string;
  source: ActivitySource;
};

/** Activités d'une source : null = source indisponible (pas de jeton, erreur) */
export type ActivitySourceStat = { count: number; activities: AerActivityItem[] } | null;

export type AerActivityStat = {
  userId: number;
  name: string;
  email: string;
  intra: ActivitySourceStat;
  my: ActivitySourceStat;
  /** Intra + my.epitech, sans doublon (même créneau, même activité) */
  merged: ActivitySourceStat;
};

type RawEvent = {
  titlemodule?: string;
  acti_title?: string;
  type_title?: string;
  start?: string;
  status_manager?: string | null;
};

const parisFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
});
/** ISO UTC → « YYYY-MM-DDTHH:mm:ss » à l'heure de Paris (même format que l'intra) */
const toParis = (iso: string) => parisFormat.format(new Date(iso)).replace(" ", "T");

const normTitle = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const isExam = (a: AerActivityItem) => /\bexam/i.test(`${a.title} ${a.type}`);
/**
 * Même créneau (à la minute) et titre proche → même activité vue par les deux sources.
 * Les examens sont nommés différemment (« Final Exam - First Attempt » / « Exam - Attempt 1/2 ») :
 * deux examens au même créneau sont le même.
 */
const sameActivity = (a: AerActivityItem, b: AerActivityItem) =>
  a.start.slice(0, 16) === b.start.slice(0, 16)
  && ((isExam(a) && isExam(b))
    || normTitle(a.title).includes(normTitle(b.title)) || normTitle(b.title).includes(normTitle(a.title)));

function mergeSources(intra: ActivitySourceStat, my: ActivitySourceStat): ActivitySourceStat {
  if (!intra && !my) return null;
  const list = [...(my?.activities ?? [])];
  for (const a of intra?.activities ?? []) if (!list.some((b) => sameActivity(a, b))) list.push(a);
  list.sort((x, y) => x.start.localeCompare(y.start));
  return { count: list.length, activities: list };
}

async function intraActivities(epitechToken: string | null, start: string, end: string): Promise<ActivitySourceStat> {
  if (!epitechToken) return null;
  try {
    const data = await fetchIntra<RawEvent[]>(decrypt(epitechToken), `/planning/load?format=json&start=${start}&end=${end}`);
    const activities = (Array.isArray(data) ? data : [])
      .filter((e) => e.status_manager != null && e.status_manager !== "")
      .map((e): AerActivityItem => ({
        title: e.acti_title ?? "",
        type: e.type_title ?? "",
        moduleTitle: e.titlemodule ?? "",
        start: (e.start ?? "").replace(" ", "T"),
        source: "intra",
      }))
      .sort((a, b) => a.start.localeCompare(b.start));
    return { count: activities.length, activities };
  } catch {
    return null;
  }
}

async function myActivities(token: string | null, login: string, from: Date, to: Date): Promise<ActivitySourceStat> {
  if (!token) return null;
  try {
    // « Effectuées » : seulement ce qui est terminé
    const now = Date.now();
    const activities = (await fetchInstructorActivities(token, login, from, to))
      .filter((a) => new Date(a.end).getTime() <= now)
      .map((a): AerActivityItem => ({
        title: a.title,
        type: a.isExam ? "Exam" : a.title.split(" - ")[0] ?? "",
        moduleTitle: a.unitName ?? a.unitCode,
        start: toParis(a.start),
        source: "my",
      }));
    return { count: activities.length, activities };
  } catch {
    return null;
  }
}

/**
 * Début du comptage des activités pour l'année scolaire Y : 1er février Y, arrivée en poste
 * de la génération la plus ancienne (tek3), plutôt que la rentrée de septembre.
 */
export const activitiesSince = (schoolYear: number) => new Date(`${schoolYear}-02-01T00:00:00.000Z`);

export async function getAerActivityStats(year?: number): Promise<AerActivityStat[]> {
  const { end, endDay, userWhere, schoolYear } = await statsScope(year);
  const from = activitiesSince(schoolYear);
  const start = isoDay(from);
  const to = end < new Date() ? end : new Date();

  const users = await prisma.user.findMany({
    where: userWhere,
    select: { id: true, name: true, email: true, epitechToken: true, myEpitechLogin: true },
  });
  // Un seul jeton my.epitech suffit : le filtre « instructors » prend le login de chaque AER
  const myToken = await getSharedAccessToken().catch(() => null);

  const results = await Promise.all(
    users.map(async (u): Promise<AerActivityStat> => {
      const [intra, my] = await Promise.all([
        intraActivities(u.epitechToken, start, endDay),
        myActivities(myToken, u.myEpitechLogin ?? u.email, from, to),
      ]);
      return { userId: u.id, name: u.name, email: u.email, intra, my, merged: mergeSources(intra, my) };
    })
  );

  return results.sort((a, b) => (b.merged?.count ?? -1) - (a.merged?.count ?? -1));
}
