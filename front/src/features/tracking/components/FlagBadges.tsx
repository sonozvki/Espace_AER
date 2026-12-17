import { Badge, Group, Text } from "@mantine/core";
import { FLAG_LABELS, CRITICAL_FLAGS } from "../types";

export function FlagBadges({ flags, empty = "—" }: { flags: string[]; empty?: string }) {
  if (flags.length === 0) return <Text size="xs" c="dimmed">{empty}</Text>;
  return (
    <Group gap={4}>
      {flags.map((f) => (
        <Badge key={f} size="xs" variant="light" color={CRITICAL_FLAGS.has(f) ? "red" : "orange"}>
          {FLAG_LABELS[f] ?? f}
        </Badge>
      ))}
    </Group>
  );
}
