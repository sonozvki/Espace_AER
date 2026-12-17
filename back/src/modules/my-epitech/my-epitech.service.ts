import { encrypt, decrypt } from "@/lib/crypto";
import * as repo from "./my-epitech.repository";
import type { MyEpitechStatus } from "./my-epitech.types";

const BASE = "https://my.epitech.eu/api";
/** Marge avant expiration : on renouvelle un peu avant pour ne pas envoyer un jeton qui expire en route */
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

export class MyEpitechTokenMissingError extends Error {}
export class MyEpitechTokenInvalidError extends Error {}
export class MyEpitechUpstreamError extends Error {}

type StoredAuth = { access: string; refresh: string | null };
type JwtClaims = { login?: string; exp?: number };

const JWT_RE = /^[\w-]+\.[\w-]+\.[\w-]+$/;

function decodeJwt(token: string): JwtClaims | null {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as JwtClaims;
  } catch {
    return null;
  }
}

/**
 * Accepte ce que l'utilisateur colle : la valeur complète de `@account` (Session Storage de
 * my.epitech.eu, JSON contenant le token et le refresh token) ou un JWT seul.
 * On cherche récursivement les clés, sans dépendre du nom exact (token / access_token / accessToken…).
 */
export function parseAccountPayload(raw: string): StoredAuth | null {
  const input = raw.trim().replace(/^["']|["']$/g, "");
  if (JWT_RE.test(input)) return { access: input, refresh: null };

  let json: unknown;
  try {
    json = JSON.parse(input);
  } catch {
    return null;
  }

  let access: string | null = null;
  let refresh: string | null = null;
  const walk = (v: unknown, depth: number) => {
    if (depth > 4 || v === null || typeof v !== "object") return;
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (typeof val === "string") {
        // Le refresh token de my.epitech est une chaîne hex opaque, pas un JWT
        if (/refresh/i.test(k)) {
          if (val.length >= 20) refresh ??= val;
        } else if (/token|jwt/i.test(k) && JWT_RE.test(val)) {
          access ??= val;
        }
      } else {
        walk(val, depth + 1);
      }
    }
  };
  walk(json, 0);
  return access ? { access, refresh } : null;
}

async function verify(access: string): Promise<boolean> {
  const res = await fetch(`${BASE}/auth/verify`, {
    headers: { Authorization: `Bearer ${access}`, Accept: "application/json" },
  }).catch(() => null);
  if (!res) throw new MyEpitechUpstreamError();
  if (res.status === 401 || res.status === 403) return false;
  if (!res.ok) throw new MyEpitechUpstreamError();
  return true;
}

async function refreshTokens(refresh: string): Promise<StoredAuth | null> {
  const res = await fetch(`${BASE}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ refresh_token: refresh }),
  }).catch(() => null);
  if (!res) throw new MyEpitechUpstreamError();
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) throw new MyEpitechUpstreamError();
  const body = (await res.json()) as { access_token?: string; refresh_token?: string };
  if (!body.access_token) return null;
  return { access: body.access_token, refresh: body.refresh_token ?? refresh };
}

function expiresAt(access: string): Date | null {
  const exp = decodeJwt(access)?.exp;
  return exp ? new Date(exp * 1000) : null;
}

async function store(userId: number, auth: StoredAuth) {
  await repo.saveAuth(userId, {
    myEpitechAuth: encrypt(JSON.stringify(auth)),
    myEpitechLogin: decodeJwt(auth.access)?.login ?? null,
    myEpitechExpiresAt: expiresAt(auth.access),
  });
}

/**
 * Enregistre les jetons collés par l'utilisateur. Si l'access token a déjà expiré mais qu'un
 * refresh token est fourni, on tente directement un renouvellement.
 * Retourne "invalid_format" | "invalid_token" en cas d'échec.
 */
export async function saveToken(userId: number, raw: string): Promise<MyEpitechStatus | "invalid_format" | "invalid_token"> {
  const parsed = parseAccountPayload(raw);
  if (!parsed) return "invalid_format";

  const exp = expiresAt(parsed.access);
  let auth: StoredAuth | null = parsed;
  if (exp && exp.getTime() <= Date.now() + REFRESH_MARGIN_MS) {
    auth = parsed.refresh ? await refreshTokens(parsed.refresh) : null;
  } else if (!(await verify(parsed.access))) {
    auth = null;
  }
  if (!auth) return "invalid_token";

  await store(userId, auth);
  return getStatus(userId);
}

export async function clearToken(userId: number) {
  await repo.saveAuth(userId, { myEpitechAuth: null, myEpitechLogin: null, myEpitechExpiresAt: null });
}

export async function getStatus(userId: number): Promise<MyEpitechStatus> {
  const row = await repo.findAuth(userId);
  if (!row?.myEpitechAuth) return { connected: false, login: null, expiresAt: null, refreshable: false };
  let refreshable = false;
  try {
    refreshable = !!(JSON.parse(decrypt(row.myEpitechAuth)) as StoredAuth).refresh;
  } catch {
    // chiffrement illisible (clé changée) : considéré comme non renouvelable
  }
  return {
    connected: true,
    login: row.myEpitechLogin,
    expiresAt: row.myEpitechExpiresAt?.toISOString() ?? null,
    refreshable,
  };
}

/**
 * Renvoie un access token valide pour cet utilisateur, en le renouvelant si besoin.
 * À utiliser par les futurs appels my.epitech.eu (photos, achievements…).
 */
const inflightRefresh = new Map<number, Promise<string>>();

export async function getAccessToken(userId: number): Promise<string> {
  // Les requêtes simultanées (une photo par ligne du trombi) partagent le même renouvellement :
  // my.epitech fait tourner le refresh token, un second refresh avec l'ancien échouerait.
  const pending = inflightRefresh.get(userId);
  if (pending) return pending;

  const row = await repo.findAuth(userId);
  if (!row?.myEpitechAuth) throw new MyEpitechTokenMissingError();

  let auth: StoredAuth;
  try {
    auth = JSON.parse(decrypt(row.myEpitechAuth)) as StoredAuth;
  } catch {
    throw new MyEpitechTokenInvalidError();
  }

  const exp = row.myEpitechExpiresAt?.getTime() ?? 0;
  if (exp > Date.now() + REFRESH_MARGIN_MS) return auth.access;

  if (!auth.refresh) throw new MyEpitechTokenInvalidError();
  const refresh = auth.refresh;
  const job = (async () => {
    const renewed = await refreshTokens(refresh);
    if (!renewed) throw new MyEpitechTokenInvalidError();
    await store(userId, renewed);
    return renewed.access;
  })();
  inflightRefresh.set(userId, job);
  try {
    return await job;
  } finally {
    inflightRefresh.delete(userId);
  }
}

// ─── Accès partagé pour la synchro et les photos ────────────────────────────

/**
 * Jeton d'un AER connecté, utilisé pour les lectures communes (synchro, photos).
 * Essaie chaque utilisateur ayant un jeton jusqu'à en trouver un valide.
 */
export async function getSharedAccessToken(): Promise<string> {
  const users = await repo.findUsersWithAuth();
  for (const u of users) {
    try {
      return await getAccessToken(u.id);
    } catch (err) {
      if (err instanceof MyEpitechUpstreamError) throw err;
    }
  }
  throw new MyEpitechTokenMissingError();
}

export class MyEpitechHttpError extends Error {
  constructor(public status: number, path: string) {
    // Pas de login en clair dans les messages (ils finissent dans les logs)
    super(`my.epitech ${status} sur ${path.split("?")[0]!.replace(/[^/]+(@|%40)[^/]+/gi, "<login>")}`);
  }
}

/** GET JSON sur l'API my.epitech.eu (lecture seule) */
export async function myEpitechGet<T>(token: string, path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  }).catch(() => null);
  if (!res) throw new MyEpitechUpstreamError();
  if (!res.ok) throw new MyEpitechHttpError(res.status, path);
  return (await res.json()) as T;
}

const avatarCache = new Map<string, { bytes: ArrayBuffer; type: string; at: number } | null>();
const AVATAR_TTL_MS = 24 * 60 * 60 * 1000;

/** Photo d'un utilisateur (miniature 96x96 par défaut), mise en cache 24h. null si absente. */
export async function fetchAvatar(login: string, full = false): Promise<{ bytes: ArrayBuffer; type: string } | null> {
  const key = `${login}|${full ? "full" : "thumb"}`;
  const cached = avatarCache.get(key);
  if (cached !== undefined && (cached === null || Date.now() - cached.at < AVATAR_TTL_MS)) return cached;

  const token = await getSharedAccessToken();
  const qs = full ? "" : "?size=96x96";
  const res = await fetch(`${BASE}/users/${encodeURIComponent(login)}/avatar${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => null);
  if (!res) throw new MyEpitechUpstreamError();
  if (res.status === 404) {
    avatarCache.set(key, null);
    return null;
  }
  if (!res.ok) throw new MyEpitechHttpError(res.status, "/users/avatar");
  const entry = { bytes: await res.arrayBuffer(), type: res.headers.get("content-type") ?? "image/jpeg", at: Date.now() };
  avatarCache.set(key, entry);
  return entry;
}
