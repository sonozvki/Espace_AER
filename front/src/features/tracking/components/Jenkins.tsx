import { Anchor, Badge, Box, Group, Table, Text, Tooltip } from "@mantine/core";
import { Link } from "react-router-dom";
import { IconCloud, IconCloudRain, IconCloudStorm, IconHaze, IconSun } from "@tabler/icons-react";
import type { TestRunSummary } from "../types";
import { TREND_COLORS, weather } from "../jenkins";
import { dateTime } from "../format";
import { FlagBadges } from "./FlagBadges";

const WEATHER_ICONS = [IconCloudStorm, IconCloudRain, IconCloud, IconHaze, IconSun] as const;
const WEATHER_COLORS = ["#a40000", "#5c7cfa", "#868e96", "#f59f00", "#f08c00"] as const;

/** Icône météo Jenkins : santé du projet sur les 5 derniers passages */
export function WeatherIcon({ history, size = 18 }: { history: TestRunSummary[]; size?: number }) {
  const w = weather(history);
  if (!w) return <Box w={size} />;
  const Icon = WEATHER_ICONS[w.level];
  return (
    <Tooltip label={w.label} withArrow>
      <Icon size={size} color={WEATHER_COLORS[w.level]} style={{ flexShrink: 0 }} />
    </Tooltip>
  );
}

/** Barre de tests empilée (passés / échoués / crashés), comme le résumé de tests Jenkins */
export function TestsBar({ run, w = 120 }: { run: TestRunSummary; w?: number }) {
  const total = run.testsTotal;
  if (total === 0) return <Text size="xs" c="dimmed">aucun test</Text>;
  const failed = Math.max(total - run.testsPassed - run.testsCrashed, 0);
  const pct = (n: number) => `${(n / total) * 100}%`;
  return (
    <Group gap={8} wrap="nowrap">
      <Box style={{ display: "flex", width: w, height: 8, borderRadius: 2, overflow: "hidden", background: "var(--mantine-color-default-border)" }}>
        <Box style={{ width: pct(run.testsPassed), background: TREND_COLORS.passed }} />
        <Box style={{ width: pct(failed), background: TREND_COLORS.failed }} />
        <Box style={{ width: pct(run.testsCrashed), background: TREND_COLORS.crashed }} />
      </Box>
      <Text size="xs" ff="monospace" style={{ whiteSpace: "nowrap" }}>
        {run.testsPassed}/{total}
        {run.testsCrashed > 0 && <Text span size="xs" c="yellow.8"> · {run.testsCrashed} crash</Text>}
      </Text>
    </Group>
  );
}

/** Historique des builds, du plus récent au plus ancien, numérotés #1…#n */
export function BuildHistory({ history, href }: { history: TestRunSummary[]; href: string }) {
  const rows = history.map((r, i) => ({ r, n: i + 1 })).reverse();
  return (
    <Table fz="xs" verticalSpacing={6} highlightOnHover>
      <Table.Thead>
        <Table.Tr>
          <Table.Th w={48}>Build</Table.Th>
          <Table.Th>Date</Table.Th>
          <Table.Th>Type</Table.Th>
          <Table.Th>Tests</Table.Th>
          <Table.Th>Note</Table.Th>
          <Table.Th>Style (F/M/m)</Table.Th>
          <Table.Th>Flags</Table.Th>
          <Table.Th />
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map(({ r, n }) => (
          <Table.Tr key={r.id}>
            <Table.Td>
              <Text size="xs" ff="monospace" fw={600}>#{n}</Text>
            </Table.Td>
            <Table.Td style={{ whiteSpace: "nowrap" }}>{dateTime(r.date)}</Table.Td>
            <Table.Td>
              <Badge size="xs" variant={r.type === "git" ? "outline" : "filled"} color={r.type === "git" ? "gray" : "green"}>
                {r.type === "git" ? "git" : "rendu"}
              </Badge>
            </Table.Td>
            <Table.Td><TestsBar run={r} /></Table.Td>
            <Table.Td ff="monospace">{r.mark !== null ? r.mark.toFixed(1) : "—"}</Table.Td>
            <Table.Td ff="monospace">
              {r.style ? (
                <Text span size="xs" c={r.style.fatal > 0 ? "red" : r.style.major > 0 ? "orange" : undefined}>
                  {r.style.fatal}/{r.style.major}/{r.style.minor}
                </Text>
              ) : "—"}
            </Table.Td>
            <Table.Td><FlagBadges flags={r.failureFlags} empty="" /></Table.Td>
            <Table.Td><Anchor size="xs" component={Link} to={href}>Moulis</Anchor></Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}
