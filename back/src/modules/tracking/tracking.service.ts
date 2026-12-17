import {
  hermesConfigured, listActivities, getGroups, getDeliveries, getBatchResults, getStudentHistory,
  getResultDetail, HermesError, type RawActivity, type RawResultSummary,
} from "./hermes.client";
import { trackingRepository, type TestRunInput } from "./tracking.repository";
import { getCurrentYear } from "@/modules/school-year/school-year.service";
import { runMyEpitechSync } from "./tracking.my-sync";
import { fetchAvatar } from "@/modules/my-epitech/my-epitech.service";
import { COHORTS, NO_COHORT, activityCohorts, cohortLabel, studentCohort } from "./tracking.cohorts";
import type {
  ActivityInfo, ActivityOverview, CohortInfo, StudentDetail, StudentOverview, StudentProject, SyncStatus,
  TestRunDetail, TestRunSummary, TestRunType, TrackingAlert, MyProjectInfo, AchievementResult, PedagoIssue,
} from "./tracking.types";

// Périmètre suivi : campus de Nice, promos de TRACKING_COHORTS (cf. tracking.cohorts.ts)
const CITY = process.env["TRACKING_CITY"] ?? "NCE";

const DAY = 24 * 60 * 60 * 1000;
/** Une activité terminée depuis plus longtemps n'est plus resynchronisée (groupes, pushes) */
const REFRESH_AFTER_DEADLINE = 7 * DAY;
/** Historiques récupérés par synchro (le reste à la synchro suivante, pour ménager le quota) */
const HISTORY_PER_SYNC = 60;
/** Fenêtre après la deadline pendant laquelle un projet terminé génère encore des alertes */
const ALERT_WINDOW_AFTER_DEADLINE = 14 * DAY;
const INACTIVE_AFTER = 5 * DAY;
const EMPTY_REPO_CRITICAL_BEFORE_DEADLINE = 3 * DAY;
const REGRESSION_POINTS = 20;
/** Un étudiant sans projet récent (ex. arrêt après la piscine) est masqué par défaut côté front */
const RECENT_PROJECT_WINDOW = 30 * DAY;

// ─── Conversion des formats Hermes ───────────────────────────────────────────

function isTracked(a: RawActivity): boolean {
  if (a.disabled) return false;
  return activityCohorts(a.curricula?.curricula ?? []).length > 0;
}

function toDate(s: string | null | undefined): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toTestRun(activityId: number, r: RawResultSummary): TestRunInput {
  const counts = Object.values(r.skillBreakdowns ?? {}).map(([c]) => c);
  const style = r.style?.CodingStyleSummary?.summary.value ?? null;
  const cov = r.coverage?.Default ?? null;
  return {
    id: r.id,
    activityId,
    type: r.properties.type,
    date: new Date(r.properties.date),
    visibility: r.visibility,
    mark: r.mark ?? null,
    virtualMark: r.virtualMark ?? null,
    prerequisitesMark: r.prerequisitesMark ?? null,
    failureFlags: r.failureFlags ?? [],
    styleFatal: style?.fatal ?? null,
    styleMajor: style?.major ?? null,
    styleMinor: style?.minor ?? null,
    styleInfo: style?.info ?? null,
    coverageLines: cov?.linePercentage ?? null,
    coverageBranches: cov?.branchPercentage ?? null,
    testsTotal: counts.reduce((s, c) => s + c.count, 0),
    testsPassed: counts.reduce((s, c) => s + c.passed, 0),
    testsCrashed: counts.reduce((s, c) => s + c.crashed, 0),
    mandatoryFailed: counts.reduce((s, c) => s + c.mandatoryFailed, 0),
    members: r.properties.group.members,
  };
}

// ─── Synchronisation ─────────────────────────────────────────────────────────

const status: { running: boolean; lastSyncAt: Date | null; lastError: string | null } = {
  running: false,
  lastSyncAt: null,
  lastError: null,
};

