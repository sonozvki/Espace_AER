import { notesRepository } from "./notes.repository";
import type { AerNote } from "./tracking.types";

export const NOTE_MAX_LENGTH = 2000;

type NoteRow = Awaited<ReturnType<typeof notesRepository.findByLogin>>[number];

function toNote(row: NoteRow, names: Map<number, string>, userId: number): AerNote {
  return {
    id: row.id,
    content: row.content,
    activityId: row.activityId,
    activityName: row.activityId !== null ? names.get(row.activityId) ?? null : null,
    author: row.author,
    createdAt: row.createdAt.toISOString(),
    mine: row.authorId === userId,
  };
}

export async function listNotes(login: string, userId: number): Promise<AerNote[]> {
  const rows = await notesRepository.findByLogin(login);
  const ids = [...new Set(rows.map((r) => r.activityId).filter((x): x is number => x !== null))];
  const names = new Map((await notesRepository.findActivityNames(ids)).map((a) => [a.id, a.name]));
  return rows.map((r) => toNote(r, names, userId));
}

export async function addNote(
  login: string, userId: number, input: { content: string; activityId: number | null }
): Promise<AerNote | "unknown_student"> {
  if (!(await notesRepository.studentExists(login))) return "unknown_student";
  const row = await notesRepository.create({ login, authorId: userId, content: input.content.trim(), activityId: input.activityId });
  const names = new Map(
    input.activityId !== null ? (await notesRepository.findActivityNames([input.activityId])).map((a) => [a.id, a.name]) : []
  );
  return toNote(row, names, userId);
}

/** Seul l'auteur peut supprimer son signalement */
export async function deleteNote(id: number, userId: number): Promise<"ok" | "not_found" | "forbidden"> {
  const row = await notesRepository.findById(id);
  if (!row) return "not_found";
  if (row.authorId !== userId) return "forbidden";
  await notesRepository.delete(id);
  return "ok";
}

