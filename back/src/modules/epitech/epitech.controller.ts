import { Elysia, t } from "elysia";
import { verifySession, COOKIE } from "@/auth/session";
import { httpStatus } from "@/lib/http";
import { getCurrentSchoolYear } from "@/modules/school-year/school-year.service";
import {
  getMyActivities,
  getIntraPromos,
  getIntraStudents,
  getStudentsFromCache,
  getCachedPromos,
  saveStudentsToCache,
  getStudentNotes,
  EpitechTokenMissingError,
  EpitechTokenInvalidError,
  EpitechUpstreamError,
} from "./epitech.service";

function handleEpitechError(err: unknown) {
  if (err instanceof EpitechTokenMissingError) return httpStatus(409, { error: "no_token" });
  if (err instanceof EpitechTokenInvalidError) return httpStatus(502, { error: "token_invalid" });
  if (err instanceof EpitechUpstreamError) return httpStatus(503, { error: "upstream_error" });
  throw err;
}

export const epitechController = new Elysia({ prefix: "/epitech" })
  .derive(async ({ cookie }) => {
    const token = cookie[COOKIE]?.value as string | undefined;
    if (!token) throw httpStatus(401, { error: "Non authentifié" });
    return { session: await verifySession(token) };
  })

  .get(
    "/activities",
    async ({ session, query }) => {
      try {
        return await getMyActivities(Number(session.sub), query.start, query.end);
      } catch (err) {
        return handleEpitechError(err);
      }
    },
    {
      query: t.Object({ start: t.String(), end: t.String() }),
    }
  )

  .get(
    "/intra/promos",
    async ({ session, query }) => {
      const location = query.location ?? "FR/NCE";
      // Promos du trombi (référence, décalées à chaque année) + celles que l'intra connaît encore
      const cached = await getCachedPromos(location);
      let intra: string[] = [];
      try {
        intra = await getIntraPromos(Number(session.sub), location, query.year);
      } catch (err) {
        if (cached.length === 0) return handleEpitechError(err);
      }
      return [...new Set([...cached, ...intra])].sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true })
      );
    },
    {
      query: t.Object({
        location: t.Optional(t.String()),
        year: t.Optional(t.Numeric()),
      }),
    }
  )

  .get(
    "/intra/students",
    async ({ session, query }) => {
      const location = query.location ?? "FR/NCE";
      const promo = query.promo;

      // Le cache est celui de l'année scolaire en cours : une autre année est lue en direct, sans l'écraser
      const { year: currentYear } = await getCurrentSchoolYear();
      const isCurrentYear = query.year === undefined || query.year === currentYear;

      if (isCurrentYear) {
        const cached = await getStudentsFromCache(promo, location);
        if (cached.length > 0) return cached;
      }

      try {
        const students = await getIntraStudents(Number(session.sub), { location, promo, year: query.year });
        if (isCurrentYear) saveStudentsToCache(students, promo, location).catch(() => {});
        return students;
      } catch (err) {
        return handleEpitechError(err);
      }
    },
    {
      query: t.Object({
        promo: t.String(),
        location: t.Optional(t.String()),
        year: t.Optional(t.Numeric()),
      }),
    }
  )

  .get(
    "/intra/student/:login/notes",
    async ({ session, params }) => {
      try {
        return await getStudentNotes(Number(session.sub), decodeURIComponent(params.login));
      } catch (err) {
        return handleEpitechError(err);
      }
    },
    { params: t.Object({ login: t.String() }) }
  );
