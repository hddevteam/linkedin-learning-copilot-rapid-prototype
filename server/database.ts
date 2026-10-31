import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const profile = process.env.COURSE_DATABASE_PROFILE ?? "demo";
if (profile !== "demo" && profile !== "e2e") {
  throw new Error("数据库配置只能为 demo 或 e2e；不能连接任意共享数据库。");
}
export const databasePath = resolve(projectRoot, profile === "e2e" ? "data/e2e.db" : "data/course.db");
export const databaseUrl = `file:${databasePath.replaceAll("\\", "/")}`;
mkdirSync(dirname(databasePath), { recursive: true });
