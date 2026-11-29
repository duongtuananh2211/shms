import { PrismaClient, Prisma } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export type Tx = Prisma.TransactionClient;
export type Db = PrismaClient | Tx;

/**
 * Sinh mã nghiệp vụ tăng dần, an toàn khi nhiều yêu cầu ghi đồng thời.
 * nextCode(tx, "BN") -> "BN000001"
 */
export async function nextCode(db: Db, prefix: string, width = 6): Promise<string> {
  const rows = await db.$queryRaw<{ value: number }[]>`
    INSERT INTO code_sequences (name, value) VALUES (${prefix}, 1)
    ON CONFLICT (name) DO UPDATE SET value = code_sequences.value + 1
    RETURNING value`;
  return prefix + String(rows[0].value).padStart(width, "0");
}
