import { Link } from "react-router-dom";
import { Alert, Button, Code, Group, Loader, Paper, Stack, Text } from "@mantine/core";
import { IconExternalLink } from "@tabler/icons-react";
import { useTestRunDetail } from "../hooks";
import { dateTime } from "../format";
import { moulisLink } from "../student-stats";
import type { StudentProject } from "../types";

/** La dernière TA (passage git, à défaut le dernier passage) signale-t-elle des fonctions interdites ? */
export const bannedNow = (p: StudentProject) =>
  (p.latestGit ?? p.history.at(-1))?.failureFlags.includes("banned") ?? false;

/**
 * Bloc « fonctions interdites » d'un projet, affiché seulement si la dernière TA les signale encore :
 * log de la moulinette lu en direct sur Hermes.
 */
export function BannedFunctionsPanel({ project: p, login, showProjectLink = false }: {
  project: StudentProject; login: string; showProjectLink?: boolean;
}) {
  const active = bannedNow(p);
  const last = active ? p.latestGit ?? p.history.at(-1) ?? null : null;
  const { data, isLoading, isError } = useTestRunDetail(last?.id ?? null);
  if (!last) return null;

  return (
    <Paper
      withBorder
      radius={0}
      p="md"
      style={{
        background: "var(--epi-panel)",
        borderColor: "var(--epi-border)",
        borderLeft: "4px solid var(--mantine-color-red-6)",
      }}
    >
      <Group justify="space-between" align="flex-start" mb="sm">
        <Stack gap={2}>
          <Group gap="sm">
            <Text fw={700}>{p.activity.name}</Text>
            <Text size="xs" c="dimmed" ff="monospace">{p.activity.unitCode}</Text>
          </Group>
          <Text size="xs" c="dimmed">
            Dernière TA du {dateTime(last.date)}
          </Text>
        </Stack>
        <Group gap="xs">
          {showProjectLink && (
            <Button component={Link} to={`/mytrombi/${encodeURIComponent(login)}/projets/${p.activity.id}`} size="xs" variant="default">
              Page du projet
            </Button>
          )}
          <Button component={Link} to={moulisLink(p)} size="xs" variant="light" leftSection={<IconExternalLink size={12} />}>
            Moulis
          </Button>
        </Group>
      </Group>

      {isLoading ? (
        <Group gap="xs"><Loader size="xs" /><Text size="xs" c="dimmed">Chargement du log de la moulinette…</Text></Group>
      ) : isError ? (
        <Alert color="orange" variant="light" p="xs">Log indisponible (Hermes injoignable).</Alert>
      ) : data?.bannedFunctions ? (
        <Code block style={{ maxHeight: 260, overflow: "auto", whiteSpace: "pre-wrap" }}>{data.bannedFunctions.trim()}</Code>
      ) : (
        <Text size="xs" c="dimmed">La moulinette n'a pas fourni le détail des fonctions.</Text>
      )}
    </Paper>
  );
}
