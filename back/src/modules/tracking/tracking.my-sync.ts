/**
 * Synchro des données my.epitech.eu du périmètre suivi : rattachement des projets Hermes
 * (metadata.hermesExternalId), inscriptions, absences, signalements péda et achievements.
 * Utilise le jeton my.epitech d'un AER (cf. module my-epitech). Lecture seule côté my.epitech.
 */
import type { Prisma } from "@prisma/client";
import {
  getSharedAccessToken, myEpitechGet, MyEpitechTokenMissingError,
} from "@/modules/my-epitech/my-epitech.service";
import { trackingRepository } from "./tracking.repository";
import type { PedagoIssue } from "./tracking.types";

const MIN_INTERVAL_MS = 250;
const PAGE_SIZE = 50;

type RawMyProject = {
  id: number;
  metadata: { slug?: string; hermesExternalId?: number } | null;
  unitInstance: { schoolYear: number; unitCode: string; code: string } | null;
};

type RawStaffDetails = {
  students: {
    login: string;
    firstname: string;
    lastname: string;
    isProjectRegistered: boolean;
    previewIssues: unknown[];
    absenceCount: number;
    criticalIssuesCount: number;
    warningIssuesCount: number;
  }[];
  activities: { id: number; name: string; startDate: string | null; mandatory: boolean }[];
};

type RawActivityDetails = {
  presentLogins?: string[];
  absentLogins?: string[];
  attendancePendingLogins?: string[];
  missingActivityRegistrationLogins?: string[];
};

type AttendanceStatus = "present" | "absent" | "pending" | "missing";

type RawRegistration = {
  leaderLogin: string | null;
  members: { login: string }[];
  repoLink: string | null;
};

