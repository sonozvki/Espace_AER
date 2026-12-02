export type {
  ActivityInfo, ActivityOverview, AerNote, AlertKind, StudentDetail, StudentOverview, StudentProject, SyncStatus,
  TestRunDetail, TestRunSummary, TrackingAlert,
} from "@back/modules/tracking/tracking.types";

export const FLAG_LABELS: Record<string, string> = {
  banned: "Fonction interdite",
  "delivery-error": "Erreur de rendu",
  "make-error": "Make échoue",
  "no-test-passed": "Aucun test passé",
  "mandatory-test-failed": "Test obligatoire raté",
  "coding-style-fail": "Coding style",
  crash: "Crash",
  "hidden-test-crashed": "Crash (test caché)",
};

/** Flags qui plafonnent la note à 0 ou 0.5 : les plus graves */
export const CRITICAL_FLAGS = new Set(["banned", "delivery-error"]);
