import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { accountApi, myEpitechApi } from "./api";

export function useSetEpitechToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => accountApi.setEpitechToken(token),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["auth", "me"] });
      notifications.show({ message: "Token Epitech enregistré", color: "green" });
    },
    onError: () =>
      notifications.show({ message: "Erreur lors de l'enregistrement du token", color: "red" }),
  });
}

export function useClearEpitechToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => accountApi.clearEpitechToken(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["auth", "me"] });
      notifications.show({ message: "Token Epitech supprimé", color: "orange" });
    },
    onError: () =>
      notifications.show({ message: "Erreur lors de la suppression du token", color: "red" }),
  });
}

// ── Jeton my.epitech.eu ─────────────────────────────────────────

const MY_EPITECH_ERRORS: Record<string, string> = {
  invalid_format: "Format non reconnu : colle la valeur complète de @account (ou un JWT).",
  invalid_token: "Jeton refusé par my.epitech.eu (expiré ou invalide). Reconnecte-toi sur my.epitech.eu et recopie @account.",
  upstream_error: "my.epitech.eu ne répond pas, réessaie dans un instant.",
};

export function useMyEpitechStatus() {
  return useQuery({ queryKey: ["my-epitech", "token"], queryFn: myEpitechApi.status });
}

export function useSaveMyEpitechToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => myEpitechApi.save(token),
    onSuccess: (data) => {
      qc.setQueryData(["my-epitech", "token"], data);
      notifications.show({ message: "Jeton my.epitech enregistré", color: "green" });
    },
    onError: (err) => {
      const code = (err as { error?: string } | null)?.error ?? "";
      notifications.show({ message: MY_EPITECH_ERRORS[code] ?? "Erreur lors de l'enregistrement du jeton", color: "red" });
    },
  });
}

export function useClearMyEpitechToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => myEpitechApi.clear(),
    onSuccess: (data) => {
      qc.setQueryData(["my-epitech", "token"], data);
      notifications.show({ message: "Jeton my.epitech supprimé", color: "orange" });
    },
    onError: () => notifications.show({ message: "Erreur lors de la suppression du jeton", color: "red" }),
  });
}

/** Activités my.epitech où l'utilisateur est intervenant, entre from et to */
export function useMyActivities(from: Date, to: Date) {
  return useQuery({
    queryKey: ["my-epitech", "activities", from.toISOString(), to.toISOString()],
    queryFn: () => myEpitechApi.activities(from, to),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
}
