import { type ReactNode, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ActionIcon, Badge, Box, Button, Collapse, Group, Paper, SegmentedControl, SimpleGrid, Stack, Table, Text, Tooltip } from "@mantine/core";
import type { StudentDetail, StudentProject, TrackingAlert } from "../types";
import { dateTime, rateColor, relativeDays, shortDate } from "../format";
import { alertsSummary, groupByModule, refRun } from "../student-stats";
import { IconBrandGithub, IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { PassRate } from "./PassRate";
import { WeatherIcon } from "./Jenkins";
import { bannedNow } from "./BannedFunctions";

export const STATUS_COLOR = { ongoing: "blue", finished: "gray", upcoming: "teal" } as const;
export const STATUS_LABEL = { ongoing: "En cours", finished: "Terminé", upcoming: "À venir" } as const;

type Filter = "all" | "ongoing" | "finished";

function achievementsCell(p: StudentProject) {
  const list = (p.my?.achievements ?? []).filter((a) => a.percentage !== null);
  if (list.length === 0) return <Text size="sm" c="dimmed">—</Text>;
  const ok = list.filter((a) => a.percentage! >= 100).length;
  const ratio = ok / list.length;
  return (
    <Text size="sm" fw={600} c={ratio >= 0.75 ? "green" : ratio >= 0.5 ? "yellow.8" : ratio > 0 ? "orange" : "red"}>
      {ok}/{list.length}
    </Text>
  );
}

/** Boutons de filtre par module (style page Moulis) ; rien si un seul module */
export function ModulePicker({
  modules, value, onChange,
}: { modules: string[]; value: string | null; onChange: (m: string | null) => void }) {
  if (modules.length <= 1) return null;
  return (
    <Group gap={6} wrap="wrap">
      <Button
        size="xs"
        variant={value === null ? "filled" : "default"}
        color={value === null ? "epitech" : undefined}
        onClick={() => onChange(null)}
      >
        Tous les modules
      </Button>
      {modules.map((m) => (
        <Button
          key={m}
          size="xs"
          variant={value === m ? "filled" : "default"}
          color={value === m ? "epitech" : undefined}
          onClick={() => onChange(value === m ? null : m)}
          styles={{ root: { fontFamily: "monospace", letterSpacing: "0.02em" } }}
        >
          {m}
        </Button>
      ))}
    </Group>
  );
}

/** Modules repliés (tous dépliés par défaut) */
function useCollapsedModules() {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggle = (code: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code); else next.add(code);
      return next;
    });
  return { isOpen: (code: string) => !collapsed.has(code), toggle };
}

/** Moulinettes utilisées : TA (passages déclenchés par un push) + passages de rendu */
function moulinettesCell(p: StudentProject) {
  const ta = p.history.filter((r) => r.type === "git").length;
  const delivery = p.history.filter((r) => r.type === "delivery").length;
  if (ta + delivery === 0) return <Text size="sm" c="dimmed">—</Text>;
  return (
    <Tooltip label={`${ta} TA (push) · ${delivery} moulinette(s) de rendu`} withArrow>
      <Text size="sm" style={{ whiteSpace: "nowrap" }}>
        <Text span fw={600}>{ta}</Text> TA
        {delivery > 0 && <Text span c="dimmed"> · {delivery} rendu</Text>}
      </Text>
    </Tooltip>
  );
}

