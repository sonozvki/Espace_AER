import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Alert, Badge, Button, Center, Divider, Grid, Group, Loader, Paper, Progress, Stack, Table, Text, Title,
} from "@mantine/core";
import {
  IconBrandGithub, IconBrush, IconCalendarX, IconClock, IconExternalLink, IconPackage, IconTargetArrow, IconTerminal2,
} from "@tabler/icons-react";
import { useTrackingStudent } from "@/features/tracking/hooks";
import { StudentBanner } from "@/features/tracking/components/StudentBanner";
import { DashCard, MONO, type Segment } from "@/features/tracking/components/DashCard";
import { HistoryChart } from "@/features/tracking/components/HistoryChart";
import { BuildHistory } from "@/features/tracking/components/Jenkins";
import { FlagBadges } from "@/features/tracking/components/FlagBadges";
import { BannedFunctionsPanel, bannedNow } from "@/features/tracking/components/BannedFunctions";
import { STATUS_COLOR, STATUS_LABEL } from "@/features/tracking/components/StudentProjectsTable";
import { ATTENDANCE_LABEL, moulisLink } from "@/features/tracking/student-stats";
import { TREND_COLORS } from "@/features/tracking/jenkins";
import { dateTime, relativeDays, shortDate } from "@/features/tracking/format";
import type { StudentProject, TestRunSummary } from "@/features/tracking/types";

const repeat = (n: number, seg: Segment) => Array<Segment>(Math.max(n, 0)).fill(seg);

function testSegments(run: TestRunSummary | null): Segment[] {
  if (!run) return [];
  return [
    ...repeat(run.testsPassed, { color: TREND_COLORS.passed }),
    ...repeat(run.testsTotal - run.testsPassed - run.testsCrashed, { color: TREND_COLORS.failed }),
    ...repeat(run.testsCrashed, { color: TREND_COLORS.crashed }),
  ];
}

function RunCard({ title, run, color }: { title: string; run: TestRunSummary | null; color: string }) {
  return (
    <DashCard
      icon={title === "Rendu" ? IconPackage : IconTerminal2}
      title={title}
      color={color}
      subtitle={run ? `${run.passRate ?? "—"}% · note ${run.mark?.toFixed(1) ?? "—"}` : "aucun passage"}
      value={run ? run.testsPassed : "—"}
      suffix={run ? `/ ${run.testsTotal} tests` : undefined}
      segments={testSegments(run)}
      footer={run ? (
        <>
          {dateTime(run.date)}
          {run.failureFlags.length > 0 && <Text span inherit c="red"> · {run.failureFlags.join(", ")}</Text>}
        </>
      ) : undefined}
    />
  );
}

