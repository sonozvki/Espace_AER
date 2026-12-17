import { Elysia, t } from "elysia";
import { verifySession, COOKIE } from "@/auth/session";
import { httpStatus } from "@/lib/http";
import { HermesError } from "./hermes.client";
import {
  getOverview, getStudentDetail, getActivitiesOverview, getTestRunDetail, getSyncStatus, startSync,
  getStudentAvatar, getGroupRepo,
} from "./tracking.service";
import { addNote, deleteNote, listNotes, NOTE_MAX_LENGTH } from "./notes.service";
import { MyEpitechTokenMissingError } from "@/modules/my-epitech/my-epitech.service";

export const trackingController = new Elysia({ prefix: "/tracking" })
  .derive(async ({ cookie }) => {
    const token = cookie[COOKIE]?.value as string | undefined;
    if (!token) throw httpStatus(401, { error: "Non authentifié" });
    return { session: await verifySession(token) };
  })

  .get("/status", () => getSyncStatus())

  .post("/sync", async () => {
    const status = await getSyncStatus();
    if (!status.configured) return httpStatus(503, { error: "Token Hermes non configuré" });
    if (!startSync()) return httpStatus(409, { error: "Synchronisation déjà en cours" });
    return httpStatus(202, { started: true });
  })

  .get("/overview", () => getOverview())

  .get("/activities", () => getActivitiesOverview())

  .get(
    "/students/:login",
    async ({ params }) => {
      const detail = await getStudentDetail(decodeURIComponent(params.login));
      if (!detail) return httpStatus(404, { error: "Étudiant introuvable" });
      return detail;
    },
    { params: t.Object({ login: t.String() }) }
  )

  .get(
    "/students/:login/avatar",
    async ({ params, query }) => {
      try {
        const img = await getStudentAvatar(decodeURIComponent(params.login), query.full === "1");
        if (!img) return httpStatus(404, { error: "Pas de photo" });
        return new Response(img.bytes, {
          headers: { "Content-Type": img.type, "Cache-Control": "private, max-age=86400" },
        });
      } catch (err) {
        if (err instanceof MyEpitechTokenMissingError) return httpStatus(409, { error: "no_token" });
        return httpStatus(502, { error: "upstream_error" });
      }
    },
    { params: t.Object({ login: t.String() }), query: t.Object({ full: t.Optional(t.String()) }) }
  )

  .get(
    "/students/:login/notes",
    ({ params, session }) => listNotes(decodeURIComponent(params.login), Number(session.sub)),
    { params: t.Object({ login: t.String() }) }
  )

  .post(
    "/students/:login/notes",
    async ({ params, body, session }) => {
      const note = await addNote(decodeURIComponent(params.login), Number(session.sub), {
        content: body.content,
        activityId: body.activityId ?? null,
      });
      if (note === "unknown_student") return httpStatus(404, { error: "Étudiant introuvable" });
      return httpStatus(201, note);
    },
    {
      params: t.Object({ login: t.String() }),
      body: t.Object({
        content: t.String({ minLength: 1, maxLength: NOTE_MAX_LENGTH, pattern: "\\S" }),
        activityId: t.Optional(t.Nullable(t.Integer({ minimum: 1 }))),
      }),
    }
  )

  .delete(
    "/notes/:id",
    async ({ params, session }) => {
      const res = await deleteNote(params.id, Number(session.sub));
      if (res === "not_found") return httpStatus(404, { error: "Signalement introuvable" });
      if (res === "forbidden") return httpStatus(403, { error: "Seul l'auteur peut supprimer ce signalement" });
      return { deleted: true };
    },
    { params: t.Object({ id: t.Numeric({ minimum: 1 }) }) }
  )

  .get(
    "/groups/:groupId/repo",
    async ({ params }) => ({ repoUrl: await getGroupRepo(params.groupId) }),
    { params: t.Object({ groupId: t.Numeric({ minimum: 1 }) }) }
  )

  .get(
    "/runs/:id",
    async ({ params }) => {
      const id = Number(params.id);
      if (!Number.isInteger(id) || id <= 0) return httpStatus(400, { error: "Passage invalide" });
      try {
        const detail = await getTestRunDetail(id);
        if (!detail) return httpStatus(404, { error: "Passage introuvable" });
        return detail;
      } catch (err) {
        if (err instanceof HermesError) return httpStatus(502, { error: "Hermes indisponible" });
        throw err;
      }
    },
    { params: t.Object({ id: t.String() }) }
  );