type RawAchievements = {
  achievements: { id: number; title: string; isBinary: boolean; maxMark: number }[];
  students: { login: string; achievementResults: { achievementId: number; percentage: number; mark: number }[] }[];
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const ISSUE_LABELS: Record<string, string> = {
  missing_project_registration: "Non inscrit au projet",
};

/** Signalement staff-details : { type, severity } → libellé lisible */
function normalizeIssue(raw: unknown): PedagoIssue {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const type = typeof o["type"] === "string" ? o["type"] : "signalement";
  const severity = typeof o["severity"] === "string" ? o["severity"] : "warning";
  const label = ISSUE_LABELS[type] ?? type.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  return { severity, label };
}

export async function runMyEpitechSync(year: number, city: string): Promise<string> {
  let token: string;
  try {
    token = await getSharedAccessToken();
  } catch (err) {
    if (err instanceof MyEpitechTokenMissingError) return "my.epitech : aucun jeton valide, ignoré";
    throw err;
  }

  const get = async <T>(path: string) => {
    await sleep(MIN_INTERVAL_MS);
    return myEpitechGet<T>(token, path);
  };

  // 1. Projets my.epitech de la ville, indexés par id d'activité Hermes
  const byHermesId = new Map<number, RawMyProject>();
  for (let page = 1; page <= 20; page++) {
    const res = await get<{ data: RawMyProject[]; meta: { hasNext: boolean } }>(
      `/units/instances/projects?schoolYear=${year}&campus=${city}&limit=${PAGE_SIZE}&page=${page}`
    );
    for (const p of res.data) {
      const hid = p.metadata?.hermesExternalId;
      if (hid) byHermesId.set(hid, p);
    }
    if (!res.meta.hasNext) break;
  }

  const activities = await trackingRepository.findActivities(year);
  const now = Date.now();
  let synced = 0;
  let errors = 0;

  for (const a of activities) {
    const p = byHermesId.get(a.id);
    if (!p?.unitInstance) continue;
    // Projets pas encore commencés : rien d'utile (ni absences ni achievements)
    if (a.start && a.start.getTime() > now) continue;
    const ui = p.unitInstance;
    const unitPath = `${ui.schoolYear}/${ui.unitCode}/${ui.code}`;

    try {
      const staff = await get<RawStaffDetails>(`/units/instances/projects/${p.id}/staff-details`);
      let ach: RawAchievements | null = null;
      try {
        ach = await get<RawAchievements>(`/units/${unitPath}/projects/${p.id}/achievements`);
      } catch {
        // Projet sans barème d'achievements : on garde le reste
      }

      // Repo GitHub de chaque groupe inscrit (leader + membres)
      const repoByLogin = new Map<string, string>();
      try {
        const regs = await get<RawRegistration[]>(`/units/instances/projects/${p.id}/registrations`);
        for (const r of regs) {
          if (!r.repoLink) continue;
          for (const l of [r.leaderLogin, ...r.members.map((m) => m.login)]) if (l) repoByLogin.set(l, r.repoLink);
        }
      } catch {
        // Pas d'inscriptions lisibles : pas de lien repo
      }

      // Présences : feuille d'appel de chaque activité déjà commencée (kick-off, bootstrap, soutenance…)
      const attendanceByLogin = new Map<string, { activityId: number; name: string; startDate: string | null; status: AttendanceStatus }[]>();
      for (const act of staff.activities) {
        if (!act.startDate || new Date(act.startDate).getTime() > now) continue;
        let det: RawActivityDetails;
        try {
          det = await get<RawActivityDetails>(`/units/instances/projects/${p.id}/staff-details/activities/${act.id}`);
        } catch {
          continue;
        }
        const mark = (logins: string[] | undefined, status: AttendanceStatus) => {
          for (const l of logins ?? []) {
            const list = attendanceByLogin.get(l) ?? [];
            list.push({ activityId: act.id, name: act.name, startDate: act.startDate, status });
            attendanceByLogin.set(l, list);
          }
        };
        mark(det.presentLogins, "present");
        mark(det.absentLogins, "absent");
        mark(det.attendancePendingLogins, "pending");
        mark(det.missingActivityRegistrationLogins, "missing");
      }

      await trackingRepository.createMissingStudents(
        staff.students.map((s) => ({ login: s.login, name: `${s.firstname} ${s.lastname}`.trim() }))
      );

      const resultsByLogin = new Map((ach?.students ?? []).map((s) => [s.login, s.achievementResults]));
      await trackingRepository.updateActivityMy(a.id, {
        myProjectId: p.id,
        myUnitPath: unitPath,
        achievements: (ach?.achievements ?? []).map((x) => ({
          id: x.id, title: x.title, isBinary: x.isBinary, maxMark: x.maxMark,
        })),
        myActivities: staff.activities.map((x) => ({
          id: x.id, name: x.name, startDate: x.startDate, mandatory: x.mandatory,
        })),
      });
      await trackingRepository.replaceProjectStudents(
        a.id,
        staff.students.map((s) => ({
          login: s.login,
          registered: s.isProjectRegistered,
          // absenceCount de staff-details reste à 0 : on compte nous-mêmes les absences des feuilles d'appel
          absenceCount: (attendanceByLogin.get(s.login) ?? []).filter((x) => x.status === "absent").length,
          criticalIssues: s.criticalIssuesCount,
          warningIssues: s.warningIssuesCount,
          issues: s.previewIssues.map(normalizeIssue) as unknown as Prisma.InputJsonValue,
          achievementResults: (resultsByLogin.get(s.login) ?? []) as unknown as Prisma.InputJsonValue,
          repoLink: repoByLogin.get(s.login) ?? null,
          attendance: (attendanceByLogin.get(s.login) ?? []) as unknown as Prisma.InputJsonValue,
        }))
      );
      synced++;
    } catch (err) {
      errors++;
      console.error(`[tracking] my.epitech projet ${p.id} :`, err instanceof Error ? err.message : err);
    }
  }

  return `my.epitech : ${byHermesId.size} projets rattachables, ${synced} synchronisés, ${errors} erreur(s)`;
}
