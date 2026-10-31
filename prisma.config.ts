import { defineConfig } from "prisma/config";
import { databaseUrl } from "./server/database.js";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: databaseUrl },
});