async function runSync(): Promise<void> {
  const year = await getCurrentYear();
  const now = Date.now();
  let errors = 0;

  // 1. Activités du périmètre
  const raw = (await listActivities(CITY, year)).filter(isTracked);
  await trackingRepository.upsertActivities(
    raw.map((a) => ({
      id: a.id,
      unitCode: a.unitTemplate.code,
      slug: a.projectTemplate.slug,
      name: a.projectTemplate.name,
      instanceCode: a.instance.instanceCode,
      year: a.instance.year,
      cohorts: activityCohorts(a.curricula?.curricula ?? []),
      start: toDate(a.calendar.start),
      deadline: toDate(a.calendar.deadline ?? a.calendar.end),
    }))
  );
  // Les cohortes des activités viennent d'être (re)écrites : recalcul immédiat des promos,
  // sans attendre la fin de la synchro (longue, et interrompue si une étape plante)
  await recomputeCohorts(year).catch((err) =>
    console.error("[tracking] promos :", err instanceof Error ? err.message : err)
  );

  const started = raw.filter((a) => (toDate(a.calendar.start)?.getTime() ?? 0) <= now);
  const known = new Set((await trackingRepository.findEnrollments(year)).map((e) => e.activityId));
  const toRefresh = started.filter((a) => {
    const deadline = toDate(a.calendar.deadline)?.getTime();
    return !known.has(a.id) || deadline === undefined || deadline > now - REFRESH_AFTER_DEADLINE;
  });

  // 2. Groupes → étudiants + inscriptions, puis 3. date du dernier push par groupe
  for (const a of toRefresh) {
    try {
      const groups = await getGroups(a.id);
      const members = groups.flatMap((g) => g.members.map((m) => ({ ...m, groupId: g.id, groupName: g.name })));
      await trackingRepository.upsertStudents(
        [...new Map(members.map((m) => [m.login, { login: m.login, name: m.name }])).values()]
      );
      await trackingRepository.upsertEnrollments(
        members.map((m) => ({ activityId: a.id, login: m.login, groupId: m.groupId, groupName: m.groupName }))
      );
      await trackingRepository.deleteEnrollmentsNotIn(a.id, members.map((m) => m.login));

      const deliveries = await getDeliveries(a.id);
      for (const d of deliveries) {
        await trackingRepository.setLastPushByGroup(a.id, d.groupId, toDate(d.revision?.pushedAt));
      }
    } catch (err) {
      errors++;
      console.error(`[tracking] activité ${a.id} :`, err instanceof Error ? err.message : err);
    }
  }

  // 4. Derniers passages git + delivery de toutes les activités démarrées (requêtes batch)
  const ids = started.map((a) => a.id);
  let inserted = 0;
  for (const type of ["git", "delivery"] as const) {
    try {
      const byActivity = await getBatchResults(ids, type);
      for (const [activityId, results] of byActivity) {
        inserted += await trackingRepository.insertTestRuns(results.map((r) => toTestRun(activityId, r)));
      }
    } catch (err) {
      errors++;
      console.error(`[tracking] résultats ${type} :`, err instanceof Error ? err.message : err);
    }
  }

  // 5. Historique complet des passages, par petits lots
  const pending = await trackingRepository.findEnrollmentsWithoutHistory(HISTORY_PER_SYNC);
  for (const e of pending) {
    try {
      const history = await getStudentHistory(e.login, e.activityId);
      inserted += await trackingRepository.insertTestRuns(history.map((r) => toTestRun(e.activityId, r)));
      await trackingRepository.markHistorySynced(e.activityId, e.login);
    } catch (err) {
      // 404 : l'étudiant n'a encore aucun passage sur ce projet → rien à récupérer
      if (err instanceof HermesError && err.status === 404) {
        await trackingRepository.markHistorySynced(e.activityId, e.login);
      } else {
        errors++;
      }
    }
  }

  console.log(
    `[tracking] sync ok : ${raw.length} activités, ${toRefresh.length} rafraîchies, ` +
      `${inserted} nouveaux passages, ${pending.length} historiques, ${errors} erreur(s)`
  );

  // 6. Données my.epitech (inscriptions, absences, achievements) — indépendant d'Hermes
  try {
    console.log(`[tracking] ${await runMyEpitechSync(year, CITY)}`);
  } catch (err) {
    errors++;
    console.error("[tracking] my.epitech :", err instanceof Error ? err.message : err);
  }

  // 7. Promo de chaque étudiant, d'après ses modules (Hermes + éligibilités my.epitech)
  try {
    const changed = await recomputeCohorts(year);
    console.log(`[tracking] promos : ${changed} étudiant(s) mis à jour`);
  } catch (err) {
    errors++;
    console.error("[tracking] promos :", err instanceof Error ? err.message : err);
  }

  if (errors > 0) status.lastError = `${errors} requête(s) en échec lors de la dernière synchro`;
}

