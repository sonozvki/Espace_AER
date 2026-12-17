import { Alert, Badge, Box, Button, Center, Group, Loader, Stack, Text } from "@mantine/core";
import { IconAlertTriangle, IconMapPin, IconUsers } from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { useMyActivities } from "../hooks";

const TZ = "Europe/Paris";
const dayLabel = (d: Date) =>
  d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
const time = (d: Date) => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });

/** Activités my.epitech où l'utilisateur est intervenant (défenses, exams, pitchs…) */
export function MyActivitiesList({ from, to, emptyText }: { from: Date; to: Date; emptyText: string }) {
  const { data, isLoading, error } = useMyActivities(from, to);

  if (isLoading) return <Center py="md"><Loader size="sm" /></Center>;

  const code = (error as { error?: string } | null)?.error;
  if (code === "no_token" || code === "token_invalid") {
    return (
      <Alert icon={<IconAlertTriangle size={16} />} color="orange" variant="light" title="Jeton my.epitech requis">
        <Stack gap="xs" align="flex-start">
          <Text size="sm">
            {code === "no_token"
              ? "Aucun jeton my.epitech n'est enregistré : colle le tien pour afficher tes activités."
              : "Ton jeton my.epitech a expiré : recolle-le pour réafficher tes activités."}
          </Text>
          <Button component={Link} to="/settings?tab=my-token" variant="light" size="xs" color="orange">
            Mettre à jour
          </Button>
        </Stack>
      </Alert>
    );
  }
  if (error) {
    return <Text size="sm" c="dimmed" ta="center" py="md">my.epitech ne répond pas pour le moment.</Text>;
  }
  if (!data || data.length === 0) return <Text size="sm" c="dimmed" ta="center" py="md">{emptyText}</Text>;

  const now = Date.now();
  return (
    <Stack gap="xs">
      {data.map((a) => {
        const s = new Date(a.start);
        const e = new Date(a.end);
        const past = e.getTime() < now;
        return (
          <Box
            key={a.id}
            p="xs"
            style={{
              borderRadius: 6,
              backgroundColor: "var(--epi-surface)",
              borderLeft: `2px solid var(--mantine-color-${a.isExam ? "red" : "epitech"}-4)`,
              opacity: past ? 0.6 : 1,
            }}
          >
            <Group justify="space-between" wrap="nowrap" align="flex-start">
              <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
                <Text size="sm" fw={600} truncate>{a.title}</Text>
                <Group gap={8} wrap="wrap">
                  <Text size="xs" c="dimmed">{dayLabel(s)} · {time(s)}–{time(e)}</Text>
                  {a.rooms.length > 0 && (
                    <Group gap={2} wrap="nowrap">
                      <IconMapPin size={11} style={{ color: "var(--epi-ghost)" }} />
                      <Text size="xs" c="dimmed">{a.rooms.join(", ")}</Text>
                    </Group>
                  )}
                  <Group gap={2} wrap="nowrap">
                    <IconUsers size={11} style={{ color: "var(--epi-ghost)" }} />
                    <Text size="xs" c="dimmed">{a.registrationsCount} inscrit{a.registrationsCount > 1 ? "s" : ""}</Text>
                  </Group>
                  {a.coInstructors.length > 0 && (
                    <Text size="xs" c="dimmed" truncate>avec {a.coInstructors.join(", ")}</Text>
                  )}
                </Group>
              </Stack>
              <Badge size="xs" variant="light" color={a.isExam ? "red" : "epitech"} style={{ flexShrink: 0 }} ff="monospace">
                {a.unitCode || "—"}
              </Badge>
            </Group>
          </Box>
        );
      })}
    </Stack>
  );
}