/** Bloc d'un module : synthèse (réussite, alertes, achievements…) + projets dépliables */
function ModuleBlock({
  unitCode, projects, alerts, open, onToggle, children,
}: {
  unitCode: string; projects: StudentProject[]; alerts: TrackingAlert[];
  open: boolean; onToggle: () => void; children: ReactNode;
}) {
  const ids = new Set(projects.map((p) => p.activity.id));
  const modAlerts = alerts.filter((a) => ids.has(a.activityId));
  const critical = modAlerts.filter((a) => a.severity === "critical").length;
  const rates = projects.map((p) => refRun(p)?.passRate).filter((r): r is number => r != null);
  const avg = rates.length > 0 ? Math.round(rates.reduce((s, r) => s + r, 0) / rates.length) : null;
  const ongoing = projects.filter((p) => p.activity.status === "ongoing").length;
  const graded = projects.flatMap((p) => p.my?.achievements ?? []).filter((a) => a.percentage !== null);
  const achOk = graded.filter((a) => a.percentage! >= 100).length;
  const lastPush = projects.map((p) => p.lastPushAt).filter((d): d is string => d !== null).sort().at(-1) ?? null;
  const absences = projects.reduce((s, p) => s + (p.my?.absenceCount ?? 0), 0);

  const state = critical > 0
    ? { label: "Alerte", color: "red" }
    : modAlerts.length > 0 ? { label: "À suivre", color: "orange" } : { label: "OK", color: "green" };

  const lines: { label: string; value: ReactNode; color?: string }[] = [
    { label: "Réussite moyenne", value: avg === null ? "—" : `${avg} %`, color: avg === null ? undefined : rateColor(avg) },
    { label: "Projets", value: `${projects.length}${ongoing > 0 ? ` · ${ongoing} en cours` : ""}` },
    {
      label: "Alertes",
      value: modAlerts.length === 0 ? "aucune" : `${modAlerts.length}${critical > 0 ? ` (${critical} critique${critical > 1 ? "s" : ""})` : ""}`,
      color: critical > 0 ? "red" : modAlerts.length > 0 ? "orange" : undefined,
    },
    { label: "Achievements", value: graded.length > 0 ? `${achOk} / ${graded.length}` : "—" },
    { label: "Dernier push", value: relativeDays(lastPush), color: lastPush === null && ongoing > 0 ? "red" : undefined },
    { label: "Absences", value: absences, color: absences > 0 ? "orange" : undefined },
  ];

  return (
    <Paper
      withBorder
      radius={0}
      style={{
        background: "var(--epi-panel)",
        borderColor: "var(--epi-border)",
        borderLeft: `4px solid var(--mantine-color-${state.color}-6)`,
      }}
    >
      <Box p="md" onClick={onToggle} style={{ cursor: "pointer", userSelect: "none" }}>
        <Group justify="space-between" mb="sm">
          <Group gap="sm">
            {open ? <IconChevronDown size={18} /> : <IconChevronRight size={18} />}
            <Text fw={700} ff="monospace">{unitCode}</Text>
            <Badge size="sm" color={state.color} variant={critical > 0 ? "filled" : "light"}>{state.label}</Badge>
          </Group>
          <Text size="xs" c="dimmed">{open ? "replier" : `voir les ${projects.length} projet${projects.length > 1 ? "s" : ""}`}</Text>
        </Group>
        <SimpleGrid cols={{ base: 2, sm: 3, lg: 6 }} spacing="sm" verticalSpacing={6}>
          {lines.map((l) => (
            <Stack key={l.label} gap={0}>
              <Text size="xs" c="dimmed" tt="uppercase" style={{ letterSpacing: "0.05em" }}>{l.label}</Text>
              <Text size="sm" fw={600} c={l.color}>{l.value}</Text>
            </Stack>
          ))}
        </SimpleGrid>
        {modAlerts.length > 0 && (
          <Text size="xs" c={critical > 0 ? "red" : "orange"} mt="sm">{alertsSummary(modAlerts)}</Text>
        )}
      </Box>
      <Collapse in={open}>
        <Box style={{ borderTop: "1px solid var(--epi-border)" }}>{children}</Box>
      </Collapse>
    </Paper>
  );
}

/**
 * Projets regroupés en blocs par module : filtre par statut, boutons de modules,
 * modules et projets triés du push le plus récent au plus ancien.
 */
