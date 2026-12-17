import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Divider, Stack } from "@mantine/core";
import type { TestRunSummary } from "../types";
import { TREND_COLORS } from "../jenkins";

/** Tendance des tests par build, même rendu que le graphe « Tendance » de la page Moulis */
export function HistoryChart({ history }: { history: TestRunSummary[] }) {
  const data = history
    .map((run, i) => ({ run, n: i + 1 }))
    .filter(({ run }) => run.testsTotal > 0)
    .map(({ run, n }) => ({
      build: `#${n}`,
      Réussis: run.testsPassed,
      Échoués: Math.max(run.testsTotal - run.testsPassed - run.testsCrashed, 0),
      Crashés: run.testsCrashed,
    }));
  if (data.length < 2) return null;

  return (
    <Stack gap="xs">
      <Divider label="Tendance" labelPosition="left" />
      <ResponsiveContainer width="100%" height={200}>
        <AreaChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--mantine-color-default-border)" />
          <XAxis dataKey="build" tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} width={28} allowDecimals={false} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Area type="monotone" dataKey="Réussis" stackId="1" stroke={TREND_COLORS.passed} fill={TREND_COLORS.passed} fillOpacity={0.75} isAnimationActive={false} />
          <Area type="monotone" dataKey="Échoués" stackId="1" stroke={TREND_COLORS.failed} fill={TREND_COLORS.failed} fillOpacity={0.75} isAnimationActive={false} />
          <Area type="monotone" dataKey="Crashés" stackId="1" stroke={TREND_COLORS.crashed} fill={TREND_COLORS.crashed} fillOpacity={0.6} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </Stack>
  );
}