/** Lance une synchro si aucune n'est en cours. Retourne false si une synchro tourne déjà. */
export function startSync(): boolean {
  if (!hermesConfigured || status.running) return false;
  status.running = true;
  status.lastError = null;
  runSync()
    .then(() => { status.lastSyncAt = new Date(); })
    .catch((err) => {
      status.lastError = err instanceof Error ? err.message : String(err);
      console.error("[tracking] sync échouée :", status.lastError);
    })
    .finally(() => { status.running = false; });
  return true;
}

export async function getSyncStatus(): Promise<SyncStatus> {
  // Après un redémarrage, la date de dernière synchro est retrouvée en base
  const lastSyncAt = status.lastSyncAt ?? (await trackingRepository.findLastSyncAt());
  return {
    running: status.running,
    lastSyncAt: lastSyncAt?.toISOString() ?? null,
    lastError: status.lastError,
    configured: hermesConfigured,
  };
}

// ─── Lecture : état agrégé ───────────────────────────────────────────────────

type Activity = Awaited<ReturnType<typeof trackingRepository.findActivities>>[number];
type Run = Awaited<ReturnType<typeof trackingRepository.findTestRuns>>[number];
type Enrollment = Awaited<ReturnType<typeof trackingRepository.findEnrollments>>[number];

function activityInfo(a: Activity, now = Date.now()): ActivityInfo {
  const start = a.start?.getTime();
  const deadline = a.deadline?.getTime();
  const state: ActivityInfo["status"] =
    start !== undefined && start > now ? "upcoming" : deadline !== undefined && deadline < now ? "finished" : "ongoing";
  return {
    id: a.id,
    unitCode: a.unitCode,
    slug: a.slug,
    name: a.name,
    start: a.start?.toISOString() ?? null,
    deadline: a.deadline?.toISOString() ?? null,
    status: state,
    cohorts: a.cohorts,
  };
}

/** Recalcule la promo de chaque étudiant suivi ; renvoie le nombre de changements */
export async function recomputeCohorts(year: number): Promise<number> {
  const [activities, enrollments, links] = await Promise.all([
    trackingRepository.findActivities(year),
    trackingRepository.findEnrollments(year),
    trackingRepository.findProjectStudentLinks(year),
  ]);
  const cohortsById = new Map(activities.map((a) => [a.id, a.cohorts]));
  const byLogin = new Map<string, Set<number>>();
  for (const e of [...enrollments, ...links]) {
    byLogin.set(e.login, (byLogin.get(e.login) ?? new Set()).add(e.activityId));
  }
  const result = new Map<string, string | null>();
  for (const [login, ids] of byLogin) {
    result.set(login, studentCohort([...ids].map((id) => cohortsById.get(id) ?? []).filter((l) => l.length > 0)));
  }
  return trackingRepository.setStudentCohorts(result);
}

function runSummary(r: Run): TestRunSummary {
  const hasStyle = r.styleFatal !== null;
  return {
    id: r.id,
    activityId: r.activityId,
    type: r.type as TestRunType,
    date: r.date.toISOString(),
    mark: r.mark,
    prerequisitesMark: r.prerequisitesMark,
    failureFlags: r.failureFlags,
    style: hasStyle
      ? { fatal: r.styleFatal ?? 0, major: r.styleMajor ?? 0, minor: r.styleMinor ?? 0, info: r.styleInfo ?? 0 }
      : null,
    coverage: { lines: r.coverageLines, branches: r.coverageBranches },
    testsTotal: r.testsTotal,
    testsPassed: r.testsPassed,
    testsCrashed: r.testsCrashed,
    passRate: r.testsTotal > 0 ? Math.round((r.testsPassed / r.testsTotal) * 100) : null,
  };
}

