import { useNavigate, useParams } from "react-router-dom";
import { Alert, Center, Grid, Group, Loader, Stack, Text, Title } from "@mantine/core";
import {
  IconAlertTriangle, IconBan, IconBrush, IconCalendarX, IconClock, IconFolders, IconNotes,
  IconTargetArrow, IconTerminal2, IconUserX,
} from "@tabler/icons-react";
import { useAerNotes, useTrackingStudent } from "@/features/tracking/hooks";
import { DashCard, MONO, type Segment } from "@/features/tracking/components/DashCard";
import { StudentBanner } from "@/features/tracking/components/StudentBanner";
import { alertsSummary, computeStudentStats, moulisLink, refRun } from "@/features/tracking/student-stats";
import { dateTime, rateColor, relativeDays, shortDate } from "@/features/tracking/format";
import { TREND_COLORS } from "@/features/tracking/jenkins";
import type { StudentDetail } from "@/features/tracking/types";

const NO_MY = "jeton my.epitech requis (Mon compte)";

const repeat = (n: number, seg: Segment) => Array<Segment>(Math.max(n, 0)).fill(seg);

function Dashboard({ data }: { data: StudentDetail }) {
  const navigate = useNavigate();
  const base = `/mytrombi/${encodeURIComponent(data.login)}`;
  const go = (path: string) => () => navigate(`${base}${path}`);
  const s = computeStudentStats(data);

  const projectSegments: Segment[] = s.main.map((p) => {
    const r = refRun(p);
    return {
      color: r?.passRate != null ? rateColor(r.passRate) : p.activity.status === "ongoing" ? "blue" : "gray",
      label: `${p.activity.name} · ${r?.passRate != null ? `${r.passRate}%` : "aucun passage"}`,
    };
  });

  const last = s.lastRun;
  const lastSegments: Segment[] = last
    ? [
        ...repeat(last.run.testsPassed, { color: TREND_COLORS.passed }),
        ...repeat(last.run.testsTotal - last.run.testsPassed - last.run.testsCrashed, { color: TREND_COLORS.failed }),
        ...repeat(last.run.testsCrashed, { color: TREND_COLORS.crashed }),
      ]
    : [];

  const achSegments: Segment[] = s.achievements.map((a) => ({
    color: a.percentage! >= 100 ? "green" : a.percentage! > 0 ? "yellow" : "red",
    label: `${a.title} · ${Math.round(a.percentage!)}%`,
  }));

  const { data: notes } = useAerNotes(data.login);
  const lastNote = notes?.[0] ?? null;

  return (
    <Grid gutter="md">
      <Grid.Col span={{ base: 12, md: 8 }}>
        <DashCard
          icon={IconFolders}
          title="Projets"
          color="epitech"
          highlight={s.critical.length > 0}
          subtitle={`${s.main.length} projets hors piscine · ${s.ongoing.length} en cours · moyenne ${s.avgRate ?? "—"}%`}
          value={s.passedProjects}
          suffix={`/ ${s.withRun.length} à 50 % de tests ou plus`}
          alert={s.critical.length > 0 ? "ALERTE" : undefined}
          segments={projectSegments}
          footer={data.alerts.length > 0 ? alertsSummary(data.alerts) : "aucune alerte sur les projets"}
          footerColor={s.critical.length > 0 ? "red" : undefined}
          onClick={go("/projets")}
        />
      </Grid.Col>
      <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
        <DashCard
          icon={IconAlertTriangle}
          title="Alertes"
          color={s.critical.length > 0 ? "red" : data.alerts.length > 0 ? "orange" : "green"}
          subtitle="moulinette, pushes, inscriptions"
          value={data.alerts.length}
          suffix={s.critical.length > 0 ? `dont ${s.critical.length} critique(s)` : "alerte(s)"}
          footer={data.alerts[0] ? `${data.alerts[0].activityName} · ${data.alerts[0].message}` : "rien à signaler"}
          onClick={go("/alertes")}
        />
      </Grid.Col>

      <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
        <DashCard
          icon={IconTerminal2}
          title="Dernier résultat"
          color="green"
          subtitle={last ? `${last.project.activity.name} · ${last.run.passRate ?? "—"}%` : "aucun passage"}
          value={last ? last.run.testsPassed : "—"}
          suffix={last ? `/ ${last.run.testsTotal} tests` : undefined}
          segments={lastSegments}
          footer={last ? `${dateTime(last.run.date)} · ${last.run.type === "git" ? "git" : "rendu"}` : undefined}
          onClick={last ? go(`/projets/${last.project.activity.id}`) : undefined}
        />
      </Grid.Col>
      <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
        <DashCard
          icon={IconUserX}
          title="Non-inscrits"
          color={data.unregistered.length > 0 ? "orange" : "teal"}
          subtitle="projets éligibles sans inscription"
          value={s.hasMy ? data.unregistered.length : "—"}
          suffix={s.hasMy ? "projet(s)" : undefined}
          footer={!s.hasMy ? NO_MY : data.unregistered.length > 0
            ? data.unregistered.map((u) => u.activity.name).join(" · ")
            : "inscrit à tous ses projets"}
          footerColor={data.unregistered.some((u) => u.activity.status === "ongoing") ? "red" : undefined}
          onClick={go("/non-inscrits")}
        />
      </Grid.Col>
      <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
        <DashCard
          icon={IconCalendarX}
          title="Absences"
          color="red"
          subtitle="kick-off, bootstrap, défenses…"
          value={s.hasMy ? s.absences : "—"}
          suffix={s.hasMy ? `sur ${s.myActivities} activités` : undefined}
          footer={s.hasMy ? (s.absences > 0 ? "feuilles d'appel my.epitech — voir le détail" : "présent à toutes les activités") : NO_MY}
          footerColor={s.absences > 0 ? "red" : undefined}
          onClick={go("/absences")}
        />
      </Grid.Col>

      <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
        <DashCard
          icon={IconTargetArrow}
          title="Achievements"
          color="grape"
          subtitle="critères notés sur my.epitech"
          value={s.hasMy ? s.achValidated : "—"}
          suffix={s.hasMy ? `/ ${s.achievements.length} validés` : undefined}
          segments={achSegments}
          footer={!s.hasMy ? NO_MY : s.achievements.length > 0
            ? `${Math.round((s.achValidated / s.achievements.length) * 100)} % des critères validés`
            : "aucun critère noté"}
          onClick={go("/achievements")}
        />
      </Grid.Col>
      <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
        <DashCard
          icon={IconClock}
          title="Dernier push"
          color="epitech"
          subtitle={s.lastPush ? s.lastPush.project.activity.name : "sur main / master"}
          value={relativeDays(s.lastPush?.at ?? null)}
          footer={s.lastPush ? dateTime(s.lastPush.at) : "aucun push"}
          onClick={s.lastPush ? go(`/projets/${s.lastPush.project.activity.id}`) : undefined}
        />
      </Grid.Col>
      <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
        <DashCard
          icon={IconBrush}
          title="Coding style"
          color="pink"
          subtitle="dernier passage de chaque projet"
          value={s.style.fatal + s.style.major}
          suffix="fautes fatales + majeures"
          segments={[
            ...repeat(Math.min(s.style.fatal, 30), { color: "red", label: "fatale" }),
            ...repeat(Math.min(s.style.major, 30), { color: "orange", label: "majeure" }),
            ...repeat(Math.min(s.style.minor, 30), { color: "yellow", label: "mineure" }),
          ]}
          footer={s.worstStyle
            ? `F ${s.style.fatal} · M ${s.style.major} · m ${s.style.minor} — pire : ${s.worstStyle.activity.name}`
            : `F ${s.style.fatal} · M ${s.style.major} · m ${s.style.minor}`}
          onClick={s.worstStyle ? () => navigate(moulisLink(s.worstStyle!)) : undefined}
        />
      </Grid.Col>

      <Grid.Col span={{ base: 12, sm: 6 }}>
        <DashCard
          icon={IconBan}
          title="Fonctions interdites"
          color="violet"
          subtitle="signalées à la dernière TA"
          value={s.banned.length}
          suffix="projet(s)"
          footer={s.banned.length > 0 ? `${s.banned.map((p) => p.activity.name).join(" · ")} — voir le détail` : "aucune"}
          footerColor={s.banned.length > 0 ? "red" : undefined}
          alert={s.banned.length > 0 ? "ACTIVE" : undefined}
          onClick={s.banned.length > 0 ? go("/fonctions-interdites") : undefined}
        />
      </Grid.Col>
      <Grid.Col span={{ base: 12, sm: 6 }}>
        <DashCard
          icon={IconNotes}
          title="Signalements AER"
          color="indigo"
          subtitle="notes des AER sur l'étudiant"
          value={notes ? notes.length : "—"}
          suffix="signalement(s)"
          footer={lastNote
            ? `${lastNote.author.name} · ${lastNote.content.length > 70 ? `${lastNote.content.slice(0, 70)}…` : lastNote.content}`
            : "cliquer pour en ajouter un"}
          onClick={go("/signalements-aer")}
        />
      </Grid.Col>
    </Grid>
  );
}

