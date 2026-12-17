import { hermesConfigured } from "@/modules/tracking/hermes.client";
import { recomputeCohorts, startSync } from "@/modules/tracking/tracking.service";
import { getCurrentYear } from "@/modules/school-year/school-year.service";

const SYNC_INTERVAL_MS = 2 * 60 * 60 * 1000; // 2h (~100 requêtes par synchro, quota Hermes : 5000/jour)

export function startTrackingSyncJob() {
  if (!hermesConfigured) {
    console.log("[tracking] HERMES_PAT_ID / HERMES_PAT_SECRET absents, synchro désactivée");
    return;
  }
  // Promo des étudiants déjà en base (lecture DB seule), sans attendre la fin de la synchro
  getCurrentYear().then(recomputeCohorts).catch((err) =>
    console.error("[tracking] promos :", err instanceof Error ? err.message : err)
  );
  startSync();
  setInterval(() => startSync(), SYNC_INTERVAL_MS);
}
