import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Avatar, Badge, Center, Group, Loader, SegmentedControl, Stack, Switch, Table, Tabs, Text, TextInput, Title,
  UnstyledButton, rem,
} from "@mantine/core";
import {
  IconSearch, IconAlertTriangle, IconUsers, IconListDetails, IconChevronUp, IconChevronDown, IconSelector,
} from "@tabler/icons-react";
import { useTrackingActivities, useTrackingOverview } from "@/features/tracking/hooks";
import { SyncBar } from "@/features/tracking/components/SyncBar";
import { PassRate } from "@/features/tracking/components/PassRate";
import { FLAG_LABELS, type StudentOverview, type TrackingAlert } from "@/features/tracking/types";
import { rateColor, relativeDays, shortDate } from "@/features/tracking/format";
import { ALERT_LABELS } from "@/features/tracking/student-stats";
import { avatarUrl } from "@/features/tracking/components/StudentBanner";

type SortKey = "lastName" | "avgPassRate" | "ongoingPassRate" | "projectsCount" | "lastPushAt" | "bannedProjects" | "alerts";
type SortDir = "asc" | "desc";

function sortValue(s: StudentOverview, key: SortKey): number | string | null {
  switch (key) {
    case "lastName": return `${s.lastName} ${s.firstName}`;
    case "alerts": return s.alerts.critical * 100 + s.alerts.warning;
    case "lastPushAt": return s.lastPushAt;
    default: return s[key];
  }
}

function sortStudents(rows: StudentOverview[], key: SortKey, dir: SortDir) {
  return [...rows].sort((a, b) => {
    const av = sortValue(a, key);
    const bv = sortValue(b, key);
    // Valeurs manquantes toujours en bas, quel que soit le sens
    if (av === null && bv === null) return 0;
    if (av === null) return 1;
    if (bv === null) return -1;
    const cmp = typeof av === "string" ? av.localeCompare(bv as string) : av - (bv as number);
    return dir === "asc" ? cmp : -cmp;
  });
}

function SortTh({ children, sortKey, active, dir, onSort }: {
  children: React.ReactNode;
  sortKey: SortKey;
  active: SortKey;
  dir: SortDir;
  onSort: (k: SortKey) => void;
}) {
  const isActive = active === sortKey;
  const Icon = isActive ? (dir === "asc" ? IconChevronUp : IconChevronDown) : IconSelector;
  return (
    <Table.Th>
      <UnstyledButton
        onClick={() => onSort(sortKey)}
        style={{ display: "flex", alignItems: "center", gap: rem(4), userSelect: "none" }}
      >
        <Text size="sm" fw={600}>{children}</Text>
        <Icon size={14} style={{ opacity: isActive ? 1 : 0.4 }} />
      </UnstyledButton>
    </Table.Th>
  );
}

function Rate({ rate }: { rate: number | null }) {
  if (rate === null) return <Text size="sm" c="dimmed">—</Text>;
  return <Text size="sm" fw={600} c={rateColor(rate)}>{rate}%</Text>;
}

const STALE_PUSH_DAYS = 5;

/** « NONE » = étudiants dont la promo n'est pas encore déterminée */
const inCohort = (studentCohort: string | null | undefined, cohort: string | null) =>
  cohort === null || (cohort === "NONE" ? !studentCohort : studentCohort === cohort);

