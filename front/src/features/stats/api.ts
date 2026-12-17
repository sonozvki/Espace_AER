import { apiFetch } from "@/lib/api";

export type GuardStat = {
  userId: number;
  name: string;
  email: string;
  count: number;
};

export type AerNetsoulStat = {
  userId: number;
  name: string;
  email: string;
  studentLogin: string;
  totalHours: number | null;
};

export type ActivitySource = "intra" | "my";

export type AerActivityItem = {
  title: string;
  type: string;
  moduleTitle: string;
  /** Heure de Paris, « YYYY-MM-DDTHH:mm:ss » */
  start: string;
  source: ActivitySource;
};

/** null = source indisponible (pas de jeton) */
export type ActivitySourceStat = { count: number; activities: AerActivityItem[] } | null;

export type AerActivityStat = {
  userId: number;
  name: string;
  email: string;
  intra: ActivitySourceStat;
  my: ActivitySourceStat;
  /** Intra + my.epitech sans doublon */
  merged: ActivitySourceStat;
};

export type ActivityView = "merged" | "my" | "intra";

const yearQs = (year?: number) => (year ? `?year=${year}` : "");

export const statsApi = {
  guards: (year?: number) => apiFetch<GuardStat[]>(`/api/stats/guards${yearQs(year)}`),
  netsoul: (year?: number) => apiFetch<AerNetsoulStat[]>(`/api/stats/netsoul${yearQs(year)}`),
  activities: (year?: number) => apiFetch<AerActivityStat[]>(`/api/stats/activities${yearQs(year)}`),
};
