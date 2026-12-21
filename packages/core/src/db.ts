import { PrismaClient } from '@prisma/client';

const globalRef = globalThis as unknown as { __csPrisma?: PrismaClient };

export const prisma: PrismaClient = globalRef.__csPrisma ?? (globalRef.__csPrisma = new PrismaClient());

export { Prisma, ScanStatus, TriageStatus } from '@prisma/client';
export type { User, Repository, Scan, Finding, FindingTriage } from '@prisma/client';
