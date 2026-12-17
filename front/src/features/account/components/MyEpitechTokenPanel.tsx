import { useState } from "react";
import {
  Anchor, Badge, Button, Center, Code, Divider, Group, List, Loader, Paper, Stack, Text, Textarea, ThemeIcon,
} from "@mantine/core";
import { IconCheck, IconKey, IconTrash } from "@tabler/icons-react";
import { useClearMyEpitechToken, useMyEpitechStatus, useSaveMyEpitechToken } from "@/features/account/hooks";

function formatExpiry(iso: string) {
  return new Date(iso).toLocaleString("fr-FR", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris",
  });
}

export function MyEpitechTokenPanel() {
  const { data: status, isLoading } = useMyEpitechStatus();
  const save = useSaveMyEpitechToken();
  const clear = useClearMyEpitechToken();
  const [value, setValue] = useState("");

  if (isLoading) return <Center py="md"><Loader size="sm" /></Center>;
  const connected = status?.connected ?? false;
  const expired = status?.expiresAt ? new Date(status.expiresAt).getTime() < Date.now() : false;

  return (
    <Paper p="lg" withBorder style={{ borderColor: "var(--epi-border)" }}>
      <Group justify="space-between" mb="md" wrap="nowrap">
        <Group wrap="nowrap">
          <ThemeIcon variant="light" color="epitech" size="lg"><IconKey size={18} /></ThemeIcon>
          <div>
            <Text fw={700} size="lg">Compte my.epitech.eu</Text>
            <Text size="sm" c="dimmed">Nouvel intra : photos de la promo, achievements, inscriptions aux projets.</Text>
          </div>
        </Group>
        <Badge
          color={!connected ? "gray" : expired && !status?.refreshable ? "red" : "green"}
          variant="light"
          leftSection={connected ? <IconCheck size={12} /> : undefined}
        >
          {!connected ? "Non connecté" : expired && !status?.refreshable ? "Expiré" : "Connecté"}
        </Badge>
      </Group>

      {connected && status && (
        <Stack gap={2} mb="sm">
          {status.login && <Text size="sm">Compte : <Code>{status.login}</Code></Text>}
          {status.expiresAt && (
            <Text size="sm" c="dimmed">
              Jeton actuel valable jusqu'au {formatExpiry(status.expiresAt)}
              {status.refreshable ? " — renouvelé automatiquement grâce au refresh token." : " — pas de refresh token, il faudra le recoller."}
            </Text>
          )}
        </Stack>
      )}

      <Divider my="md" />

      <Stack gap="sm">
        <Text size="sm" fw={600}>Comment récupérer ton jeton ?</Text>
        <List size="sm" spacing={4} c="dimmed" type="ordered">
          <List.Item>
            Connecte-toi sur{" "}
            <Anchor href="https://my.epitech.eu" target="_blank" rel="noreferrer">my.epitech.eu</Anchor>.
          </List.Item>
          <List.Item>
            Clic droit → <Code>Inspecter l'élément</Code> (ou <Code>F12</Code>) → onglet <Code>Application</Code>.
          </List.Item>
          <List.Item>
            Dans <Code>Session Storage</Code> → <Code>https://my.epitech.eu</Code>, sélectionne la clé <Code>@account</Code>.
          </List.Item>
          <List.Item>Copie sa valeur entière (elle contient le token et le refresh token) et colle-la ci-dessous.</List.Item>
        </List>

        <Textarea
          label="Valeur de @account"
          placeholder={connected ? "Un jeton est déjà enregistré — colle une nouvelle valeur pour le remplacer" : '{"token":"eyJ…","refresh_token":"eyJ…", …}'}
          autoComplete="off"
          spellCheck={false}
          autosize
          minRows={3}
          maxRows={6}
          styles={{ input: { fontFamily: "monospace", fontSize: 12 } }}
          value={value}
          onChange={(e) => setValue(e.currentTarget.value)}
        />

        <Group justify="flex-end">
          {connected && (
            <Button variant="subtle" color="red" leftSection={<IconTrash size={14} />} loading={clear.isPending} onClick={() => clear.mutate()}>
              Supprimer
            </Button>
          )}
          <Button
            loading={save.isPending}
            disabled={value.trim().length < 20}
            onClick={() => save.mutate(value.trim(), { onSuccess: () => setValue("") })}
          >
            {connected ? "Mettre à jour" : "Enregistrer"}
          </Button>
        </Group>

        <Text size="xs" c="dimmed">
          Le jeton est vérifié auprès de my.epitech.eu puis stocké chiffré ; il n'est jamais réaffiché.
          Se déconnecter de my.epitech.eu invalide le refresh token : il faudra alors le recoller ici.
        </Text>
      </Stack>
    </Paper>
  );
}
