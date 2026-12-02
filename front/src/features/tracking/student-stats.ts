import type { StudentDetail, StudentProject, TestRunSummary, TrackingAlert } from "./types";

/** Piscine : jours de piscine + rushs (beaucoup de lignes, peu d'intérêt après coup) */
export const isPool = (p: { activity: { name: string; unitCode: string } }) =>
  p.activity.name.startsWith("[CPool]") || p.activity.unitCode.startsWith("G-BOO");

/** Passage de référence d'un projet : dernier rendu, sinon dernier passage git */
export const refRun = (p: StudentProject) => p.latestDelivery ?? p.latestGit;

export const ALERT_LABELS: Record<TrackingAlert["kind"], string> = {
  empty_repo: "Repo vide",
  inactive: "Inactif",
  banned: "Fonction interdite",
  delivery_failed: "Rendu en échec",
  regression: "Régression",
  not_registered: "Non inscrit",
};

/** « 2 rendus en échec · 1 repo vide » à partir d'une liste d'alertes */
export function alertsSummary(alerts: TrackingAlert[]): string {
  const counts = new Map<TrackingAlert["kind"], number>();
  for (const a of alerts) counts.set(a.kind, (counts.get(a.kind) ?? 0) + 1);
  return [...counts.entries()]
    .sort((x, y) => y[1] - x[1])
    .map(([k, n]) => `${n} ${ALERT_LABELS[k].toLowerCase()}`)
    .join(" · ");
}

/** Regroupe des projets par module (unitCode), modules triés par code */
export function groupByModule<T extends { activity: { unitCode: string } }>(items: T[]) {
  const map = new Map<string, T[]>();
  for (const it of items) map.set(it.activity.unitCode, [...(map.get(it.activity.unitCode) ?? []), it]);
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([unitCode, projects]) => ({ unitCode, projects }));
}

export type StudentStats = ReturnType<typeof computeStudentStats>;

export function computeStudentStats(d: StudentDetail) {
  const main = d.projects.filter((p) => !isPool(p) && p.activity.status !== "upcoming")
    .sort((a, b) => (a.activity.start ?? "").localeCompare(b.activity.start ?? ""));
  const ongoing = main.filter((p) => p.activity.status === "ongoing");

  // Projets : réussis = au moins 50 % des tests au dernier passage de référence
  const withRun = main.filter((p) => refRun(p)?.passRate != null);
  const passedProjects = withRun.filter((p) => refRun(p)!.passRate! >= 50).length;
  const rates = withRun.map((p) => refRun(p)!.passRate!);
  const avgRate = rates.length > 0 ? Math.round(rates.reduce((s, r) => s + r, 0) / rates.length) : null;

  // Dernier passage de moulinette, tous projets confondus
  let lastRun: { run: TestRunSummary; project: StudentProject } | null = null;
  for (const p of d.projects) {
    const r = p.history.at(-1);
    if (r && (!lastRun || r.date > lastRun.run.date)) lastRun = { run: r, project: p };
  }

  // Dernier push
  let lastPush: { at: string; project: StudentProject } | null = null;
  for (const p of d.projects) {
    if (p.lastPushAt && (!lastPush || p.lastPushAt > lastPush.at)) lastPush = { at: p.lastPushAt, project: p };
  }

  // Achievements (piscine comprise) : validé = 100 %
  const achievements = d.projects.filter((p) => p.activity.status !== "upcoming").flatMap((p) => (p.my?.achievements ?? []).filter((a) => a.percentage !== null));
  const achValidated = achievements.filter((a) => a.percentage! >= 100).length;

  // Absences et signalements (projets inscrits + non inscrits)
  const myAll = [...d.projects.map((p) => p.my), ...d.unregistered.map((u) => u.my)].filter((m) => m !== null);
  const absences = myAll.reduce((s, m) => s + m.absenceCount, 0);
  const myActivities = myAll.reduce((s, m) => s + m.attendance.filter((x) => x.status !== "pending").length, 0);
  const issues = myAll.flatMap((m) => m.issues);

  // Coding style au dernier passage de référence de chaque projet
  const style = main.map(refRun).filter((r): r is TestRunSummary => r?.style != null)
    .reduce((acc, r) => ({
      fatal: acc.fatal + r.style!.fatal,
      major: acc.major + r.style!.major,
      minor: acc.minor + r.style!.minor,
    }), { fatal: 0, major: 0, minor: 0 });

  // Fonctions interdites : seulement si la dernière TA les signale encore
  const banned = d.projects.filter((p) => (p.latestGit ?? p.history.at(-1))?.failureFlags.includes("banned") ?? false);

  // Projet avec le plus de fautes fatales + majeures (cible du clic sur la carte coding style)
  let worstStyle: StudentProject | null = null;
  let worstCount = 0;
  for (const p of main) {
    const st = refRun(p)?.style;
    const n = st ? st.fatal + st.major : 0;
    if (n > worstCount) { worstCount = n; worstStyle = p; }
  }

  return {
    main, ongoing, withRun, passedProjects, avgRate, lastRun, lastPush,
    achievements, achValidated, absences, myActivities, issues, style, banned, worstStyle,
    critical: d.alerts.filter((a) => a.severity === "critical"),
    hasMy: d.mySyncedAt !== null,
  };
}

export const ATTENDANCE_LABEL = {
  present: "présent", absent: "absent", pending: "appel en attente", missing: "pas inscrit au créneau",
} as const;

/** Page Moulis du site, ouverte directement sur le groupe Jenkins de l'étudiant pour ce projet */
export function moulisLink(p: StudentProject) {
  const params = new URLSearchParams({ module: p.activity.unitCode, project: p.activity.slug, groupId: String(p.groupId) });
  return `/moulis?${params}`;
}