function PromoTab({ cohort }: { cohort: string | null }) {
  const navigate = useNavigate();
  const { data: raw, isLoading } = useTrackingOverview();
  const data = useMemo(
    () => raw && { ...raw, students: raw.students.filter((s) => inCohort(s.cohort, cohort)) },
    [raw, cohort]
  );
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("avgPassRate");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [showInactive, setShowInactive] = useState(false);

  const students = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = (data?.students ?? []).filter(
      (s) => (showInactive || s.recentProjects > 0) && (!q || s.name.toLowerCase().includes(q) || s.login.includes(q))
    );
    return sortStudents(filtered, sortKey, sortDir);
  }, [data, search, sortKey, sortDir, showInactive]);

  if (isLoading) return <Center py="xl"><Loader /></Center>;
  const hidden = (data?.students ?? []).filter((s) => s.recentProjects === 0).length;

  function handleSort(key: SortKey) {
    if (key === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir(key === "lastName" ? "asc" : "desc"); }
  }

  const th = { active: sortKey, dir: sortDir, onSort: handleSort };

  return (
    <Stack gap="md">
      <Group gap="md" align="center">
        <TextInput
          placeholder="Rechercher…"
          leftSection={<IconSearch size={14} />}
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
          w={240}
        />
        <Text size="sm" c="dimmed">{students.length} étudiant(s)</Text>
        {hidden > 0 && (
          <Switch
            size="xs"
            label={`Afficher les ${hidden} sans projet récent`}
            checked={showInactive}
            onChange={(e) => setShowInactive(e.currentTarget.checked)}
          />
        )}
      </Group>
      {students.length === 0 ? (
        <Text c="dimmed" size="sm">Aucun étudiant. Lance une synchronisation.</Text>
      ) : (
        <Table withTableBorder withColumnBorders striped highlightOnHover style={{ cursor: "pointer" }}>
          <Table.Thead>
            <Table.Tr>
              <SortTh sortKey="lastName" {...th}>Nom</SortTh>
              <Table.Th>Prénom</Table.Th>
              <Table.Th>Login</Table.Th>
              <SortTh sortKey="avgPassRate" {...th}>Réussite moy.</SortTh>
              <SortTh sortKey="ongoingPassRate" {...th}>En cours</SortTh>
              <SortTh sortKey="projectsCount" {...th}>Projets</SortTh>
              <SortTh sortKey="lastPushAt" {...th}>Dernier push</SortTh>
              <SortTh sortKey="bannedProjects" {...th}>Fct. interdites</SortTh>
              <SortTh sortKey="alerts" {...th}>Alertes</SortTh>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {students.map((s) => {
              const stale = s.lastPushAt === null || Date.now() - new Date(s.lastPushAt).getTime() > STALE_PUSH_DAYS * 86_400_000;
              return (
                <Table.Tr key={s.login} onClick={() => navigate(`/mytrombi/${encodeURIComponent(s.login)}`)}>
                  <Table.Td>
                    <Group gap="sm" wrap="nowrap">
                      <Avatar src={avatarUrl(s.login)} name={s.name} color="initials" size="sm" radius="xl" />
                      <Text size="sm" fw={500}>{s.lastName || "—"}</Text>
                    </Group>
                  </Table.Td>
                  <Table.Td><Text size="sm">{s.firstName}</Text></Table.Td>
                  <Table.Td><Text size="sm" ff="monospace" c="dimmed">{s.login}</Text></Table.Td>
                  <Table.Td><Rate rate={s.avgPassRate} /></Table.Td>
                  <Table.Td><Rate rate={s.ongoingPassRate} /></Table.Td>
                  <Table.Td><Text size="sm">{s.projectsCount}</Text></Table.Td>
                  <Table.Td>
                    <Text size="sm" c={stale ? "orange" : undefined}>{relativeDays(s.lastPushAt)}</Text>
                  </Table.Td>
                  <Table.Td>
                    {s.bannedProjects > 0
                      ? <Badge variant="light" color="grape" size="sm">{s.bannedProjects}</Badge>
                      : <Text size="sm" c="dimmed">—</Text>}
                  </Table.Td>
                  <Table.Td>
                    {s.alerts.critical + s.alerts.warning === 0 ? (
                      <Text size="sm" c="dimmed">—</Text>
                    ) : (
                      <Group gap={4} wrap="nowrap">
                        {s.alerts.critical > 0 && <Badge size="sm" color="red">{s.alerts.critical}</Badge>}
                        {s.alerts.warning > 0 && <Badge size="sm" color="orange" variant="light">{s.alerts.warning}</Badge>}
                      </Group>
                    )}
                  </Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      )}
    </Stack>
  );
}

function AlertsTab({ cohort }: { cohort: string | null }) {
  const navigate = useNavigate();
  const { data: raw, isLoading } = useTrackingOverview();
  const data = useMemo(() => {
    if (!raw || cohort === null) return raw;
    return { ...raw, alerts: raw.alerts.filter((a) => inCohort(a.cohort, cohort)) };
  }, [raw, cohort]);
  const [kind, setKind] = useState<string>("all");

  if (isLoading) return <Center py="xl"><Loader /></Center>;
  const alerts = (data?.alerts ?? []).filter((a) => kind === "all" || a.kind === kind);
  const kinds = [...new Set((data?.alerts ?? []).map((a) => a.kind))];

  return (
    <Stack gap="md">
      <SegmentedControl
        size="xs"
        value={kind}
        onChange={setKind}
        data={[{ value: "all", label: "Toutes" }, ...kinds.map((k) => ({ value: k, label: ALERT_LABELS[k] }))]}
        style={{ alignSelf: "flex-start" }}
      />
      {alerts.length === 0 ? (
        <Text c="dimmed" size="sm">Rien à signaler.</Text>
      ) : (
        <Table striped highlightOnHover withTableBorder style={{ cursor: "pointer" }}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={110}>Gravité</Table.Th>
              <Table.Th>Étudiant</Table.Th>
              <Table.Th>Projet</Table.Th>
              <Table.Th>Problème</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {alerts.map((a, i) => (
              <Table.Tr key={`${a.login}-${a.activityId}-${a.kind}-${i}`} onClick={() => navigate(`/mytrombi/${encodeURIComponent(a.login)}`)}>
                <Table.Td>
                  <Badge size="sm" color={a.severity === "critical" ? "red" : "orange"} variant={a.severity === "critical" ? "filled" : "light"}>
                    {a.severity === "critical" ? "Critique" : "À suivre"}
                  </Badge>
                </Table.Td>
                <Table.Td><Text size="sm" fw={500}>{a.name}</Text></Table.Td>
                <Table.Td><Text size="sm">{a.activityName}</Text></Table.Td>
                <Table.Td><Text size="sm">{a.message}</Text></Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Stack>
  );
}

const STATUS_LABEL = { ongoing: "En cours", finished: "Terminé", upcoming: "À venir" } as const;
const STATUS_COLOR = { ongoing: "blue", finished: "gray", upcoming: "teal" } as const;

function ProjectsTab({ cohort }: { cohort: string | null }) {
  const { data, isLoading } = useTrackingActivities();
  const [showUpcoming, setShowUpcoming] = useState(false);
  if (isLoading) return <Center py="xl"><Loader /></Center>;

  const rows = (data ?? [])
    .filter((a) => (cohort === null || cohort === "NONE" || a.cohorts.includes(cohort)) && (showUpcoming || a.status !== "upcoming"))
    .sort((a, b) => (b.start ?? "").localeCompare(a.start ?? ""));

  return (
    <Stack gap="md">
      <Switch size="xs" label="Afficher les projets à venir" checked={showUpcoming} onChange={(e) => setShowUpcoming(e.currentTarget.checked)} />
      <Table striped withTableBorder>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Projet</Table.Th>
            <Table.Th>Module</Table.Th>
            <Table.Th>Période</Table.Th>
            <Table.Th>Statut</Table.Th>
            <Table.Th>Étudiants</Table.Th>
            <Table.Th>Repos vides</Table.Th>
            <Table.Th>Réussite moy.</Table.Th>
            <Table.Th>Flags fréquents</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((a) => {
            const topFlags = Object.entries(a.flagCounts).sort((x, y) => y[1] - x[1]).slice(0, 3);
            return (
              <Table.Tr key={a.id}>
                <Table.Td><Text size="sm" fw={500}>{a.name}</Text></Table.Td>
                <Table.Td><Text size="xs" ff="monospace" c="dimmed">{a.unitCode}</Text></Table.Td>
                <Table.Td><Text size="xs">{shortDate(a.start)} → {shortDate(a.deadline)}</Text></Table.Td>
                <Table.Td><Badge size="sm" variant="light" color={STATUS_COLOR[a.status]}>{STATUS_LABEL[a.status]}</Badge></Table.Td>
                <Table.Td><Text size="sm">{a.studentsCount}</Text></Table.Td>
                <Table.Td><Text size="sm" c={a.emptyRepos > 0 && a.status === "ongoing" ? "orange" : undefined}>{a.emptyRepos}</Text></Table.Td>
                <Table.Td><PassRate rate={a.avgPassRate} w={70} /></Table.Td>
                <Table.Td>
                  <Group gap={4}>
                    {topFlags.map(([f, n]) => (
                      <Badge key={f} size="xs" variant="light" color="orange">{FLAG_LABELS[f] ?? f} ×{n}</Badge>
                    ))}
                  </Group>
                </Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </Stack>
  );
}

const COHORT_KEY = "mytrombi.cohort";

function readCohort(): string | null {
  try { return localStorage.getItem(COHORT_KEY); } catch { return null; }
}

export function MyTrombiPage() {
  const { data } = useTrackingOverview();
  const [stored, setStored] = useState<string | null>(readCohort);
  const cohorts = data?.cohorts ?? [];
  // Promo choisie (mémorisée), sinon la première qui a des étudiants
  const cohort = cohorts.find((c) => c.key === stored)?.key
    ?? cohorts.find((c) => c.studentsCount > 0)?.key ?? cohorts[0]?.key ?? null;
  const chooseCohort = (key: string) => {
    setStored(key);
    try { localStorage.setItem(COHORT_KEY, key); } catch { /* stockage indisponible */ }
  };
  const critical = (data?.alerts ?? []).filter((a) => a.severity === "critical" && inCohort(a.cohort, cohort)).length;

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="flex-end">
        <Stack gap={2}>
          <Title order={2} ff="Anton, sans-serif">myTrombi</Title>
          <Text size="sm" c="dimmed">Suivi des promos : moulinette, pushes et alertes (sources : Hermes, my.epitech)</Text>
        </Stack>
        <SyncBar />
      </Group>

      {cohorts.length > 1 && cohort && (
        <SegmentedControl
          value={cohort}
          onChange={chooseCohort}
          data={cohorts.map((c) => ({ value: c.key, label: `${c.label} (${c.studentsCount})` }))}
          style={{ alignSelf: "flex-start" }}
        />
      )}

      <Tabs defaultValue="promo" keepMounted={false}>
        <Tabs.List mb="md">
          <Tabs.Tab value="promo" leftSection={<IconUsers size={14} />}>Promo</Tabs.Tab>
          <Tabs.Tab
            value="alerts"
            leftSection={<IconAlertTriangle size={14} />}
            rightSection={critical > 0 ? <Badge size="xs" color="red" circle>{critical}</Badge> : null}
          >
            À surveiller
          </Tabs.Tab>
          <Tabs.Tab value="projects" leftSection={<IconListDetails size={14} />}>Projets</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="promo"><PromoTab cohort={cohort} /></Tabs.Panel>
        <Tabs.Panel value="alerts"><AlertsTab cohort={cohort} /></Tabs.Panel>
        <Tabs.Panel value="projects"><ProjectsTab cohort={cohort} /></Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