const key = (activityId: number, login: string) => `${activityId}|${login}`;

/** Charge activités, inscriptions et passages (d'un étudiant ou de toute la promo) et les indexe. */
async function loadState(login?: string) {
  const year = await getCurrentYear();
  const [activities, enrollments, runs, students] = await Promise.all([
    trackingRepository.findActivities(year),
    trackingRepository.findEnrollments(year, login),
    trackingRepository.findTestRuns(year, login),
    trackingRepository.findStudents(),
  ]);
  const activityById = new Map(activities.map((a) => [a.id, a]));
  const nameByLogin = new Map(students.map((s) => [s.login, s.name]));
  const cohortByLogin = new Map(students.map((s) => [s.login, s.cohort]));

  // Passages par (activité, étudiant), triés du plus ancien au plus récent
  const runsByKey = new Map<string, TestRunSummary[]>();
  for (const r of runs) {
    const summary = runSummary(r);
    for (const m of r.members) {
      const k = key(r.activityId, m.login);
      const list = runsByKey.get(k);
      if (list) list.push(summary);
      else runsByKey.set(k, [summary]);
    }
  }
  return { activities, activityById, enrollments, runsByKey, nameByLogin, cohortByLogin, year };
}

function latestOf(history: TestRunSummary[], type: TestRunType): TestRunSummary | null {
  for (let i = history.length - 1; i >= 0; i--) if (history[i]!.type === type) return history[i]!;
  return null;
}

/** Passage de référence d'un projet : dernier delivery s'il existe, sinon dernier git. */
function referenceRun(history: TestRunSummary[]): TestRunSummary | null {
  return latestOf(history, "delivery") ?? latestOf(history, "git");
}

function computeAlerts(
  enrollments: Enrollment[],
  activityById: Map<number, Activity>,
  runsByKey: Map<string, TestRunSummary[]>,
  nameByLogin: Map<string, string>
): TrackingAlert[] {
  const now = Date.now();
  const alerts: TrackingAlert[] = [];

  // Activités où au moins un groupe a poussé : sinon projet sans code (ex. Pitch) ou tout juste lancé
  const pushedActivities = new Set(enrollments.filter((e) => e.lastPushAt !== null).map((e) => e.activityId));

  for (const e of enrollments) {
    const a = activityById.get(e.activityId);
    if (!a?.start || a.start.getTime() > now) continue;
    const deadline = a.deadline?.getTime() ?? Infinity;
    if (deadline < now - ALERT_WINDOW_AFTER_DEADLINE) continue;

    const base = {
      login: e.login,
      name: nameByLogin.get(e.login) ?? e.login,
      activityId: a.id,
      activityName: a.name,
    };
    const ongoing = deadline >= now;
    const history = runsByKey.get(key(a.id, e.login)) ?? [];
    const daysLeft = Math.ceil((deadline - now) / DAY);

    // Repo vide signalé passée la moitié du projet (ou à J-3), seulement si d'autres groupes ont poussé
    const halfway = a.start.getTime() + (deadline - a.start.getTime()) / 2;
    const emptyMatters = now >= halfway || deadline - now <= EMPTY_REPO_CRITICAL_BEFORE_DEADLINE;
    if (ongoing && e.lastPushAt === null && pushedActivities.has(a.id) && emptyMatters) {
      alerts.push({
        ...base,
        kind: "empty_repo",
        severity: deadline - now <= EMPTY_REPO_CRITICAL_BEFORE_DEADLINE ? "critical" : "warning",
        message: Number.isFinite(daysLeft) ? `Repo vide, rendu dans ${daysLeft} j` : "Repo vide",
      });
    } else if (ongoing && e.lastPushAt && now - e.lastPushAt.getTime() > INACTIVE_AFTER) {
      const days = Math.floor((now - e.lastPushAt.getTime()) / DAY);
      alerts.push({ ...base, kind: "inactive", severity: "warning", message: `Aucun push depuis ${days} j` });
    }

    // Fonctions interdites : seulement si la dernière TA (passage git) les signale encore
    const lastTa = latestOf(history, "git") ?? history.at(-1);
    if (lastTa?.failureFlags.includes("banned")) {
      alerts.push({ ...base, kind: "banned", severity: "critical", message: "Fonction interdite utilisée" });
    }

    const delivery = latestOf(history, "delivery");
    const fatal = delivery?.failureFlags.filter((f) => ["make-error", "delivery-error", "no-test-passed"].includes(f));
    if (fatal && fatal.length > 0) {
      alerts.push({ ...base, kind: "delivery_failed", severity: "critical", message: `Rendu en échec (${fatal.join(", ")})` });
    }

    if (ongoing) {
      const gits = history.filter((r) => r.type === "git" && r.passRate !== null);
      const [prev, cur] = gits.slice(-2);
      if (prev && cur && prev.passRate! - cur.passRate! >= REGRESSION_POINTS) {
        alerts.push({
          ...base,
          kind: "regression",
          severity: "warning",
          message: `Régression : ${prev.passRate}% → ${cur.passRate}% de tests passés`,
        });
      }
    }
  }

  return alerts.sort((x, y) => (x.severity === y.severity ? x.name.localeCompare(y.name) : x.severity === "critical" ? -1 : 1));
}

