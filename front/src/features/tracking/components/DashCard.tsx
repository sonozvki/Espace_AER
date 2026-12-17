import type { ReactNode } from "react";
import { Badge, Box, Group, Paper, Stack, Text, Tooltip } from "@mantine/core";
import { IconArrowRight, type Icon } from "@tabler/icons-react";

export const MONO = '"IBM Plex Mono", ui-monospace, "SF Mono", Menlo, monospace';

/** Couleur Mantine (« blue », « grape »…) ou CSS brute */
export const cssColor = (c: string) => (c.startsWith("#") || c.startsWith("var(") ? c : `var(--mantine-color-${c}-6)`);

export type Segment = { color: string; label?: string };

/** Barre segmentée façon my.epitech : un segment par élément (projet, critère, jour…) */
export function SegmentBar({ segments, max = 70 }: { segments: Segment[]; max?: number }) {
  if (segments.length === 0) return null;
  // Trop d'éléments : barre proportionnelle par couleur
  if (segments.length > max) {
    const counts = new Map<string, number>();
    for (const s of segments) counts.set(s.color, (counts.get(s.color) ?? 0) + 1);
    return (
      <Box style={{ display: "flex", gap: 3, height: 7 }}>
        {[...counts.entries()].map(([c, n]) => (
          <Box key={c} style={{ flex: n, background: cssColor(c) }} />
        ))}
      </Box>
    );
  }
  return (
    <Box style={{ display: "flex", gap: 3, height: 7 }}>
      {segments.map((s, i) =>
        s.label ? (
          <Tooltip key={i} label={s.label} withArrow openDelay={100}>
            <Box style={{ flex: 1, background: cssColor(s.color) }} />
          </Tooltip>
        ) : (
          <Box key={i} style={{ flex: 1, background: cssColor(s.color) }} />
        )
      )}
    </Box>
  );
}

type DashCardProps = {
  icon: Icon;
  title: string;
  color: string;
  subtitle?: ReactNode;
  value: ReactNode;
  suffix?: ReactNode;
  segments?: Segment[];
  footer?: ReactNode;
  footerColor?: string;
  alert?: string;
  highlight?: boolean;
  onClick?: () => void;
};

/** Carte du tableau de bord étudiant (style « overview » de my.epitech) */
export function DashCard({
  icon: Icon, title, color, subtitle, value, suffix, segments, footer, footerColor, alert, highlight, onClick,
}: DashCardProps) {
  const c = cssColor(color);
  return (
    <Paper
      p="lg"
      radius={0}
      withBorder
      onClick={onClick}
      style={{
        background: "var(--epi-panel)",
        borderColor: highlight ? c : "var(--epi-border)",
        cursor: onClick ? "pointer" : undefined,
        display: "flex",
        flexDirection: "column",
        height: "100%",
      }}
    >
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Stack gap={4} style={{ minWidth: 0 }}>
          <Group gap={8} wrap="nowrap">
            <Icon size={16} color={c} style={{ flexShrink: 0 }} />
            <Text fw={700} size="xs" tt="uppercase" style={{ fontFamily: MONO, color: c, letterSpacing: "0.08em" }}>
              {title}
            </Text>
          </Group>
          {subtitle && (
            <Text size="xs" c="dimmed" truncate style={{ fontFamily: MONO }}>{subtitle}</Text>
          )}
        </Stack>
        {onClick && <IconArrowRight size={16} style={{ flexShrink: 0, opacity: 0.7 }} />}
      </Group>

      <Group justify="space-between" align="flex-end" mt="lg" mb="sm" wrap="nowrap">
        <Group gap={10} align="baseline" wrap="nowrap">
          <Text ff="Anton, sans-serif" style={{ fontSize: "2.9rem", lineHeight: 1, color: c }}>{value}</Text>
          {suffix && <Text size="sm" c="dimmed" style={{ fontFamily: MONO }}>{suffix}</Text>}
        </Group>
        {alert && (
          <Badge color="red" variant="light" radius={2} style={{ fontFamily: MONO, border: "1px solid var(--mantine-color-red-3)" }}>
            {alert}
          </Badge>
        )}
      </Group>

      {segments && <SegmentBar segments={segments} />}

      <Box mt="auto" pt="sm">
        {footer && (
          <Text size="xs" style={{ fontFamily: MONO, color: footerColor ? cssColor(footerColor) : "var(--mantine-color-dimmed)" }} lineClamp={2}>
            {footer}
          </Text>
        )}
      </Box>
    </Paper>
  );
}
