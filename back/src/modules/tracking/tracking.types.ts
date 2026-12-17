/**
 * Types du module tracking. Fichier sans import : il est importé tel quel par le front
 * (`import type … from "@back/modules/tracking/tracking.types"`).
 */

export type TestRunType = "git" | "delivery" | "bttf";

export type FailureFlag =
  | "banned"
  | "delivery-error"
  | "make-error"
  | "no-test-passed"
  | "mandatory-test-failed"
  | "coding-style-fail"
  | "crash"
  | "hidden-test-crashed";

export type TestRunSummary = {
  id: number;
  activityId: number;
  type: TestRunType;
  date: string;
  mark: number | null;
  prerequisitesMark: number | null;
  failureFlags: string[];
  style: { fatal: number; major: number; minor: number; info: number } | null;
  coverage: { lines: number | null; branches: number | null };
  testsTotal: number;
  testsPassed: number;
  testsCrashed: number;
  /** % de tests passés (null si aucun test) — comparable entre projets, contrairement à `mark` */
  passRate: number | null;
};

export type ActivityInfo = {
  id: number;
  unitCode: string;
  slug: string;
  name: string;
  start: string | null;
  deadline: string | null;
  status: "upcoming" | "ongoing" | "finished";
  /** Promos suivies concernées (PGE1, BACH1…) */
  cohorts: string[];
};

/** Promo suivie, avec son libellé (« PGE 2031 », « Bach1 ») */
export type CohortInfo = { key: string; label: string; studentsCount: number };

export type AlertKind = "empty_repo" | "inactive" | "banned" | "delivery_failed" | "regression" | "not_registered";
export type AlertSeverity = "critical" | "warning";

export type TrackingAlert = {
  kind: AlertKind;
  severity: AlertSeverity;
  login: string;
  name: string;
  /** Promo de l'étudiant (renseignée dans la vue d'ensemble) */
  cohort?: string | null;
  activityId: number;
  activityName: string;
  message: string;
};

export type StudentOverview = {
  login: string;
  name: string;
  cohort: string | null;
  firstName: string;
  lastName: string;
  /** Moyenne des passRate du dernier passage de chaque projet */
  avgPassRate: number | null;
  /** Moyenne des passRate du dernier passage git des projets en cours */
  ongoingPassRate: number | null;
  /** Projets dont un passage a détecté une fonction interdite */
  bannedProjects: number;
  projectsCount: number;
  /** Projets en cours ou terminés depuis moins de 30 jours (0 = a décroché, ex. après la piscine) */
  recentProjects: number;
  lastPushAt: string | null;
  alerts: { critical: number; warning: number };
};

export type AchievementResult = {
  id: number;
  title: string;
  isBinary: boolean;
  maxMark: number;
  /** null si my.epitech n'a pas encore de résultat pour l'étudiant */
  percentage: number | null;
  mark: number | null;
};

/** Signalement de l'équipe péda (staff-details my.epitech), format brut normalisé */
export type PedagoIssue = { severity: string; label: string };

/** Situation de l'étudiant sur un projet vue par my.epitech.eu */
export type MyProjectInfo = {
  registered: boolean;
  absenceCount: number;
  criticalIssues: number;
  warningIssues: number;
  issues: PedagoIssue[];
  achievements: AchievementResult[];
  /** Kick-off, follow-ups, revues… du projet */
  activities: { id: number; name: string; startDate: string | null; mandatory: boolean }[];
  /** Repo GitHub du groupe (null si pas inscrit ou pas encore créé) */
  repoUrl: string | null;
  /** Présence de l'étudiant à chaque activité passée (missing = pas inscrit au créneau) */
  attendance: { activityId: number; name: string; startDate: string | null; status: "present" | "absent" | "pending" | "missing" }[];
};

/** Signalement AER : note libre d'un AER sur un étudiant */
export type AerNote = {
  id: number;
  content: string;
  activityId: number | null;
  activityName: string | null;
  author: { id: number; name: string };
  createdAt: string;
  mine: boolean;
};

export type StudentProject = {
  activity: ActivityInfo;
  /** null si le projet n'est pas (encore) rattaché à my.epitech ou sans jeton */
  my: MyProjectInfo | null;
  /** Id du groupe Hermes = préfixe numérique du job Jenkins (`<groupId>_<nom>`) */
  groupId: number;
  groupName: string | null;
  lastPushAt: string | null;
  latestGit: TestRunSummary | null;
  latestDelivery: TestRunSummary | null;
  /** Tous les passages connus, du plus ancien au plus récent */
  history: TestRunSummary[];
};

export type StudentDetail = {
  login: string;
  name: string;
  cohort: string | null;
  firstName: string;
  lastName: string;
  projects: StudentProject[];
  /** Projets auxquels l'étudiant est éligible mais pas inscrit (my.epitech) */
  unregistered: { activity: ActivityInfo; my: MyProjectInfo }[];
  alerts: TrackingAlert[];
  /** Dernière synchro my.epitech (null = jamais : aucun jeton enregistré) */
  mySyncedAt: string | null;
};

export type ActivityOverview = ActivityInfo & {
  studentsCount: number;
  emptyRepos: number;
  avgPassRate: number | null;
  flagCounts: Record<string, number>;
};

export type SyncStatus = {
  running: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
  configured: boolean;
};

export type TestRunDetail = {
  id: number;
  type: string;
  date: string;
  failureFlags: string[];
  mark: number | null;
  deliveryError: string | null;
  makeLog: string | null;
  bannedFunctions: string | null;
  skills: {
    name: string;
    tests: { name: string; status: string; mandatory: boolean; comment: string | null }[];
  }[];
};