/** Projets en cours auxquels l'étudiant est éligible sans y être inscrit (my.epitech) */
function unregisteredAlerts(
  rows: { activityId: number; login: string; registered: boolean }[],
  activityById: Map<number, Activity>,
  nameByLogin: Map<string, string>
): TrackingAlert[] {
  return rows
    .filter((r) => !r.registered)
    .flatMap((r) => {
      const a = activityById.get(r.activityId);
      if (!a || activityInfo(a).status !== "ongoing") return [];
      return [{
        kind: "not_registered" as const,
        severity: "critical" as const,
        login: r.login,
        name: nameByLogin.get(r.login) ?? r.login,
        activityId: a.id,
        activityName: a.name,
        message: "Non inscrit au projet sur my.epitech",
      }];
    });
}

// ─── Lecture : vues exposées ─────────────────────────────────────────────────

const normalize = (w: string) => w.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * Hermes ne donne que « Prénom Nom ». Le login (prenom.nom@epitech.eu) sert à savoir combien
 * de mots composent le prénom (ex. « bach-long » → 2 mots).
 */
export function splitName(name: string, login: string): { firstName: string; lastName: string } {
  const words = name.trim().split(/\s+/);
  const loginFirst = login.split("@")[0]?.split(".")[0] ?? "";
  const loginWords = loginFirst.split(/[-_]/).filter(Boolean);
  let n = 1;
  if (loginWords.length > 1 && words.slice(0, loginWords.length).map(normalize).join(" ") === loginWords.join(" ")) {
    n = loginWords.length;
  }
  if (words.length <= n) return { firstName: name, lastName: "" };
  return { firstName: words.slice(0, n).join(" "), lastName: words.slice(n).join(" ").toUpperCase() };
}

const avg = (xs: number[]) => (xs.length > 0 ? Math.round(xs.reduce((s, r) => s + r, 0) / xs.length) : null);

