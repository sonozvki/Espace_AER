import * as repo from "./my-epitech.repository";
import { getAccessToken, getSharedAccessToken, myEpitechGet, MyEpitechTokenMissingError } from "./my-epitech.service";
import type { MyActivity } from "./my-epitech.types";

const DAY = 24 * 60 * 60 * 1000;
/** my.epitech refuse plus de 45 jours entre startDate et endDate */
const MAX_WINDOW = 44 * DAY;
export const MAX_RANGE_DAYS = 370;
const CACHE_TTL = 10 * 60 * 1000;

type RawEvent = {
  id: number;
  startDate: string;
  endDate: string;
  activityName: string | null;
  title: string | null;
  unitCode: string | null;
  unitName: string | null;
  rooms: { name: string }[] | null;
  registrationsCount: number | null;
  isExam: boolean | null;
  instructors: { login: string; firstname: string | null; lastname: string | null }[] | null;
};

const cache = new Map<string, { at: number; data: MyActivity[] }>();

/**
 * Activités où l'utilisateur est intervenant, entre `from` et `to`.
 * Son propre jeton s'il en a un, sinon celui d'un autre AER (le filtre « instructors » suffit).
 */
export async function getMyActivities(userId: number, from: Date, to: Date): Promise<MyActivity[]> {
  const user = await repo.findIdentity(userId);
  if (!user) throw new MyEpitechTokenMissingError();
  const login = (user.myEpitechLogin ?? user.email).toLowerCase();

  const cacheKey = `${login}|${from.toISOString()}|${to.toISOString()}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.data;

  const token = user.myEpitechAuth ? await getAccessToken(userId) : await getSharedAccessToken();
  const data = await fetchInstructorActivities(token, login, from, to);
  cache.set(cacheKey, { at: Date.now(), data });
  return data;
}

/** Interventions d'un login (staff) entre from et to, par tranches de 44 jours */
export async function fetchInstructorActivities(token: string, rawLogin: string, from: Date, to: Date): Promise<MyActivity[]> {
  const login = rawLogin.toLowerCase();
  const byId = new Map<number, RawEvent>();
  for (let s = from.getTime(); s < to.getTime(); s += MAX_WINDOW) {
    const e = Math.min(s + MAX_WINDOW, to.getTime());
    const qs = new URLSearchParams({
      startDate: new Date(s).toISOString(),
      endDate: new Date(e).toISOString(),
      instructors: login,
    });
    const events = await myEpitechGet<RawEvent[]>(token, `/events?${qs}`);
    for (const ev of events) byId.set(ev.id, ev);
  }

  return [...byId.values()]
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((ev): MyActivity => ({
      id: ev.id,
      title: ev.activityName ?? ev.title ?? "Activité",
      unitCode: ev.unitCode ?? "",
      unitName: ev.unitName,
      start: ev.startDate,
      end: ev.endDate,
      rooms: (ev.rooms ?? []).map((r) => r.name),
      registrationsCount: ev.registrationsCount ?? 0,
      isExam: ev.isExam ?? false,
      coInstructors: (ev.instructors ?? [])
        .filter((i) => i.login.toLowerCase() !== login)
        .map((i) => `${i.firstname ?? ""} ${i.lastname ?? ""}`.trim() || i.login.split("@")[0]!),
    }));
}
