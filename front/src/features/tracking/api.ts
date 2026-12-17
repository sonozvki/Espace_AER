import { apiFetch } from "@/lib/api";
import type {
  ActivityOverview, AerNote, CohortInfo, StudentDetail, StudentOverview, SyncStatus, TestRunDetail, TrackingAlert,
} from "@back/modules/tracking/tracking.types";

export const trackingApi = {
  status: () => apiFetch<SyncStatus>("/api/tracking/status"),
  sync: () => apiFetch<{ started: boolean }>("/api/tracking/sync", { method: "POST" }),
  overview: () => apiFetch<{ students: StudentOverview[]; alerts: TrackingAlert[]; cohorts: CohortInfo[] }>("/api/tracking/overview"),
  activities: () => apiFetch<ActivityOverview[]>("/api/tracking/activities"),
  student: (login: string) => apiFetch<StudentDetail>(`/api/tracking/students/${encodeURIComponent(login)}`),
  run: (id: number) => apiFetch<TestRunDetail>(`/api/tracking/runs/${id}`),
  groupRepo: (groupId: number) => apiFetch<{ repoUrl: string | null }>(`/api/tracking/groups/${groupId}/repo`),
  notes: (login: string) => apiFetch<AerNote[]>(`/api/tracking/students/${encodeURIComponent(login)}/notes`),
  addNote: (login: string, body: { content: string; activityId: number | null }) =>
    apiFetch<AerNote>(`/api/tracking/students/${encodeURIComponent(login)}/notes`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  deleteNote: (id: number) => apiFetch<{ deleted: boolean }>(`/api/tracking/notes/${id}`, { method: "DELETE" }),
};
