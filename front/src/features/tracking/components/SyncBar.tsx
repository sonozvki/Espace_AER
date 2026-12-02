import { Alert, Button, Group, Loader, Text } from "@mantine/core";
import { IconRefresh, IconAlertCircle } from "@tabler/icons-react";
import { useStartSync, useTrackingStatus } from "../hooks";
import { dateTime } from "../format";

export function SyncBar() {
  const { data: status } = useTrackingStatus();
  const sync = useStartSync();

  if (status && !status.configured) {
    return (
      <Alert icon={<IconAlertCircle size={16} />} color="orange" title="Hermes non configuré">
        Renseigne HERMES_PAT_ID et HERMES_PAT_SECRET dans le .env du back (token créé sur hermes.epitest.eu/pat).
      </Alert>
    );
  }

  return (
    <Group gap="sm">
      {status?.running ? (
        <Group gap={6}>
          <Loader size="xs" />
          <Text size="sm" c="dimmed">Synchronisation en cours (≈ 2 min)…</Text>
        </Group>
      ) : (
        <Text size="sm" c="dimmed">
          {status?.lastSyncAt ? `Dernière synchro : ${dateTime(status.lastSyncAt)}` : "Jamais synchronisé"}
        </Text>
      )}
      {status?.lastError && !status.running && (
        <Text size="sm" c="orange">{status.lastError}</Text>
      )}
      <Button
        size="xs"
        variant="light"
        leftSection={<IconRefresh size={14} />}
        loading={sync.isPending}
        disabled={status?.running}
        onClick={() => sync.mutate()}
      >
        Synchroniser
      </Button>
    </Group>
  );
}
