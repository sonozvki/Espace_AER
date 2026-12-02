/**
 * Client de l'API Hermes (https://api.epitest.eu/api) : résultats de moulinette, groupes, pushes.
 * Auth Basic avec un personal access token (id UUID + secret "pat1_…"), valable 90 jours max.
 * Quota : 60 requêtes/min et 5000/jour → toutes les requêtes passent par une file espacée.
 */

const BASE = "https://api.epitest.eu/api";
const MIN_INTERVAL_MS = 1100; // ~54 req/min, sous la limite de 60

const PAT_ID = process.env["HERMES_PAT_ID"] ?? "";
const PAT_SECRET = process.env["HERMES_PAT_SECRET"] ?? "";
const AUTH = `Basic ${Buffer.from(`${PAT_ID}:${PAT_SECRET}`).toString("base64")}`;

export const hermesConfigured = PAT_ID !== "" && PAT_SECRET !== "";

export class HermesError extends Error {
  constructor(public status: number, path: string) {
    super(`Hermes ${status} on ${path}`);
  }
}

// File d'attente : chaque requête attend la précédente + MIN_INTERVAL_MS
let queue: Promise<unknown> = Promise.resolve();
let lastCall = 0;

function schedule<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastCall + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await Bun.sleep(wait);
    lastCall = Date.now();
    return fn();
  });
  queue = run.catch(() => undefined);
  return run;
}

async function hermesGet<T>(path: string): Promise<T> {
  if (!hermesConfigured) throw new HermesError(0, path);
  return schedule(async () => {
    let res = await fetch(`${BASE}${path}`, { headers: { Authorization: AUTH } });
    if (res.status === 429) {
      // Quota dépassé : on attend la fin de la fenêtre puis une seule nouvelle tentative
      const retryAt = Date.parse(res.headers.get("retry-after") ?? "");
      await Bun.sleep(Number.isNaN(retryAt) ? 60_000 : Math.min(Math.max(retryAt - Date.now(), 1000), 120_000));
      res = await fetch(`${BASE}${path}`, { headers: { Authorization: AUTH } });
    }
    // 404 = non authentifié pour Hermes, 403 = pas les droits sur la ressource
    if (!res.ok) throw new HermesError(res.status, path);
    return (await res.json()) as T;
  });
}

const enc = encodeURIComponent;

// ─── Formats bruts Hermes (cf. doc api.epitest.eu) ───────────────────────────

export type RawActivity = {
  id: number;
  type: string;
  unitTemplate: { code: string; title: string };
  projectTemplate: { slug: string; name: string };
  instance: { instanceCode: string; city: string; year: number };
  calendar: { start: string | null; registrationEnd: string | null; deadline: string | null; end: string | null };
  curricula?: { curricula: { code: string; tekYear: number; semester: number }[] };
  disabled?: boolean;
};

type SkillCounts = { count: number; passed: number; crashed: number; mandatoryFailed: number };

export type RawResultSummary = {
  id: number;
  visibility: string;
  properties: { type: string; date: string; commit: string | null; group: { members: string[] } };
  failureFlags?: string[];
  prerequisitesMark?: number | null;
  mark?: number | null;
  virtualMark?: number | null;
  style?: {
    CodingStyleSummary?: { summary: { value: { fatal: number; major: number; minor: number; info: number } } };
  } | null;
  coverage?: { Default?: { linePercentage: number; branchPercentage: number } } | null;
  skillBreakdowns?: Record<string, [SkillCounts, string[]]>;
};

export type RawGroup = { id: number; name: string | null; members: { login: string; name: string }[] };

export type RawDelivery = {
  groupId: number;
  leader: string;
  revision: { branch: string; commit: string; pushedAt: string } | null;
};

export type RawResultDetail = {
  id: number;
  properties: { type: string; date: string };
  failureFlags?: string[];
  mark?: number | null;
  deliveryError?: string | null;
  make?: { exitStatus: number | null; log: string } | null;
  bannedFunctions?: { log: string } | null;
  skills?: Record<string, { tests: Record<string, { isMandatory: boolean; status: string; comment: string | null }> }>;
};

// ─── Routes ──────────────────────────────────────────────────────────────────

export async function listActivities(city: string, year: number): Promise<RawActivity[]> {
  const all: RawActivity[] = [];
  for (let page = 1; page <= 50; page++) {
    const data = await hermesGet<{ activities: RawActivity[]; hasNextPage: boolean }>(
      `/activities?source=my_epitech&city=${enc(city)}&year=${year}&page=${page}`
    );
    all.push(...data.activities);
    if (!data.hasNextPage) break;
  }
  return all;
}

export function getGroups(activityId: number) {
  return hermesGet<RawGroup[]>(`/activities/i/${activityId}/groups`);
}

export async function getDeliveries(activityId: number): Promise<RawDelivery[]> {
  const data = await hermesGet<{ deliveries: RawDelivery[] }>(`/activities/i/${activityId}/deliveries/now`);
  return data.deliveries;
}

/** Derniers résultats de plusieurs activités en une requête (par paquets de 10). */
export async function getBatchResults(
  activityIds: number[],
  type: "git" | "delivery"
): Promise<Map<number, RawResultSummary[]>> {
  const out = new Map<number, RawResultSummary[]>();
  for (let i = 0; i < activityIds.length; i += 10) {
    const chunk = activityIds.slice(i, i + 10);
    const qs = chunk.map((id) => `activity_id=${id}`).join("&");
    const data = await hermesGet<Record<string, { results: RawResultSummary[] }>>(
      `/activities/i/batch/test_results/${type}?${qs}`
    );
    for (const [id, v] of Object.entries(data)) out.set(Number(id), v.results ?? []);
  }
  return out;
}

export async function getStudentHistory(login: string, activityId: number): Promise<RawResultSummary[]> {
  const data = await hermesGet<{ summary: RawResultSummary }[]>(
    `/users/students/${enc(login)}/results/i/${activityId}/history`
  );
  return data.map((d) => d.summary);
}

export function getResultDetail(activityId: number, testRunId: number) {
  return hermesGet<RawResultDetail>(`/activities/i/${activityId}/test_results/details/${testRunId}`);
}
