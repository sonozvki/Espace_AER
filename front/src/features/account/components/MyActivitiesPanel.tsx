import { useMemo, useState } from "react";
import { Paper, SegmentedControl, Stack, Text } from "@mantine/core";
import { MyActivitiesList } from "./MyActivities";

const DAY = 24 * 60 * 60 * 1000;
type Range = "upcoming" | "past";

/** Onglet « Mes activités » de Mon compte : 60 jours à venir ou passés */
export function MyActivitiesPanel() {
  const [range, setRange] = useState<Range>("upcoming");
  const { from, to } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return range === "upcoming"
      ? { from: today, to: new Date(today.getTime() + 60 * DAY) }
      : { from: new Date(today.getTime() - 60 * DAY), to: new Date() };
  }, [range]);

  return (
    <Paper p="md" withBorder style={{ borderColor: "var(--epi-border)" }}>
      <Stack gap="md">
        <Text size="sm" c="dimmed">
          Les activités my.epitech où tu es intervenant : défenses, exams, pitchs, follow-ups…
        </Text>
        <SegmentedControl
          value={range}
          onChange={(v) => setRange(v as Range)}
          w="fit-content"
          data={[
            { value: "upcoming", label: "À venir (60 j)" },
            { value: "past", label: "Passées (60 j)" },
          ]}
        />
        <MyActivitiesList
          from={from}
          to={to}
          emptyText={range === "upcoming" ? "Aucune activité prévue sur les 60 prochains jours." : "Aucune activité sur les 60 derniers jours."}
        />
      </Stack>
    </Paper>
  );
}
