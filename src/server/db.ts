import path from 'node:path';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../generated/prisma/client.js';

const databaseUrl = process.env.DATABASE_URL ?? 'file:./prisma/dev.db';
const resolvedUrl = databaseUrl.startsWith('file:')
  ? `file:${path.resolve(process.cwd(), databaseUrl.slice('file:'.length))}`
  : databaseUrl;

const adapter = new PrismaBetterSqlite3({ url: resolvedUrl });
export const prisma = new PrismaClient({ adapter });
