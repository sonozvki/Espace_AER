/**
 * Promos suivies (cohortes) : un cursus Hermes + une année, ex. PGE tek1, BACH tek1, BACH tek2.
 * Configurable via TRACKING_COHORTS="PGE:1,BACH:1,BACH:2" (l'ordre sert d'ordre d'affichage
 * et départage les étudiants qui n'ont que des modules communs, ex. la piscine PGE/bach1).
 */
/** tek1 PGE (promo suivie à l'origine) + bachelors 1re et 2e année */
const DEFAULT_COHORTS = "PGE:1,BACH:1,BACH:2";

export type CohortDef = { key: string; curriculum: string; tekYear: number };

function parseCohorts(): CohortDef[] {
  const raw = process.env["TRACKING_COHORTS"] ?? DEFAULT_COHORTS;
  const defs = raw.split(",").map((s) => s.trim()).filter(Boolean).flatMap((s) => {
    const [curriculum, tek] = s.split(":");
    const tekYear = Number(tek);
    if (!curriculum || !Number.isInteger(tekYear) || tekYear < 1) return [];
    const code = curriculum.toUpperCase();
    return [{ key: `${code}${tekYear}`, curriculum: code, tekYear }];
  });
  return defs.length > 0 ? defs : [{ key: "PGE1", curriculum: "PGE", tekYear: 1 }];
}

export const COHORTS = parseCohorts();

/** Clé de filtre des étudiants dont la promo n'est pas (encore) déterminée */
export const NO_COHORT = "NONE";

/** Cohortes suivies auxquelles appartient une activité Hermes */
export function activityCohorts(curricula: { code: string; tekYear: number }[]): string[] {
  return COHORTS.filter((c) => curricula.some((x) => x.code === c.curriculum && x.tekYear === c.tekYear)).map((c) => c.key);
}

/** « PGE 2031 » (année de diplôme) ou « Bach1 » */
export function cohortLabel(c: CohortDef, schoolYear: number): string {
  if (c.curriculum === "PGE") return `PGE ${schoolYear + 6 - c.tekYear}`;
  if (c.curriculum === "BACH") return `Bach${c.tekYear}`;
  return `${c.curriculum} tek${c.tekYear}`;
}

/**
 * Cohorte d'un étudiant d'après les activités qu'il suit : celle qui a le plus de modules
 * qui lui sont propres (B-WEB → bach1) ; à défaut, la première cohorte commune à tous ses modules.
 */
export function studentCohort(activityCohortLists: string[][]): string | null {
  if (activityCohortLists.length === 0) return null;
  const exclusive = new Map<string, number>();
  for (const list of activityCohortLists) {
    if (list.length === 1) exclusive.set(list[0]!, (exclusive.get(list[0]!) ?? 0) + 1);
  }
  if (exclusive.size > 0) {
    return COHORTS.map((c) => c.key).filter((k) => exclusive.has(k))
      .sort((a, b) => exclusive.get(b)! - exclusive.get(a)!)[0] ?? null;
  }
  return COHORTS.map((c) => c.key).find((k) => activityCohortLists.every((l) => l.includes(k)))
    ?? activityCohortLists[0]?.[0] ?? null;
}
