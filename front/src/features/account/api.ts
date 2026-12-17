import { apiFetch } from "@/lib/api";
import type { MyActivity, MyEpitechStatus } from "@back/modules/my-epitech/my-epitech.types";

export const accountApi = {
  setEpitechToken: (token: string) =>
    apiFetch<{ hasEpitechToken: boolean }>("/auth/epitech-token", {
      method: "PUT",
      body: JSON.stringify({ token }),
    }),

  clearEpitechToken: () =>
    apiFetch<{ hasEpitechToken: boolean }>("/auth/epitech-token", { method: "DELETE" }),
};

export type { MyActivity, MyEpitechStatus };

export const myEpitechApi = {
  status: () => apiFetch<MyEpitechStatus>("/api/my-epitech/token"),
  save: (token: string) =>
    apiFetch<MyEpitechStatus>("/api/my-epitech/token", { method: "PUT", body: JSON.stringify({ token }) }),
  clear: () => apiFetch<MyEpitechStatus>("/api/my-epitech/token", { method: "DELETE" }),
  activities: (from: Date, to: Date) =>
    apiFetch<MyActivity[]>(`/api/my-epitech/activities?${new URLSearchParams({ from: from.toISOString(), to: to.toISOString() })}`),
};