export async function getOverview(): Promise<{ students: StudentOverview[]; alerts: TrackingAlert[]; cohorts: CohortInfo[] }> {
  const { activityById, enrollments, runsByKey, nameByLogin, cohortByLogin, year } = await loadState();
  const unregistered = await trackingRepository.findUnregistered(await getCurrentYear());
  // La promo vient de tous les étudiants suivis : un non-inscrit sans groupe Hermes doit rester visible
  const alerts = [
    ...unregisteredAlerts(unregistered, activityById, nameByLogin),
    ...computeAlerts(enrollments, activityById, runsByKey, nameByLogin),
  ].map((a) => ({ ...a, cohort: cohortByLogin.get(a.login) ?? null }));

  const byLogin = new Map<string, Enrollment[]>();
  for (const e of enrollments) byLogin.set(e.login, [...(byLogin.get(e.login) ?? []), e]);

  const students: StudentOverview[] = [...byLogin.entries()].map(([login, list]) => {
    const rates = list
      .map((e) => referenceRun(runsByKey.get(key(e.activityId, login)) ?? [])?.passRate)
      .filter((r): r is number => r !== null && r !== undefined);
    const pushes = list.map((e) => e.lastPushAt?.getTime()).filter((t): t is number => t !== undefined);
    const mine = alerts.filter((a) => a.login === login);
    const recentProjects = list.filter((e) => {
      const deadline = activityById.get(e.activityId)?.deadline?.getTime();
      return deadline === undefined || deadline > Date.now() - RECENT_PROJECT_WINDOW;
    }).length;
    const ongoingRates = list
      .filter((e) => {
        const a = activityById.get(e.activityId);
        return a !== undefined && activityInfo(a).status === "ongoing";
      })
      .map((e) => latestOf(runsByKey.get(key(e.activityId, login)) ?? [], "git")?.passRate)
      .filter((r): r is number => r !== null && r !== undefined);
    const bannedProjects = list.filter((e) => {
      const h = runsByKey.get(key(e.activityId, login)) ?? [];
      return (latestOf(h, "git") ?? h.at(-1))?.failureFlags.includes("banned") ?? false;
    }).length;
    const name = nameByLogin.get(login) ?? login;
    return {
      login,
      name,
      cohort: cohortByLogin.get(login) ?? null,
      ...splitName(name, login),
      recentProjects,
      avgPassRate: avg(rates),
      ongoingPassRate: avg(ongoingRates),
      bannedProjects,
      projectsCount: list.length,
      lastPushAt: pushes.length > 0 ? new Date(Math.max(...pushes)).toISOString() : null,
      alerts: {
        critical: mine.filter((a) => a.severity === "critical").length,
        warning: mine.filter((a) => a.severity === "warning").length,
      },
    };
  });

  students.sort((a, b) => a.name.localeCompare(b.name));
  const cohorts: CohortInfo[] = COHORTS.map((c) => ({
    key: c.key,
    label: cohortLabel(c, year),
    studentsCount: students.filter((s) => s.cohort === c.key).length,
  }));
  // Promo inconnue (ex. juste après la migration, avant la première synchro) : onglet à part
  const unassigned = students.filter((s) => s.cohort === null).length;
  if (unassigned > 0) cohorts.push({ key: NO_COHORT, label: "Sans promo", studentsCount: unassigned });
  return { students, alerts, cohorts };
}

type ProjectStudentRow = Awaited<ReturnType<typeof trackingRepository.findProjectStudents>>[number];

function myInfo(a: Activity, row: ProjectStudentRow): MyProjectInfo {
  const defs = (a.achievements ?? []) as { id: number; title: string; isBinary: boolean; maxMark: number }[];
  const results = (row.achievementResults ?? []) as { achievementId: number; percentage: number; mark: number }[];
  const byId = new Map(results.map((r) => [r.achievementId, r]));
  const achievements: AchievementResult[] = defs.map((d) => ({
    ...d,
    percentage: byId.get(d.id)?.percentage ?? null,
    mark: byId.get(d.id)?.mark ?? null,
  }));
  return {
    registered: row.registered,
    absenceCount: row.absenceCount,
    criticalIssues: row.criticalIssues,
    warningIssues: row.warningIssues,
    issues: (row.issues ?? []) as PedagoIssue[],
    achievements,
    activities: (a.myActivities ?? []) as MyProjectInfo["activities"],
    repoUrl: row.repoLink?.startsWith("https://github.com/") ? row.repoLink : null,
    attendance: (row.attendance ?? []) as MyProjectInfo["attendance"],
  };
}

