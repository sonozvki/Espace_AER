import { ActionIcon, Button, Group, Paper, Select, Stack, Text, Textarea, Tooltip } from "@mantine/core";
import { useForm } from "@mantine/form";
import { IconTrash } from "@tabler/icons-react";
import { z } from "zod";
import { useAddAerNote, useAerNotes, useDeleteAerNote } from "../hooks";
import { dateTime } from "../format";
import type { StudentDetail } from "../types";

const NOTE_MAX = 2000;

const noteSchema = z.object({
  content: z.string().trim().min(1, "Écris quelque chose").max(NOTE_MAX, `${NOTE_MAX} caractères maximum`),
  activityId: z.string().nullable(),
});

/** Signalements AER : notes libres des AER sur l'étudiant (ajout + historique) */
export function AerNotesPanel({ data }: { data: StudentDetail }) {
  const { data: notes, isLoading } = useAerNotes(data.login);
  const add = useAddAerNote(data.login);
  const del = useDeleteAerNote(data.login);

  const form = useForm({
    initialValues: { content: "", activityId: null as string | null },
    validate: (values) => {
      const r = noteSchema.safeParse(values);
      if (r.success) return {};
      return Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]));
    },
  });

  const projectOptions = [...data.projects]
    .filter((p) => p.activity.status !== "upcoming")
    .sort((a, b) => (b.lastPushAt ?? "").localeCompare(a.lastPushAt ?? ""))
    .map((p) => ({ value: String(p.activity.id), label: `${p.activity.name} (${p.activity.unitCode})` }));

  const submit = form.onSubmit((v) =>
    add.mutate(
      { content: v.content.trim(), activityId: v.activityId ? Number(v.activityId) : null },
      { onSuccess: () => form.reset() }
    )
  );

  return (
    <Stack gap="md">
      <Paper withBorder radius={0} p="md" style={{ background: "var(--epi-panel)", borderColor: "var(--epi-border)" }}>
        <form onSubmit={submit}>
          <Stack gap="sm">
            <Textarea
              placeholder="Ce que tu as remarqué : comportement, difficulté, échange avec l'étudiant…"
              autosize
              minRows={3}
              maxLength={NOTE_MAX}
              {...form.getInputProps("content")}
            />
            <Group justify="space-between" align="flex-end">
              <Select
                placeholder="Projet concerné (optionnel)"
                data={projectOptions}
                clearable
                searchable
                w={320}
                {...form.getInputProps("activityId")}
              />
              <Button type="submit" loading={add.isPending}>Ajouter le signalement</Button>
            </Group>
          </Stack>
        </form>
      </Paper>

      {isLoading ? null : !notes || notes.length === 0 ? (
        <Text c="dimmed">Aucun signalement AER pour l'instant.</Text>
      ) : (
        notes.map((n) => (
          <Paper key={n.id} withBorder radius={0} p="md" style={{ borderColor: "var(--epi-border)" }}>
            <Group justify="space-between" align="flex-start" wrap="nowrap">
              <Stack gap={4} style={{ minWidth: 0 }}>
                <Text size="xs" c="dimmed">
                  <b>{n.author.name}</b> · {dateTime(n.createdAt)}
                  {n.activityName && <> · {n.activityName}</>}
                </Text>
                <Text size="sm" style={{ whiteSpace: "pre-wrap" }}>{n.content}</Text>
              </Stack>
              {n.mine && (
                <Tooltip label="Supprimer" withArrow>
                  <ActionIcon variant="subtle" color="red" loading={del.isPending && del.variables === n.id} onClick={() => del.mutate(n.id)}>
                    <IconTrash size={16} />
                  </ActionIcon>
                </Tooltip>
              )}
            </Group>
          </Paper>
        ))
      )}
    </Stack>
  );
}