function ProjectView({ p, login }: { p: StudentProject; login: string }) {
  const achievements = p.my?.achievements ?? [];
  const graded = achievements.filter((a) => a.percentage !== null);
  const ok = graded.filter((a) => a.percentage! >= 100).length;
  const style = (p.latestDelivery ?? p.latestGit)?.style ?? null;
  const navigate = useNavigate();
  const attendance = p.my?.attendance ?? [];
  const missed = attendance.filter((x) => x.status === "absent");

  return (
    <Stack gap="lg">
      <Paper p="lg" radius={0} withBorder style={{ background: "var(--epi-panel)", borderColor: "var(--epi-border)" }}>
        <Group justify="space-between" align="flex-start">
          <Stack gap={6}>
            <Group gap="sm">
              <Title order={2} ff="Anton, sans-serif" tt="uppercase">
                {p.activity.name}
              </Title>
              <Badge variant="light" color={STATUS_COLOR[p.activity.status]}>{STATUS_LABEL[p.activity.status]}</Badge>
            </Group>
            <Text size="xs" c="dimmed" style={{ fontFamily: MONO }}>
              {p.activity.unitCode} · {shortDate(p.activity.start)} → {shortDate(p.activity.deadline)}
              {p.groupName ? ` · groupe ${p.groupName}` : ""}
            </Text>
          </Stack>
          <Group gap="xs">
            {p.my?.repoUrl && (
              <Button
                component="a"
                href={p.my.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                leftSection={<IconBrandGithub size={14} />}
                variant="default"
              >
                Repo
              </Button>
            )}
            <Button component={Link} to={moulisLink(p)} leftSection={<IconExternalLink size={14} />} variant="light">
              Voir sur Moulis
            </Button>
          </Group>
        </Group>
      </Paper>

      {bannedNow(p) && <BannedFunctionsPanel project={p} login={login} />}

      <Grid gutter="md">
        <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
          <RunCard title="Dernier git" run={p.latestGit} color="green" />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
          <RunCard title="Rendu" run={p.latestDelivery} color="teal" />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
          <DashCard
            icon={IconTargetArrow}
            title="Achievements"
            color="grape"
            subtitle="critères notés sur my.epitech"
            value={p.my ? ok : "—"}
            suffix={p.my ? `/ ${graded.length} validés` : undefined}
            segments={graded.map((a) => ({
              color: a.percentage! >= 100 ? "green" : a.percentage! > 0 ? "yellow" : "red",
              label: `${a.title} · ${Math.round(a.percentage!)}%`,
            }))}
            footer={p.my ? (graded.length === 0 ? "pas encore noté" : `${achievements.length} critères au barème`) : "jeton my.epitech requis"}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
          <DashCard
            icon={IconClock}
            title="Dernier push"
            color="epitech"
            subtitle="sur main / master"
            value={relativeDays(p.lastPushAt)}
            footer={p.lastPushAt ? dateTime(p.lastPushAt) : "aucun push"}
            footerColor={!p.lastPushAt && p.activity.status === "ongoing" ? "red" : undefined}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
          <DashCard
            icon={IconBrush}
            title="Coding style"
            color="pink"
            subtitle="dernier passage"
            value={style ? style.fatal + style.major : "—"}
            suffix={style ? "fautes fatales + majeures" : undefined}
            footer={style ? `F ${style.fatal} · M ${style.major} · m ${style.minor} · i ${style.info} — voir sur Moulis` : "non évalué"}
            onClick={() => navigate(moulisLink(p))}
          />
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
          <DashCard
            icon={IconCalendarX}
            title="Absences"
            color="red"
            subtitle="activités du projet"
            value={p.my ? missed.length : "—"}
            suffix={p.my ? `sur ${attendance.filter((x) => x.status !== "pending").length} activités passées` : undefined}
            segments={attendance.map((x) => ({
              color: x.status === "present" ? "green" : x.status === "absent" ? "red" : x.status === "missing" ? "orange" : "gray",
              label: `${x.name} · ${ATTENDANCE_LABEL[x.status]}`,
            }))}
            footer={!p.my
              ? "jeton my.epitech requis"
              : missed.length > 0 ? `Absent : ${missed.map((x) => x.name.split(" - ")[0]).join(" · ")}` : "présent à toutes les activités"}
            footerColor={missed.length > 0 ? "red" : undefined}
          />
        </Grid.Col>
      </Grid>

      {p.history.length > 0 ? (
        <Paper p="lg" radius={0} withBorder style={{ background: "var(--epi-panel)", borderColor: "var(--epi-border)" }}>
          <Stack gap="md">
            <HistoryChart history={p.history} />
            <Divider label={`Builds (${p.history.length})`} labelPosition="left" />
            <BuildHistory history={p.history} href={moulisLink(p)} />
          </Stack>
        </Paper>
      ) : (
        <Text c="dimmed">Aucun passage de moulinette pour ce projet.</Text>
      )}

      {achievements.length > 0 && (
        <Paper p="lg" radius={0} withBorder style={{ background: "var(--epi-panel)", borderColor: "var(--epi-border)" }}>
          <Divider label="Achievements" labelPosition="left" mb="md" />
          <Table striped withColumnBorders>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Critère</Table.Th>
                <Table.Th w={220}>Progression</Table.Th>
                <Table.Th w={100}>Note</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {achievements.map((a) => (
                <Table.Tr key={a.id}>
                  <Table.Td>
                    <Group gap={6}>
                      <Text size="sm">{a.title}</Text>
                      {a.isBinary && <Badge size="xs" variant="outline" color="gray">binaire</Badge>}
                    </Group>
                  </Table.Td>
                  <Table.Td>
                    {a.percentage === null ? (
                      <Text size="xs" c="dimmed">non noté</Text>
                    ) : (
                      <Group gap="sm" wrap="nowrap">
                        <Progress
                          value={a.percentage}
                          w={120}
                          color={a.percentage >= 100 ? "green" : a.percentage > 0 ? "yellow" : "red"}
                        />
                        <Text size="xs" fw={600}>{Math.round(a.percentage)}%</Text>
                      </Group>
                    )}
                  </Table.Td>
                  <Table.Td ff="monospace">
                    <Text size="sm">{a.mark ?? "—"}/{a.maxMark}</Text>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Paper>
      )}

      {p.latestDelivery && p.latestDelivery.failureFlags.length > 0 && (
        <Alert color="red" variant="light" title="Dernier rendu">
          <FlagBadges flags={p.latestDelivery.failureFlags} />
        </Alert>
      )}
    </Stack>
  );
}

export function MyTrombiProjectPage() {
  const { login = "", activityId = "" } = useParams<{ login: string; activityId: string }>();
  const navigate = useNavigate();
  const decodedLogin = decodeURIComponent(login);
  const { data, isLoading, isError } = useTrackingStudent(decodedLogin);
  const back = () => navigate(`/mytrombi/${encodeURIComponent(decodedLogin)}/projets`);
  const project = data?.projects.find((p) => String(p.activity.id) === activityId);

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
      <StudentBanner
        login={data.login}
        name={`${data.firstName} ${data.lastName}`.trim()}
        kicker={`mytrombi_ / projets / ${project?.activity.slug ?? "?"}`}
        onBack={back}
      />
      {project ? <ProjectView p={project} login={data.login} /> : <Alert color="red">Projet introuvable pour cet étudiant.</Alert>}
    </Stack>
  );
}
