import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Alert, Badge, Center, Group, Loader, Paper, SimpleGrid, Stack, Table, Text, Title } from "@mantine/core";
import { IconCheck, IconMinus, IconX } from "@tabler/icons-react";
import { useTrackingStudent } from "@/features/tracking/hooks";
import { BannedFunctionsPanel, bannedNow } from "@/features/tracking/components/BannedFunctions";
import { StudentBanner } from "@/features/tracking/components/StudentBanner";
import { ModulePicker, StudentProjectsTable, STATUS_COLOR, STATUS_LABEL } from "@/features/tracking/components/StudentProjectsTable";
import { MONO } from "@/features/tracking/components/DashCard";
import { AerNotesPanel } from "@/features/tracking/components/AerNotes";
import { ALERT_LABELS, ATTENDANCE_LABEL } from "@/features/tracking/student-stats";
import { shortDate } from "@/features/tracking/format";
import type { StudentDetail } from "@/features/tracking/types";

const SECTIONS = {
  projets: "Projets",
  alertes: "Alertes",
  "non-inscrits": "Non-inscrits",
  absences: "Absences",
  achievements: "Achievements",
  "fonctions-interdites": "Fonctions interdites",
  "signalements-aer": "Signalements AER",
} as const;
type Section = keyof typeof SECTIONS;

const NoMy = () => (
  <Alert color="orange" variant="light">
    Données my.epitech indisponibles : enregistre ton jeton dans Mon compte → Jeton my, puis lance une synchronisation.
  </Alert>
);

