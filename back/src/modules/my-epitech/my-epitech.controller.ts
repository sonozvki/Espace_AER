import { Elysia, t } from "elysia";
import { z } from "zod";
import { verifySession, COOKIE } from "@/auth/session";
import { httpStatus } from "@/lib/http";
import {
  clearToken, getStatus, saveToken, MyEpitechHttpError, MyEpitechTokenInvalidError, MyEpitechTokenMissingError,
  MyEpitechUpstreamError,
} from "./my-epitech.service";
import { getMyActivities, MAX_RANGE_DAYS } from "./my-epitech.activities";

const TokenBodySchema = z.object({ token: z.string().min(20).max(20_000) });

const ActivitiesQuerySchema = z
  .object({ from: z.coerce.date(), to: z.coerce.date() })
  .refine((q) => q.to > q.from, "to doit suivre from")
  .refine((q) => q.to.getTime() - q.from.getTime() <= MAX_RANGE_DAYS * 86_400_000, "période trop longue");

export const myEpitechController = new Elysia({ prefix: "/my-epitech" })
  .derive(async ({ cookie }) => {
    const token = cookie[COOKIE]?.value as string | undefined;
    if (!token) throw httpStatus(401, { error: "Non authentifié" });
    return { session: await verifySession(token) };
  })

  .get("/token", ({ session }) => getStatus(Number(session.sub)))

  .put(
    "/token",
    async ({ session, body }) => {
      const parsed = TokenBodySchema.safeParse(body);
      if (!parsed.success) return httpStatus(400, { error: "invalid_format" });
      try {
        const result = await saveToken(Number(session.sub), parsed.data.token);
        if (result === "invalid_format") return httpStatus(400, { error: "invalid_format" });
        if (result === "invalid_token") return httpStatus(422, { error: "invalid_token" });
        return result;
      } catch (err) {
        if (err instanceof MyEpitechUpstreamError) return httpStatus(503, { error: "upstream_error" });
        throw err;
      }
    },
    { body: t.Any() }
  )

  .delete("/token", async ({ session }) => {
    await clearToken(Number(session.sub));
    return getStatus(Number(session.sub));
  })

  .get(
    "/activities",
    async ({ session, query }) => {
      const parsed = ActivitiesQuerySchema.safeParse(query);
      if (!parsed.success) return httpStatus(400, { error: "invalid_range" });
      try {
        return await getMyActivities(Number(session.sub), parsed.data.from, parsed.data.to);
      } catch (err) {
        if (err instanceof MyEpitechTokenMissingError) return httpStatus(409, { error: "no_token" });
        if (err instanceof MyEpitechTokenInvalidError) return httpStatus(409, { error: "token_invalid" });
        if (err instanceof MyEpitechHttpError || err instanceof MyEpitechUpstreamError) {
          return httpStatus(502, { error: "upstream_error" });
        }
        throw err;
      }
    },
    { query: t.Object({ from: t.String(), to: t.String() }) }
  );
