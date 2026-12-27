import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

const existingPrisma = globalForPrisma.prisma;
const hasProjectHubModels = Boolean(
  existingPrisma &&
    "projectMessage" in existingPrisma &&
    "projectDailyTask" in existingPrisma &&
    "projectReadState" in existingPrisma
);

export const prisma = hasProjectHubModels
  ? (existingPrisma as PrismaClient)
  : createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
