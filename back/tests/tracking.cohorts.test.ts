import { describe, expect, test } from "bun:test";
import { COHORTS, activityCohorts, cohortLabel, studentCohort } from "@/modules/tracking/tracking.cohorts";

describe("cohortes suivies", () => {
  test("par défaut : tek1 PGE, bach1, bach2", () => {
    expect(COHORTS.map((c) => c.key)).toEqual(["PGE1", "BACH1", "BACH2"]);
  });

  test("une activité porte les cohortes suivies de ses cursus", () => {
    expect(activityCohorts([{ code: "PGE", tekYear: 1 }, { code: "BACH", tekYear: 1 }, { code: "BACH", tekYear: 3 }]))
      .toEqual(["PGE1", "BACH1"]);
    expect(activityCohorts([{ code: "PGE", tekYear: 2 }])).toEqual([]);
  });

  test("libellés", () => {
    expect(cohortLabel(COHORTS[0]!, 2026)).toBe("PGE 2031");
    expect(cohortLabel(COHORTS[2]!, 2026)).toBe("Bach2");
  });
});

describe("promo d'un étudiant", () => {
  test("un module propre aux bach1 l'emporte sur la piscine commune", () => {
    expect(studentCohort([["PGE1", "BACH1"], ["PGE1", "BACH1"], ["BACH1"]])).toBe("BACH1");
  });

  test("modules propres aux PGE", () => {
    expect(studentCohort([["PGE1", "BACH1"], ["PGE1"], ["PGE1"]])).toBe("PGE1");
  });

  test("seulement des modules communs : la première cohorte configurée", () => {
    expect(studentCohort([["PGE1", "BACH1"]])).toBe("PGE1");
  });

  test("bach2", () => {
    expect(studentCohort([["BACH2"], ["BACH2"]])).toBe("BACH2");
  });

  test("aucun module suivi", () => {
    expect(studentCohort([])).toBeNull();
  });
});