function AlertsSection({ data }: { data: StudentDetail }) {
  const navigate = useNavigate();
  const issues = [...data.projects, ...data.unregistered]
    .flatMap((p) => (p.my?.issues ?? []).map((i) => ({ ...i, project: p.activity.name })));
  return (
    <Stack gap="lg">
      {data.alerts.length === 0 ? (
        <Text c="dimmed">Rien à signaler.</Text>
      ) : (
        <Table withTableBorder withColumnBorders striped highlightOnHover style={{ cursor: "pointer" }}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th w={110}>Gravité</Table.Th>
              <Table.Th>Type</Table.Th>
              <Table.Th>Projet</Table.Th>
              <Table.Th>Détail</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {data.alerts.map((a, i) => (
              <Table.Tr
                key={i}
                onClick={() => {
                  const enrolled = data.projects.some((p) => p.activity.id === a.activityId);
                  navigate(`/mytrombi/${encodeURIComponent(data.login)}/${enrolled ? `projets/${a.activityId}` : "non-inscrits"}`);
                }}
              >
                <Table.Td>
                  <Badge size="sm" color={a.severity === "critical" ? "red" : "orange"} variant={a.severity === "critical" ? "filled" : "light"}>
                    {a.severity === "critical" ? "Critique" : "À suivre"}
                  </Badge>
                </Table.Td>
                <Table.Td><Text size="sm">{ALERT_LABELS[a.kind]}</Text></Table.Td>
                <Table.Td><Text size="sm" fw={500}>{a.activityName}</Text></Table.Td>
                <Table.Td><Text size="sm">{a.message}</Text></Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
      {issues.length > 0 && (
        <Stack gap="xs">
          <Title order={4}>Signalements de l'équipe péda (my.epitech)</Title>
          {issues.map((i, k) => (
            <Text key={k} size="sm">
              <Badge size="xs" color={i.severity === "critical" ? "red" : "orange"} mr="xs">{i.severity}</Badge>
              <b>{i.project}</b> — {i.label}
            </Text>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

function UnregisteredSection({ data }: { data: StudentDetail }) {
  if (!data.mySyncedAt) return <NoMy />;
  if (data.unregistered.length === 0) return <Text c="dimmed">Inscrit à tous les projets auxquels il est éligible.</Text>;
  return (
    <Table withTableBorder withColumnBorders striped>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>Projet</Table.Th>
          <Table.Th>Module</Table.Th>
          <Table.Th>Période</Table.Th>
          <Table.Th>Statut</Table.Th>
          <Table.Th>Absences</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {data.unregistered.map((u) => (
          <Table.Tr key={u.activity.id}>
            <Table.Td><Text size="sm" fw={500}>{u.activity.name}</Text></Table.Td>
            <Table.Td><Text size="xs" ff="monospace" c="dimmed">{u.activity.unitCode}</Text></Table.Td>
            <Table.Td><Text size="sm">{shortDate(u.activity.start)} → {shortDate(u.activity.deadline)}</Text></Table.Td>
            <Table.Td>
              <Badge size="sm" variant="light" color={u.activity.status === "ongoing" ? "red" : STATUS_COLOR[u.activity.status]}>
                {STATUS_LABEL[u.activity.status]}
              </Badge>
            </Table.Td>
            <Table.Td><Text size="sm">{u.my.absenceCount}</Text></Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}

const ATTENDANCE_COLOR = { present: "green", absent: "red", pending: "gray", missing: "orange" } as const;

/** Feuilles d'appel my.epitech : une ligne par projet, chaque activité passée avec le statut de l'étudiant */
function AbsencesSection({ data }: { data: StudentDetail }) {
  if (!data.mySyncedAt) return <NoMy />;
  const rows = [
    ...data.projects.filter((p) => p.my).map((p) => ({ activity: p.activity, my: p.my!, registered: true, lastPushAt: p.lastPushAt })),
    ...data.unregistered.map((u) => ({ ...u, registered: false, lastPushAt: null })),
  ]
    .filter((r) => r.my.attendance.length > 0)
    .sort((a, b) => b.my.absenceCount - a.my.absenceCount || (b.activity.start ?? "").localeCompare(a.activity.start ?? ""));
  if (rows.length === 0) return <Text c="dimmed">Aucune feuille d'appel pour l'instant.</Text>;
  return (
    <Table withTableBorder withColumnBorders striped>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>Projet</Table.Th>
          <Table.Th w={100}>Absences</Table.Th>
          <Table.Th>Activités</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map((r) => (
          <Table.Tr key={r.activity.id}>
            <Table.Td>
              <Group gap={6}>
                <Text size="sm" fw={500}>{r.activity.name}</Text>
                <Text size="xs" c="dimmed" ff="monospace">{r.activity.unitCode}</Text>
                {!r.registered && <Badge size="xs" color="orange" variant="light">non inscrit</Badge>}
              </Group>
            </Table.Td>
            <Table.Td>
              <Text size="sm" fw={700} c={r.my.absenceCount > 0 ? "red" : "dimmed"}>{r.my.absenceCount}</Text>
            </Table.Td>
            <Table.Td>
              <Group gap={6}>
                {r.my.attendance.map((x) => (
                  <Badge
                    key={x.activityId}
                    size="sm"
                    color={ATTENDANCE_COLOR[x.status]}
                    variant={x.status === "absent" ? "filled" : "light"}
                    title={`${x.name}${x.startDate ? ` · ${shortDate(x.startDate)}` : ""} · ${ATTENDANCE_LABEL[x.status]}`}
                  >
                    {x.name.split(" - ")[0]} · {ATTENDANCE_LABEL[x.status]}
                  </Badge>
                ))}
              </Group>
            </Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}

function BannedSection({ data }: { data: StudentDetail }) {
  const projects = data.projects.filter(bannedNow)
    .sort((a, b) => (b.lastPushAt ?? "").localeCompare(a.lastPushAt ?? ""));
  if (projects.length === 0) return <Text c="dimmed">Aucune fonction interdite signalée à la dernière TA de ses projets.</Text>;
  return (
    <Stack gap="md">
      {projects.map((p) => <BannedFunctionsPanel key={p.activity.id} project={p} login={data.login} showProjectLink />)}
    </Stack>
  );
}

/** Tous les achievements de tous les projets d'un coup d'œil, du projet le plus récemment poussé au plus ancien */
function AchievementsSection({ data }: { data: StudentDetail }) {
  const [moduleFilter, setModuleFilter] = useState<string | null>(null);
  if (!data.mySyncedAt) return <NoMy />;
  const projects = data.projects
    .filter((p) => (p.my?.achievements ?? []).length > 0 && p.activity.status !== "upcoming")
    .sort((a, b) => (b.lastPushAt ?? "").localeCompare(a.lastPushAt ?? "") || (b.activity.start ?? "").localeCompare(a.activity.start ?? ""));
  if (projects.length === 0) return <Text c="dimmed">Aucun achievement au barème pour ses projets.</Text>;
  // Modules dans l'ordre des projets, donc du push le plus récent au plus ancien
  const modules = [...new Set(projects.map((p) => p.activity.unitCode))];
  const active = moduleFilter && modules.includes(moduleFilter) ? moduleFilter : null;

  return (
    <Stack gap="md">
    <ModulePicker modules={modules} value={active} onChange={setModuleFilter} />
    <SimpleGrid cols={{ base: 1, md: 2, xl: 3 }} spacing="md">
      {projects.filter((p) => !active || p.activity.unitCode === active).map((p) => {
        const all = p.my!.achievements;
        const graded = all.filter((a) => a.percentage !== null);
        const ok = graded.filter((a) => a.percentage! >= 100).length;
        const complete = graded.length > 0 && ok === graded.length;
        return (
          <Paper key={p.activity.id} withBorder radius={0} p="md" style={{ background: "var(--epi-panel)", borderColor: "var(--epi-border)" }}>
            <Group justify="space-between" wrap="nowrap" mb="xs">
              <Stack gap={0} style={{ minWidth: 0 }}>
                <Text fw={700} truncate>{p.activity.name}</Text>
                <Text size="xs" c="dimmed" ff="monospace">{p.activity.unitCode}</Text>
              </Stack>
              <Text fw={700} size="lg" c={graded.length === 0 ? "dimmed" : complete ? "green" : ok === 0 ? "red" : undefined} style={{ fontFamily: MONO, whiteSpace: "nowrap" }}>
                {graded.length === 0 ? "non noté" : `${ok}/${graded.length}`}
              </Text>
            </Group>
            <Stack gap={4}>
              {all.map((a) => {
                const pct = a.percentage;
                const color = pct === null ? "dimmed" : pct >= 100 ? "green" : pct > 0 ? "yellow.8" : "red";
                const Icon = pct === null ? IconMinus : pct >= 100 ? IconCheck : IconX;
                return (
                  <Group key={a.id} gap={8} wrap="nowrap">
                    <Icon size={16} color={`var(--mantine-color-${pct === null ? "gray-5" : pct >= 100 ? "green-6" : pct > 0 ? "yellow-7" : "red-6"})`} style={{ flexShrink: 0 }} />
                    <Text size="sm" style={{ flex: 1 }} c={pct !== null && pct >= 100 ? undefined : color}>{a.title}</Text>
                    {pct !== null && pct > 0 && pct < 100 && <Text size="xs" c={color}>{Math.round(pct)}%</Text>}
                  </Group>
                );
              })}
            </Stack>
          </Paper>
        );
      })}
    </SimpleGrid>
    </Stack>
  );
}

export function MyTrombiSectionPage() {
  const { login = "", section = "" } = useParams<{ login: string; section: string }>();
  const navigate = useNavigate();
  const decodedLogin = decodeURIComponent(login);
  const { data, isLoading, isError } = useTrackingStudent(decodedLogin);
  const back = () => navigate(`/mytrombi/${encodeURIComponent(decodedLogin)}`);
  const title = SECTIONS[section as Section];

  if (!title) return <Alert color="red">Section inconnue.</Alert>;
  if (isLoading || isError || !data) {
    return (
      <Stack gap="xl">
        <StudentBanner login={decodedLogin} name={decodedLogin.split("@")[0] ?? ""} onBack={back} />
        {isLoading ? <Center py="xl"><Loader /></Center> : <Alert color="red">Étudiant introuvable dans le suivi.</Alert>}
      </Stack>
    );
  }

  return (
    <Stack gap="xl">
      <StudentBanner login={data.login} name={`${data.firstName} ${data.lastName}`.trim()} kicker={`mytrombi_ / ${title.toLowerCase()}`} onBack={back} />
      <Stack gap="md">
        <Title order={2} ff="Anton, sans-serif" tt="uppercase">
          {title}
        </Title>
        {section === "projets" && <StudentProjectsTable data={data} login={data.login} />}
        {section === "alertes" && <AlertsSection data={data} />}
        {section === "non-inscrits" && <UnregisteredSection data={data} />}
        {section === "absences" && <AbsencesSection data={data} />}
        {section === "achievements" && <AchievementsSection data={data} />}
        {section === "fonctions-interdites" && <BannedSection data={data} />}
        {section === "signalements-aer" && <AerNotesPanel data={data} />}
      </Stack>
    </Stack>
  );
}
