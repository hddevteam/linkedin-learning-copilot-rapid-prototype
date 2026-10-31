import express, { type ErrorRequestHandler } from "express";
import { Prisma, type PrismaClient } from "../generated/prisma/client.js";
import { demoLearner } from "./seed.js";

export function createApp(client: PrismaClient) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "8kb" }));

  app.get("/api/health", async (_req, res) => {
    await client.$queryRaw`SELECT 1`;
    res.json({ status: "ok" });
  });
  app.get("/api/courses", async (_req, res) => {
    res.json(await client.course.findMany({
      where: { isActive: true },
      orderBy: [{ releaseLabel: "desc" }, { id: "asc" }],
    }));
  });
  app.get("/api/learning", async (_req, res) => {
    res.json(await client.enrollment.findMany({
      where: { learnerKey: demoLearner, course: { isActive: true } },
      include: { course: true, progress: true },
      orderBy: [{ enrolledAt: "asc" }, { id: "asc" }],
    }));
  });
  app.get("/api/courses/:courseId/chapters", async (req, res) => {
    const course = await client.course.findUnique({ where: { id: req.params.courseId } });
    if (!course || !course.isActive) {
      res.status(404).json({ error: "课程不存在或当前不可查看。" });
      return;
    }
    res.json(await client.chapter.findMany({
      where: { courseId: course.id },
      orderBy: { sortOrder: "asc" },
      include: { lessons: { orderBy: { sortOrder: "asc" } } },
    }));
  });
  app.get("/api/summary", async (_req, res) => {
    const courses = await client.course.findMany({
      where: { isActive: true },
      include: { enrollments: { include: { progress: true } } },
      orderBy: [{ releaseLabel: "desc" }, { id: "asc" }],
    });
    const rows = courses.map((course) => {
      const enrolled = course.enrollments.length;
      const completed = course.enrollments.filter((item) => item.progress?.status === "COMPLETED").length;
      return { courseId: course.id, title: course.title, enrolled, completed, rate: enrolled ? completed / enrolled : null };
    });
    const enrolled = rows.reduce((total, row) => total + row.enrolled, 0);
    const completed = rows.reduce((total, row) => total + row.completed, 0);
    res.json({ enrolled, completed, rate: enrolled ? completed / enrolled : null, courses: rows });
  });
  app.post("/api/enrollments", async (req, res) => {
    const body: unknown = req.body;
    if (typeof body !== "object" || body === null || !("courseId" in body) ||
        typeof body.courseId !== "string" || !body.courseId.trim() ||
        Object.keys(body).some((key) => key !== "courseId")) {
      res.status(400).json({ error: "请提供有效的课程标识；本原型固定使用模拟学员。" });
      return;
    }
    const course = await client.course.findUnique({ where: { id: body.courseId } });
    if (!course || !course.isActive) {
      res.status(404).json({ error: "课程不存在或当前不可报名。" });
      return;
    }
    try {
      const now = new Date();
      const enrollment = await client.enrollment.create({
        data: {
          courseId: course.id,
          learnerKey: demoLearner,
          enrolledAt: now,
          progress: { create: { status: "NOT_STARTED", percentComplete: 0, updatedAt: now } },
        },
        include: { progress: true },
      });
      res.status(201).json(enrollment);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        res.status(409).json({ error: "你已经报名了这门课程，不会创建重复记录。" });
        return;
      }
      throw error;
    }
  });
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "找不到该 API。" });
  });
  const onError: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
    console.error("API 请求失败：", error);
    if (error instanceof SyntaxError && "body" in error) {
      res.status(400).json({ error: "请求不是有效的 JSON。" });
    } else {
      res.status(500).json({ error: "服务暂时无法完成请求，请查看服务端错误记录。" });
    }
  };
  app.use(onError);
  return app;
}
