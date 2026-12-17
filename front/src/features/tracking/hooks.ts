import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { trackingApi } from "./api";

const STALE = 5 * 60 * 1000;

export function useTrackingStatus() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["tracking", "status"],
    queryFn: trackingApi.status,
    // Pendant une synchro, on interroge le statut toutes les 5 s
    refetchInterval: (q) => (q.state.data?.running ? 5000 : false),
  });

  // Fin de synchro : on recharge les données
  const wasRunning = useRef(false);
  const running = query.data?.running ?? false;
  useEffect(() => {
    if (wasRunning.current && !running) {
      qc.invalidateQueries({ queryKey: ["tracking"] });
      notifications.show({ message: "Synchronisation terminée", color: "green" });
    }
    wasRunning.current = running;
  }, [running, qc]);

  return query;
}

export function useStartSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: trackingApi.sync,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tracking", "status"] }),
    onError: (err: unknown) => {
      const msg = err && typeof err === "object" && "error" in err ? String(err.error) : "Erreur";
      notifications.show({ message: msg, color: "red" });
    },
  });
}

export function useTrackingOverview() {
  return useQuery({ queryKey: ["tracking", "overview"], queryFn: trackingApi.overview, staleTime: STALE });
}

export function useTrackingActivities() {
  return useQuery({ queryKey: ["tracking", "activities"], queryFn: trackingApi.activities, staleTime: STALE });
}

export function useTrackingStudent(login: string) {
  return useQuery({
    queryKey: ["tracking", "student", login],
    queryFn: () => trackingApi.student(login),
    enabled: login !== "",
    staleTime: STALE,
    retry: false,
  });
}

export function useTestRunDetail(id: number | null) {
  return useQuery({
    queryKey: ["tracking", "run", id],
    queryFn: () => trackingApi.run(id!),
    enabled: id !== null,
    staleTime: Infinity, // un passage ne change jamais
    retry: false,
  });
}

export function useAerNotes(login: string) {
  return useQuery({
    queryKey: ["tracking", "notes", login],
    queryFn: () => trackingApi.notes(login),
    enabled: login !== "",
  });
}

export function useAddAerNote(login: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { content: string; activityId: number | null }) => trackingApi.addNote(login, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tracking", "notes", login] }),
    onError: (e: Error) => notifications.show({ color: "red", title: "Signalement non enregistré", message: e.message }),
  });
}

export function useDeleteAerNote(login: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => trackingApi.deleteNote(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tracking", "notes", login] }),
    onError: (e: Error) => notifications.show({ color: "red", title: "Suppression impossible", message: e.message }),
  });
}

/** Repo GitHub d'un groupe Hermes (null si inconnu) */
export function useGroupRepo(groupId: number | null) {
  return useQuery({
    queryKey: ["tracking", "group-repo", groupId],
    queryFn: () => trackingApi.groupRepo(groupId!),
    enabled: groupId !== null,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
}