export function ModuleGroupedView({
  data, projects: source, emptyText = "Aucun projet pour ce filtre.", renderTable,
}: {
  data: StudentDetail;
  projects: StudentProject[];
  emptyText?: string;
  renderTable: (projects: StudentProject[]) => ReactNode;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const modules = useCollapsedModules();
  const [moduleFilter, setModuleFilter] = useState<string | null>(null);

  const visible = source.filter((p) => p.activity.status !== "upcoming");
  const counts: Record<Filter, number> = {
    all: visible.length,
    ongoing: visible.filter((p) => p.activity.status === "ongoing").length,
    finished: visible.filter((p) => p.activity.status === "finished").length,
  };
  const rows = visible.filter((p) => filter === "all" || p.activity.status === filter);

  // Modules (et projets dans chaque module) triés du push le plus récent au plus ancien
  const byPush = (a: string | null, b: string | null) => (b ?? "").localeCompare(a ?? "");
  const lastPushOf = (ps: StudentProject[]) => ps.map((p) => p.lastPushAt).filter((d): d is string => d !== null).sort().at(-1) ?? null;
  const grouped = groupByModule(rows)
    .map((m) => ({ ...m, projects: [...m.projects].sort((a, b) => byPush(a.lastPushAt, b.lastPushAt)) }))
    .sort((a, b) => byPush(lastPushOf(a.projects), lastPushOf(b.projects)) || a.unitCode.localeCompare(b.unitCode));
  const moduleCodes = grouped.map((m) => m.unitCode);
  const activeModule = moduleFilter && moduleCodes.includes(moduleFilter) ? moduleFilter : null;
  const shownModules = grouped.filter((m) => !activeModule || m.unitCode === activeModule);

  return (
    <Stack gap="md">
      <SegmentedControl
        value={filter}
        onChange={(v) => setFilter(v as Filter)}
        w="fit-content"
        data={[
          { value: "all", label: `Tous (${counts.all})` },
          { value: "ongoing", label: `En cours (${counts.ongoing})` },
          { value: "finished", label: `Terminés (${counts.finished})` },
        ]}
      />
      <ModulePicker modules={moduleCodes} value={activeModule} onChange={setModuleFilter} />
      {rows.length === 0 ? (
        <Text c="dimmed" ta="center" py="xl">{emptyText}</Text>
      ) : (
        shownModules.map(({ unitCode, projects }) => (
          <ModuleBlock
            key={unitCode}
            unitCode={unitCode}
            projects={projects}
            alerts={data.alerts}
            open={modules.isOpen(unitCode)}
            onToggle={() => modules.toggle(unitCode)}
          >
            {renderTable(projects)}
          </ModuleBlock>
        ))
      )}
    </Stack>
  );
}

/** Tous les projets de l'étudiant ; un clic ouvre la page du projet */
export function StudentProjectsTable({ data, login }: { data: StudentDetail; login: string }) {
  const navigate = useNavigate();
  return (
    <ModuleGroupedView
      data={data}
      projects={data.projects}
      renderTable={(projects) => (
            <Table withColumnBorders striped highlightOnHover style={{ cursor: "pointer" }}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Projet</Table.Th>
                  <Table.Th>Deadline</Table.Th>
                  <Table.Th>Dernier push</Table.Th>
                  <Table.Th>Dernière TA</Table.Th>
                  <Table.Th>Achievements</Table.Th>
                  <Table.Th>Absences</Table.Th>
                  <Table.Th>Moulinettes</Table.Th>
                  <Table.Th w={44} />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {projects.map((p) => (
                  <Table.Tr
                    key={p.activity.id}
                    onClick={() => navigate(`/mytrombi/${encodeURIComponent(login)}/projets/${p.activity.id}`)}
                  >
                    <Table.Td>
                      <Group gap="sm" wrap="nowrap">
                        <WeatherIcon history={p.history} />
                        <Group gap={6}>
                          <Text size="sm" fw={500}>{p.activity.name}</Text>
                          <Badge size="xs" variant="light" color={STATUS_COLOR[p.activity.status]}>
                            {STATUS_LABEL[p.activity.status]}
                          </Badge>
                          {bannedNow(p) && (
                            <Badge
                              size="xs"
                              color="red"
                              variant="filled"
                              style={{ cursor: "pointer" }}
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/mytrombi/${encodeURIComponent(login)}/fonctions-interdites`);
                              }}
                            >
                              Fct. interdite
                            </Badge>
                          )}
                        </Group>
                      </Group>
                    </Table.Td>
                    <Table.Td><Text size="sm">{shortDate(p.activity.deadline)}</Text></Table.Td>
                    <Table.Td>
                      <Tooltip label={p.lastPushAt ? dateTime(p.lastPushAt) : "Aucun push sur main/master"} withArrow>
                        <Text size="sm" c={p.lastPushAt === null && p.activity.status === "ongoing" ? "red" : undefined}>
                          {relativeDays(p.lastPushAt)}
                        </Text>
                      </Tooltip>
                    </Table.Td>
                    <Table.Td>
                      {p.latestGit ? (
                        <Tooltip label={`${p.latestGit.testsPassed}/${p.latestGit.testsTotal} tests · ${dateTime(p.latestGit.date)}`} withArrow>
                          <div><PassRate rate={p.latestGit.passRate} w={80} /></div>
                        </Tooltip>
                      ) : <Text size="sm" c="dimmed">—</Text>}
                    </Table.Td>
                    <Table.Td>{achievementsCell(p)}</Table.Td>
                    <Table.Td>
                      {p.my
                        ? <Text size="sm" c={p.my.absenceCount > 0 ? "orange" : undefined}>{p.my.absenceCount}</Text>
                        : <Text size="sm" c="dimmed">—</Text>}
                    </Table.Td>
                    <Table.Td>{moulinettesCell(p)}</Table.Td>
                    <Table.Td ta="right">
                      {p.my?.repoUrl && (
                        <Tooltip label="Ouvrir le repo GitHub" withArrow>
                          <ActionIcon
                            component="a"
                            href={p.my.repoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            variant="transparent"
                            size="md"
                            aria-label="Repo GitHub"
                            style={{ color: "var(--mantine-color-black)" }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <IconBrandGithub size={20} />
                          </ActionIcon>
                        </Tooltip>
                      )}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
      )}
    />
  );
}