export function MyTrombiStudentPage() {
  const { login = "" } = useParams<{ login: string }>();
  const navigate = useNavigate();
  const decodedLogin = decodeURIComponent(login);
  const { data, isLoading, isError } = useTrackingStudent(decodedLogin);
  const back = () => navigate("/mytrombi");
  const fallbackName = decodedLogin.split("@")[0] ?? "";

  if (isLoading || isError || !data) {
    return (
      <Stack gap="xl">
        <StudentBanner login={decodedLogin} name={fallbackName} onBack={back} />
        {isLoading ? <Center py="xl"><Loader /></Center> : <Alert color="red">Étudiant introuvable dans le suivi.</Alert>}
      </Stack>
    );
  }

  return (
    <Stack gap="xl">
      <StudentBanner login={data.login} name={`${data.firstName} ${data.lastName}`.trim()} onBack={back} />
      <Stack gap="md">
        <Group justify="space-between" align="baseline">
          <Title order={2} ff="Anton, sans-serif">
            OVERVIEW
          </Title>
          <Text size="xs" c="dimmed" style={{ fontFamily: MONO }}>
            my.epitech : {data.mySyncedAt ? `synchro du ${shortDate(data.mySyncedAt)}` : "non synchronisé"}
          </Text>
        </Group>
        <Dashboard data={data} />
      </Stack>
    </Stack>
  );
}