export async function getStudentDetail(login: string): Promise<StudentDetail | null> {
  const student = await trackingRepository.findStudent(login);
  if (!student) return null;
  const year = await getCurrentYear();
  const [{ activityById, enrollments, runsByKey, nameByLogin }, myRows, mySyncedAt] = await Promise.all([
    loadState(login),
    trackingRepository.findProjectStudents(year, login),
    trackingRepository.findLastMySyncAt(),
  ]);
  const myByActivity = new Map(myRows.map((r) => [r.activityId, r]));
  const my = (a: Activity) => {
    const row = myByActivity.get(a.id);
    return row ? myInfo(a, row) : null;
  };

  const projects: StudentProject[] = enrollments
    .map((e) => ({ e, a: activityById.get(e.activityId) }))
    .filter((x): x is { e: Enrollment; a: Activity } => !!x.a)
    .sort((x, y) => (y.a.start?.getTime() ?? 0) - (x.a.start?.getTime() ?? 0))
    .map(({ e, a }) => {
      const history = runsByKey.get(key(a.id, login)) ?? [];
      return {
        activity: activityInfo(a),
        my: my(a),
        groupId: e.groupId,
        groupName: e.groupName,
        lastPushAt: e.lastPushAt?.toISOString() ?? null,
        latestGit: latestOf(history, "git"),
        latestDelivery: latestOf(history, "delivery"),
        history,
      };
    });

  // Éligible mais non inscrit sur my.epitech (et donc absent des groupes Hermes)
  const enrolled = new Set(enrollments.map((e) => e.activityId));
  const unregistered = myRows
    .filter((r) => !r.registered && !enrolled.has(r.activityId))
    .map((r) => ({ r, a: activityById.get(r.activityId) }))
    .filter((x): x is { r: ProjectStudentRow; a: Activity } => !!x.a)
    .sort((x, y) => (y.a.start?.getTime() ?? 0) - (x.a.start?.getTime() ?? 0))
    .map(({ r, a }) => ({ activity: activityInfo(a), my: myInfo(a, r) }));

  return {
    login,
    name: student.name,
    cohort: student.cohort,
    ...splitName(student.name, login),
    projects,
    unregistered,
    alerts: [
      ...unregisteredAlerts(myRows, activityById, nameByLogin),
      ...computeAlerts(enrollments, activityById, runsByKey, nameByLogin),
    ],
    mySyncedAt: mySyncedAt?.toISOString() ?? null,
  };
}

export async function getActivitiesOverview(): Promise<ActivityOverview[]> {
  const { activities, enrollments, runsByKey } = await loadState();
  return activities.map((a) => {
    const list = enrollments.filter((e) => e.activityId === a.id);
    const refs = list
      .map((e) => referenceRun(runsByKey.get(key(a.id, e.login)) ?? []))
      .filter((r): r is TestRunSummary => r !== null);
    const rates = refs.map((r) => r.passRate).filter((r): r is number => r !== null);
    const flagCounts: Record<string, number> = {};
    for (const r of refs) for (const f of r.failureFlags) flagCounts[f] = (flagCounts[f] ?? 0) + 1;
    return {
      ...activityInfo(a),
      studentsCount: list.length,
      emptyRepos: list.filter((e) => e.lastPushAt === null).length,
      avgPassRate: rates.length > 0 ? Math.round(rates.reduce((s, r) => s + r, 0) / rates.length) : null,
      flagCounts,
    };
  });
}

/** Détail d'un passage (tests en échec, logs) : lu en direct sur Hermes, non stocké. */
export async function getTestRunDetail(testRunId: number): Promise<TestRunDetail | null> {
  const run = await trackingRepository.findTestRun(testRunId);
  if (!run) return null;
  const d = await getResultDetail(run.activityId, testRunId);
  return {
    id: d.id,
    type: d.properties.type,
    date: d.properties.date,
    failureFlags: d.failureFlags ?? [],
    mark: d.mark ?? null,
    deliveryError: d.deliveryError ?? null,
    makeLog: d.make?.log ?? null,
    bannedFunctions: d.bannedFunctions?.log ?? null,
    skills: Object.entries(d.skills ?? {}).map(([name, s]) => ({
      name,
      tests: Object.entries(s.tests).map(([testName, t]) => ({
        name: testName,
        status: t.status,
        mandatory: t.isMandatory,
        comment: t.comment,
      })),
    })),
  };
}

/** Photo my.epitech d'un étudiant suivi (uniquement le périmètre suivi, pas un login arbitraire) */
export async function getStudentAvatar(login: string, full: boolean) {
  const student = await trackingRepository.findStudent(login);
  if (!student) return null;
  return fetchAvatar(login, full);
}

/** Repo GitHub d'un groupe (page Moulis) ; seuls les liens github.com sont renvoyés */
export async function getGroupRepo(groupId: number): Promise<string | null> {
  const link = await trackingRepository.findRepoLinkByGroup(groupId);
  return link?.startsWith("https://github.com/") ? link : null;
}
