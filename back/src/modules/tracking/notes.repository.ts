import { prisma } from "@/db/prisma";

export const notesRepository = {
  findByLogin(login: string) {
    return prisma.trackedStudentNote.findMany({
      where: { login },
      orderBy: { createdAt: "desc" },
      include: { author: { select: { id: true, name: true } } },
    });
  },

  findById(id: number) {
    return prisma.trackedStudentNote.findUnique({ where: { id } });
  },

  create(data: { login: string; activityId: number | null; authorId: number; content: string }) {
    return prisma.trackedStudentNote.create({ data, include: { author: { select: { id: true, name: true } } } });
  },

  delete(id: number) {
    return prisma.trackedStudentNote.delete({ where: { id } });
  },

  findActivityNames(ids: number[]) {
    return prisma.trackedActivity.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  },

  studentExists(login: string) {
    return prisma.trackedStudent.findUnique({ where: { login }, select: { login: true } });
  },
};
