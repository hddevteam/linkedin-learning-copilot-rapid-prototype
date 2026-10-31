import { pathToFileURL } from "node:url";
import type { PrismaClient } from "../generated/prisma/client.js";
import { createClient } from "./client.js";
import { loadCatalog, loadChapters } from "./catalog.js";
import { databasePath } from "./database.js";

export const demoLearner = "demo-learner";
export const seedDate = new Date("2026-10-01T00:00:00.000Z");

export async function seedDatabase(client: PrismaClient, reset = false) {
  const catalog = loadCatalog();
  const rows = loadChapters();
  const count = await client.course.count();
  if (!reset && count > 0) {
    throw new Error("数据库已有课程。若要复位，请使用 npm run db:reset 并确认本地数据可覆盖。");
  }
  await client.$transaction(async (tx) => {
    if (reset) {
      await tx.progress.deleteMany();
      await tx.enrollment.deleteMany();
      await tx.lesson.deleteMany();
      await tx.chapter.deleteMany();
      await tx.course.deleteMany();
    }
    await tx.course.createMany({ data: catalog });
    const chapters = new Map<string, { courseId: string; title: string; sortOrder: number; lessons: typeof rows }>();
    for (const row of rows) {
      const key = `${row.courseId}/${row.chapterOrder}`;
      let chapter = chapters.get(key);
      if (!chapter) {
        chapter = { courseId: row.courseId, title: row.chapterTitle, sortOrder: row.chapterOrder, lessons: [] };
        chapters.set(key, chapter);
      }
      if (chapter.title !== row.chapterTitle) throw new Error(`同一章节顺序出现不同标题：${key}`);
      chapter.lessons.push(row);
    }
    for (const chapter of chapters.values()) {
      await tx.chapter.create({
        data: {
          courseId: chapter.courseId, title: chapter.title, sortOrder: chapter.sortOrder,
          lessons: { create: chapter.lessons.map((row) => ({
            title: row.lessonTitle, sortOrder: row.lessonOrder, durationSeconds: row.durationSeconds,
          })) },
        },
      });
    }
    const samples = [
      { index: 0, learner: demoLearner, status: "NOT_STARTED", percent: 0 },
      { index: 1, learner: demoLearner, status: "IN_PROGRESS", percent: 40 },
      { index: 2, learner: demoLearner, status: "COMPLETED", percent: 100 },
      { index: 0, learner: "sample-02", status: "COMPLETED", percent: 100 },
      { index: 1, learner: "sample-02", status: "COMPLETED", percent: 100 },
      { index: 2, learner: "sample-02", status: "IN_PROGRESS", percent: 60 },
    ];
    for (const sample of samples) {
      await tx.enrollment.create({
        data: {
          courseId: catalog[sample.index].id,
          learnerKey: sample.learner,
          enrolledAt: seedDate,
          progress: { create: { status: sample.status, percentComplete: sample.percent, updatedAt: seedDate } },
        },
      });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const client = createClient();
  try {
    await seedDatabase(client, process.argv.includes("--confirm-local-reset"));
    console.log(`本地模拟数据已准备：15 门课程、6 条报名、3 条完成。数据库：${databasePath}`);
  } catch (error) {
    console.error("准备本地模拟数据失败：", error);
    process.exitCode = 1;
  } finally {
    await client.$disconnect();
  }
}
