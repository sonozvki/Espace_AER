import { prisma } from "@/db/prisma";
import type { Prisma } from "@prisma/client";

export type ActivityInput = {
  id: number;
  unitCode: string;
  slug: string;
  name: string;
  instanceCode: string;
  year: number;
  cohorts: string[];
  start: Date | null;
  deadline: Date | null;
};

export type TestRunInput = Omit<Prisma.TrackedTestRunCreateInput, "activity" | "members"> & {
  activityId: number;
  members: string[];
};

const RUN_INCLUDE = { members: { select: { login: true } } } as const;

export const trackingRepository = {
  // ─── Écritures (sync) ──────────────────────────────────────────────────────

  upsertActivities(activities: ActivityInput[]) {
    return prisma.$transaction(
      activities.map(({ id, ...data }) =>
        prisma.trackedActivity.upsert({
          where: { id },
          create: { id, ...data },
          update: { ...data, syncedAt: new Date() },
        })
      )
    );
  },

  upsertStudents(students: { login: string; name: string }[]) {
    return prisma.$transaction(
      students.map((s) =>
        prisma.trackedStudent.upsert({ where: { login: s.login }, create: s, update: { name: s.name } })
      )
    );
  },

  upsertEnrollments(rows: { activityId: number; login: string; groupId: number; groupName: string | null }[]) {
    return prisma.$transaction(
      rows.map(({ activityId, login, ...data }) =>
        prisma.trackedEnrollment.upsert({
          where: { activityId_login: { activityId, login } },
          create: { activityId, login, ...data },
          update: data,
        })
      )
    );
  },

  /** Retire les inscriptions qui n'existent plus côté Hermes (groupe supprimé, désinscription). */
  deleteEnrollmentsNotIn(activityId: number, logins: string[]) {
    return prisma.trackedEnrollment.deleteMany({ where: { activityId, login: { notIn: logins } } });
  },

  setLastPushByGroup(activityId: number, groupId: number, lastPushAt: Date | null) {
    return prisma.trackedEnrollment.updateMany({ where: { activityId, groupId }, data: { lastPushAt } });
  },

  /** Insère les passages inconnus (un passage Hermes est immuable : pas de mise à jour). */
  async insertTestRuns(runs: TestRunInput[]) {
    if (runs.length === 0) return 0;
    const existing = await prisma.trackedTestRun.findMany({
      where: { id: { in: runs.map((r) => r.id) } },
      select: { id: true },
    });
    const known = new Set(existing.map((e) => e.id));
    const fresh = runs.filter((r) => !known.has(r.id));
    if (fresh.length === 0) return 0;

    // Les membres doivent exister comme TrackedStudent (clé étrangère)
    const logins = [...new Set(fresh.flatMap((r) => r.members))];
    const students = await prisma.trackedStudent.findMany({ where: { login: { in: logins } }, select: { login: true } });
    const studentSet = new Set(students.map((s) => s.login));

    await prisma.$transaction([
      prisma.trackedTestRun.createMany({
        data: fresh.map(({ members: _m, ...run }) => run),
        skipDuplicates: true,
      }),
      prisma.trackedTestRunMember.createMany({
        data: fresh.flatMap((r) =>
          r.members.filter((l) => studentSet.has(l)).map((login) => ({ testRunId: r.id, login }))
        ),
        skipDuplicates: true,
      }),
    ]);
    return fresh.length;
  },

  findEnrollmentsWithoutHistory(limit: number) {
    return prisma.trackedEnrollment.findMany({
      where: { historySyncedAt: null, activity: { start: { lte: new Date() } } },
      select: { activityId: true, login: true },
      orderBy: { activity: { start: "desc" } },
      take: limit,
    });
  },

  markHistorySynced(activityId: number, login: string) {
    return prisma.trackedEnrollment.update({
      where: { activityId_login: { activityId, login } },
      data: { historySyncedAt: new Date() },
    });
  },

  // ─── Lectures ──────────────────────────────────────────────────────────────

  findActivities(year: number) {
    return prisma.trackedActivity.findMany({ where: { year }, orderBy: { start: "asc" } });
  },

  findActivity(id: number) {
    return prisma.trackedActivity.findUnique({ where: { id } });
  },

  /** Met à jour la promo des étudiants dont elle a changé */
  async setStudentCohorts(cohortByLogin: Map<string, string | null>) {
    const current = await prisma.trackedStudent.findMany({ select: { login: true, cohort: true } });
    const changed = current.filter((s) => cohortByLogin.has(s.login) && cohortByLogin.get(s.login) !== s.cohort);
    if (changed.length === 0) return 0;
    await prisma.$transaction(
      changed.map((s) => prisma.trackedStudent.update({ where: { login: s.login }, data: { cohort: cohortByLogin.get(s.login) ?? null } }))
    );
    return changed.length;
  },

  findProjectStudentLinks(year: number) {
    return prisma.trackedProjectStudent.findMany({ where: { activity: { year } }, select: { activityId: true, login: true } });
  },

  findStudents() {
    return prisma.trackedStudent.findMany({ orderBy: { name: "asc" } });
  },

  findStudent(login: string) {
    return prisma.trackedStudent.findUnique({ where: { login } });
  },

  findEnrollments(year: number, login?: string) {
    return prisma.trackedEnrollment.findMany({
      where: { activity: { year }, ...(login ? { login } : {}) },
    });
  },

  /** Passages des activités de l'année, avec leurs membres, du plus ancien au plus récent. */
  findTestRuns(year: number, login?: string) {
    return prisma.trackedTestRun.findMany({
      where: { activity: { year }, ...(login ? { members: { some: { login } } } : {}) },
      include: RUN_INCLUDE,
      orderBy: { date: "asc" },
    });
  },

  async findLastSyncAt() {
    const agg = await prisma.trackedActivity.aggregate({ _max: { syncedAt: true } });
    return agg._max.syncedAt;
  },

  findTestRun(id: number) {
    return prisma.trackedTestRun.findUnique({ where: { id }, include: RUN_INCLUDE });
  },

  // ─── my.epitech.eu ─────────────────────────────────────────────────────────

  updateActivityMy(
    id: number,
    data: { myProjectId: number; myUnitPath: string; achievements: Prisma.InputJsonValue; myActivities: Prisma.InputJsonValue }
  ) {
    return prisma.trackedActivity.update({ where: { id }, data: { ...data, mySyncedAt: new Date() } });
  },

  /** Ajoute les étudiants inconnus (ex. non inscrits à un projet) sans écraser les noms Hermes */
  createMissingStudents(students: { login: string; name: string }[]) {
    return prisma.trackedStudent.createMany({ data: students, skipDuplicates: true });
  },

  replaceProjectStudents(
    activityId: number,
    rows: {
      login: string;
      registered: boolean;
      absenceCount: number;
      criticalIssues: number;
      warningIssues: number;
      issues: Prisma.InputJsonValue;
      achievementResults: Prisma.InputJsonValue;
      repoLink: string | null;
      attendance: Prisma.InputJsonValue;
    }[]
  ) {
    return prisma.$transaction([
      prisma.trackedProjectStudent.deleteMany({ where: { activityId, login: { notIn: rows.map((r) => r.login) } } }),
      ...rows.map(({ login, ...data }) =>
        prisma.trackedProjectStudent.upsert({
          where: { activityId_login: { activityId, login } },
          create: { activityId, login, ...data },
          update: data,
        })
      ),
    ]);
  },

  /** Lien du repo GitHub d'un groupe Hermes (via un de ses membres inscrits) */
  async findRepoLinkByGroup(groupId: number): Promise<string | null> {
    const members = await prisma.trackedEnrollment.findMany({ where: { groupId }, select: { activityId: true, login: true } });
    if (members.length === 0) return null;
    const row = await prisma.trackedProjectStudent.findFirst({
      where: { OR: members.map((m) => ({ activityId: m.activityId, login: m.login })), repoLink: { not: null } },
      select: { repoLink: true },
    });
    return row?.repoLink ?? null;
  },

  findUnregistered(year: number) {
    return prisma.trackedProjectStudent.findMany({ where: { registered: false, activity: { year } } });
  },

  findProjectStudents(year: number, login: string) {
    return prisma.trackedProjectStudent.findMany({ where: { login, activity: { year } } });
  },

  async findLastMySyncAt() {
    const agg = await prisma.trackedActivity.aggregate({ _max: { mySyncedAt: true } });
    return agg._max.mySyncedAt;
  },
};
