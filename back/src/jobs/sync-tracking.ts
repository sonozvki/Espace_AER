import { hermesConfigured } from "@/modules/tracking/hermes.client";
import { startSync } from "@/modules/tracking/tracking.service";

const SYNC_INTERVAL_MS = 2 * 60 * 60 * 1000; // 2h (~100 requêtes par synchro, quota Hermes : 5000/jour)

export function startTrackingSyncJob() {
  if (!hermesConfigured) {
    console.log("[tracking] HERMES_PAT_ID / HERMES_PAT_SECRET absents, synchro désactivée");
    return;
  }
  startSync();
  setInterval(() => startSync(), SYNC_INTERVAL_MS);
}
