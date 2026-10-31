import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Server } from "node:http";
import { createClient } from "../server/client.js";
import { createApp } from "../server/app.js";
import { loadCatalog, parseDuration } from "../server/catalog.js";
import { demoLearner, seedDatabase } from "../server/seed.js";
import { projectRoot } from "../server/database.js";

const directory = mkdtempSync(join(tmpdir(), "copilot-course-test-"));
const path = join(directory, "test.db");
const sqlite = new DatabaseSync(path);
sqlite.exec(readFileSync(resolve(projectRoot, "prisma/migrations/0001_baseline/migration.sql"), "utf8"));
sqlite.close();
const client = createClient(`file:${path.replaceAll("\\", "/")}`);
const catalog = loadCatalog();
let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createApp(client).listen(0, "127.0.0.1");
  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("无法获取测试服务器地址。");
  baseUrl = `http://127.0.0.1:${address.port}`;
});
beforeEach(async () => { await seedDatabase(client, true); });
afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await client.$disconnect();
  rmSync(directory, { recursive: true });
});
function post(courseId: string) {
  return fetch(`${baseUrl}/api/enrollments`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ courseId }),
  });
}

describe("本地课程原型", () => {
  it("解析 15 门课程且保留逗号、合作讲师及精确时长", () => {
    expect(catalog).toHaveLength(15);
    expect(new Set(catalog.map((course) => course.id)).size).toBe(15);
    expect(catalog[0].durationSeconds).toBe(3084);
    expect(catalog[6].title).toContain("Word, Excel");
    expect(catalog[1].instructors).toContain("Nick Walter");
    expect(catalog.every((course) => typeof course.summary === "string" && course.summary.length > 0)).toBe(true);
    expect(catalog[0].summary).toContain("确认数据范围");
    expect(() => parseDuration("未知时长")).toThrow("无法解析");
  });
  it("健康检查与实际数据库和课程列表连通", async () => {
    expect((await fetch(`${baseUrl}/api/health`)).status).toBe(200);
    const courses = await (await fetch(`${baseUrl}/api/courses`)).json();
    expect(courses).toHaveLength(15);
    expect(courses).toEqual(expect.arrayContaining(
      catalog.map((course) => expect.objectContaining({ id: course.id, summary: course.summary })),
    ));
  });
  it("15 门课程都有真实导入的只读目录，未知时长不补造", async () => {
    expect(await client.chapter.count()).toBe(78);
    expect(await client.lesson.count()).toBe(350);
    expect(await client.lesson.count({ where: { durationSeconds: null } })).toBe(336);
    const first = await (await fetch(`${baseUrl}/api/courses/${catalog[0].id}/chapters`)).json();
    expect(first).toHaveLength(5);
    const python = await (await fetch(`${baseUrl}/api/courses/${catalog[1].id}/chapters`)).json();
    expect(python).toHaveLength(8);
    expect((await fetch(`${baseUrl}/api/courses/missing/chapters`)).status).toBe(404);
  });
  it("首次报名创建一条报名及未开始进度，读取仍然存在", async () => {
    expect((await post(catalog[3].id)).status).toBe(201);
    const enrollment = await client.enrollment.findUnique({
      where: { courseId_learnerKey: { courseId: catalog[3].id, learnerKey: demoLearner } },
      include: { progress: true },
    });
    expect(enrollment?.progress).toMatchObject({ status: "NOT_STARTED", percentComplete: 0 });
    expect(await (await fetch(`${baseUrl}/api/learning`)).json()).toHaveLength(4);
  });
  it("重复及并发报名只保留一条记录", async () => {
    const responses = await Promise.all([post(catalog[4].id), post(catalog[4].id)]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect((await post(catalog[4].id)).status).toBe(409);
    expect(await client.enrollment.count({ where: { courseId: catalog[4].id } })).toBe(1);
    expect(await client.progress.count()).toBe(7);
  });
  it("拒绝不存在、停用课程和无效身份输入", async () => {
    expect((await post("missing")).status).toBe(404);
    await client.course.update({ where: { id: catalog[4].id }, data: { isActive: false } });
    expect((await post(catalog[4].id)).status).toBe(404);
    const response = await fetch(`${baseUrl}/api/enrollments`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courseId: catalog[4].id, learnerKey: "other" }),
    });
    expect(response.status).toBe(400);
  });
  it("按报名记录统计而不是按独立学员计数，零报名为 null", async () => {
    const response = await fetch(`${baseUrl}/api/summary`);
    const summary = await response.json();
    expect(summary).toMatchObject({ enrolled: 6, completed: 3, rate: 0.5 });
    expect(summary.courses.find((course: { courseId: string }) => course.courseId === catalog[3].id))
      .toMatchObject({ enrolled: 0, completed: 0, rate: null });
    await client.course.update({ where: { id: catalog[0].id }, data: { isActive: false } });
    expect(await (await fetch(`${baseUrl}/api/summary`)).json()).toMatchObject({ enrolled: 4, completed: 2, rate: 0.5 });
  });
  it("数据库约束拒绝状态与百分比不一致，复位恢复确定性数据", async () => {
    const progress = await client.progress.findFirstOrThrow();
    await expect(client.progress.update({
      where: { id: progress.id }, data: { status: "COMPLETED", percentComplete: 40 },
    })).rejects.toThrow();
    await post(catalog[3].id);
    await seedDatabase(client, true);
    expect(await client.course.count()).toBe(15);
    expect(await client.enrollment.count()).toBe(6);
    expect(await client.progress.count({ where: { status: "COMPLETED" } })).toBe(3);
    await expect(seedDatabase(client)).rejects.toThrow("数据库已有课程");
  });
});
