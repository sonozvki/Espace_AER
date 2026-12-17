import { prisma } from "@/db/prisma";

export function findAuth(userId: number) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { myEpitechAuth: true, myEpitechLogin: true, myEpitechExpiresAt: true },
  });
}

export function saveAuth(
  userId: number,
  data: { myEpitechAuth: string | null; myEpitechLogin: string | null; myEpitechExpiresAt: Date | null }
) {
  return prisma.user.update({ where: { id: userId }, data });
}

/** Utilisateurs ayant enregistré un jeton my.epitech (le plus récemment renouvelé d'abord) */
export function findUsersWithAuth() {
  return prisma.user.findMany({
    where: { myEpitechAuth: { not: null } },
    select: { id: true },
    orderBy: { myEpitechExpiresAt: "desc" },
  });
}

/** Login my.epitech d'un utilisateur : celui du jeton enregistré, sinon son email Microsoft */
export function findIdentity(userId: number) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, myEpitechLogin: true, myEpitechAuth: true },
  });
}
