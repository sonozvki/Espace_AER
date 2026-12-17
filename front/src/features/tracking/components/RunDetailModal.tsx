import { Accordion, Badge, Center, Code, Group, Loader, Modal, Stack, Text } from "@mantine/core";
import { useTestRunDetail } from "../hooks";
import { FlagBadges } from "./FlagBadges";
import { dateTime } from "../format";

const STATUS_COLOR: Record<string, string> = { Passed: "green", Failed: "red", Crashed: "grape", Skipped: "gray" };

export function RunDetailModal({ runId, onClose }: { runId: number | null; onClose: () => void }) {
  const { data, isLoading, isError } = useTestRunDetail(runId);

  return (
    <Modal opened={runId !== null} onClose={onClose} size="xl" title={<Text fw={600}>Détail du passage</Text>}>
      {isLoading && <Center py="xl"><Loader /></Center>}
      {isError && <Text c="red" size="sm">Impossible de charger le détail depuis Hermes.</Text>}
      {data && (
        <Stack gap="md">
          <Group gap="sm">
            <Badge variant="outline">{data.type}</Badge>
            <Text size="sm" c="dimmed">{dateTime(data.date)}</Text>
            {data.mark !== null && <Text size="sm" fw={600}>Note : {data.mark.toFixed(1)}</Text>}
            <FlagBadges flags={data.failureFlags} empty="Aucun flag" />
          </Group>

          {data.bannedFunctions && <Text size="sm" c="red">{data.bannedFunctions}</Text>}
          {data.deliveryError && (
            <Stack gap={4}>
              <Text size="sm" fw={600}>Erreur de rendu</Text>
              <Code block mah={160} style={{ overflow: "auto" }}>{data.deliveryError}</Code>
            </Stack>
          )}
          {data.makeLog && data.failureFlags.includes("make-error") && (
            <Stack gap={4}>
              <Text size="sm" fw={600}>Log make</Text>
              <Code block mah={200} style={{ overflow: "auto" }}>{data.makeLog}</Code>
            </Stack>
          )}

          <Accordion multiple variant="separated">
            {data.skills.map((skill) => {
              const passed = skill.tests.filter((t) => t.status === "Passed").length;
              return (
                <Accordion.Item key={skill.name} value={skill.name}>
                  <Accordion.Control>
                    <Group justify="space-between" pr="sm">
                      <Text size="sm" fw={500}>{skill.name}</Text>
                      <Badge size="sm" variant="light" color={passed === skill.tests.length ? "green" : passed === 0 ? "red" : "yellow"}>
                        {passed}/{skill.tests.length}
                      </Badge>
                    </Group>
                  </Accordion.Control>
                  <Accordion.Panel>
                    <Stack gap={6}>
                      {skill.tests.map((t) => (
                        <Stack key={t.name} gap={2}>
                          <Group gap={6} wrap="nowrap">
                            <Badge size="xs" color={STATUS_COLOR[t.status] ?? "gray"}>{t.status}</Badge>
                            <Text size="sm">{t.name}</Text>
                            {t.mandatory && <Badge size="xs" variant="outline" color="red">obligatoire</Badge>}
                          </Group>
                          {t.comment && t.status !== "Passed" && (
                            <Code block fz="xs" mah={120} style={{ overflow: "auto" }}>{t.comment}</Code>
                          )}
                        </Stack>
                      ))}
                    </Stack>
                  </Accordion.Panel>
                </Accordion.Item>
              );
            })}
          </Accordion>
          {data.skills.length === 0 && <Text size="sm" c="dimmed">Pas de détail de tests pour ce passage.</Text>}
        </Stack>
      )}
    </Modal>
  );
}
