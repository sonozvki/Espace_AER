import type { TestRunSummary } from "./types";

/** Statut d'un passage, calqué sur Jenkins : SUCCESS (bleu), UNSTABLE (jaune), FAILURE (rouge) */
export type BuildStatus = "success" | "unstable" | "failure";

const FAILURE_FLAGS = new Set(["make-error", "delivery-error", "no-test-passed", "banned"]);

export function buildStatus(run: TestRunSummary): BuildStatus {
  if (run.failureFlags.some((f) => FAILURE_FLAGS.has(f))) return "failure";
  if (run.testsTotal > 0 && run.testsPassed === 0) return "failure";
  if (run.failureFlags.length > 0 || run.testsPassed < run.testsTotal) return "unstable";
  return "success";
}

/** Mêmes couleurs que le graphe « Tendance » de la page Moulis */
export const TREND_COLORS = { passed: "#40c057", failed: "#fa5252", crashed: "#868e96" } as const;

export type Weather = { level: 0 | 1 | 2 | 3 | 4; score: number; label: string };

/**
 * Santé du projet façon Jenkins : stabilité des 5 derniers passages
 * (succès = 1, instable = 0.5, échec = 0). 4 = soleil … 0 = orage.
 */
export function weather(history: TestRunSummary[]): Weather | null {
  const last = history.slice(-5);
  if (last.length === 0) return null;
  const pts = last.reduce((s, r) => {
    const st = buildStatus(r);
    return s + (st === "success" ? 1 : st === "unstable" ? 0.5 : 0);
  }, 0);
  const score = Math.round((pts / last.length) * 100);
  const level = score > 80 ? 4 : score > 60 ? 3 : score > 40 ? 2 : score > 20 ? 1 : 0;
  return { level, score, label: `Stabilité ${score}% sur les ${last.length} derniers passages` };
}
