import { useMemo } from "react";
import { Badge, Divider, Group, Paper, Text, ThemeIcon } from "@mantine/core";
import { IconSchool } from "@tabler/icons-react";
import { MyActivitiesList } from "@/features/account/components/MyActivities";

const DAY = 24 * 60 * 60 * 1000;

/** Tableau de bord : activités my.epitech où l'AER intervient dans les 14 prochains jours */
export function EpitechPanel() {
  const { from, to } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return { from: today, to: new Date(today.getTime() + 14 * DAY) };
  }, []);

  return (
    <Paper p="md" withBorder style={{ borderColor: "var(--epi-border)" }}>
      <Group mb="md">
        <ThemeIcon variant="light" color="epitech">
          <IconSchool size={16} />
        </ThemeIcon>
        <Text fw={700} ff="Anton, sans-serif" size="lg">
          Mes activités Epitech à venir
        </Text>
        <Badge size="xs" variant="light" color="gray" ml="auto">
          14 prochains jours
        </Badge>
      </Group>
      <Divider mb="md" />
      <MyActivitiesList from={from} to={to} emptyText="Aucune activité assignée sur les 14 prochains jours." />
    </Paper>
  );
}
