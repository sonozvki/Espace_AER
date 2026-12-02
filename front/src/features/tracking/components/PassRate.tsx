import { Group, Progress, Text } from "@mantine/core";
import { rateColor } from "../format";

/** Taux de tests passés : barre + pourcentage (comparable entre projets, contrairement à la note brute) */
export function PassRate({ rate, w = 90 }: { rate: number | null; w?: number }) {
  if (rate === null) return <Text size="xs" c="dimmed">—</Text>;
  return (
    <Group gap={6} wrap="nowrap">
      <Progress value={rate} color={rateColor(rate)} size="sm" w={w} />
      <Text size="xs" fw={600} w={34}>{rate}%</Text>
    </Group>
  );
}
