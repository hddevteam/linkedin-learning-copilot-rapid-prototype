import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../generated/prisma/client.js";
import { databaseUrl } from "./database.js";

export function createClient(url = databaseUrl) {
  return new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
}
