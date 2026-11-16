import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from './db.js';
import { learningStatuses } from '../shared/types.js';

const app = express();
const port = Number(process.env.PORT ?? 3001);

app.use(cors());
app.use(express.json({ limit: '100kb' }));

const courseInput = z.object({
  title: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80),
  instructors: z.string().trim().min(1).max(120),
  durationLabel: z.string().trim().min(1).max(60),
  releaseLabel: z.string().trim().min(1).max(40),
  summary: z.string().trim().min(1).max(2000),
  sourceUrl: z.union([z.url(), z.literal('')]),
});

const courseUpdate = courseInput.partial().extend({ archived: z.boolean().optional() })
  .refine((value) => Object.keys(value).length > 0, '至少提供一个要更新的字段');

const statusInput = z.object({ status: z.enum(learningStatuses) });
const enrollmentInput = z.object({
  courseSlug: z.string().min(1),
  employeeId: z.string().trim().min(1).max(80),
  employeeName: z.string().trim().min(1).max(80),
});

function withCourseCounts<T extends {
  enrollments: { status: string }[];
}>(course: T) {
  const { enrollments, ...rest } = course;
  return {
    ...rest,
    enrollmentCount: enrollments.length,
    completedCount: enrollments.filter((item) => item.status === 'COMPLETED').length,
    inProgressCount: enrollments.filter((item) => item.status === 'IN_PROGRESS').length,
  };
}

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.get('/api/courses', async (req, res, next) => {
  try {
    const courses = await prisma.course.findMany({
      where: req.query.includeArchived === 'true' ? undefined : { archived: false },
      include: { enrollments: { select: { status: true } } },
      orderBy: [{ updatedAt: 'desc' }, { title: 'asc' }],
    });
    res.json(courses.map(withCourseCounts));
  } catch (error) {
    next(error);
  }
});

app.get('/api/courses/:slug', async (req, res, next) => {
  try {
    const course = await prisma.course.findUnique({
      where: { slug: req.params.slug },
      include: {
        chapters: { orderBy: { order: 'asc' }, include: { lessons: { orderBy: { order: 'asc' } } } },
        enrollments: { select: { status: true } },
      },
    });
    if (!course) {
      res.status(404).json({ error: '找不到这门课程' });
      return;
    }
    res.json(withCourseCounts(course));
  } catch (error) {
    next(error);
  }
});

app.post('/api/courses', async (req, res, next) => {
  try {
    const input = courseInput.parse(req.body);
    const course = await prisma.course.create({
      data: { ...input, slug: `course-${randomUUID()}` },
      include: { enrollments: { select: { status: true } } },
    });
    res.status(201).json(withCourseCounts(course));
  } catch (error) {
    next(error);
  }
});

app.patch('/api/courses/:slug', async (req, res, next) => {
  try {
    const input = courseUpdate.parse(req.body);
    const course = await prisma.course.update({
      where: { slug: req.params.slug },
      data: input,
      include: { enrollments: { select: { status: true } } },
    });
    res.json(withCourseCounts(course));
  } catch (error) {
    next(error);
  }
});

app.get('/api/enrollments', async (req, res, next) => {
  try {
    const employeeId = typeof req.query.employeeId === 'string' ? req.query.employeeId : undefined;
    const courseSlug = typeof req.query.courseSlug === 'string' ? req.query.courseSlug : undefined;
    if (!employeeId && !courseSlug) {
      res.status(400).json({ error: '请提供员工或课程筛选条件' });
      return;
    }
    const enrollments = await prisma.enrollment.findMany({
      where: {
        ...(employeeId ? { employeeId } : {}),
        ...(courseSlug ? { courseSlug } : {}),
      },
      include: { course: { select: { slug: true, title: true, category: true, durationLabel: true } } },
      orderBy: { enrolledAt: 'desc' },
    });
    res.json(enrollments);
  } catch (error) {
    next(error);
  }
});

app.post('/api/enrollments', async (req, res, next) => {
  try {
    const input = enrollmentInput.parse(req.body);
    const course = await prisma.course.findUnique({ where: { slug: input.courseSlug } });
    if (!course || course.archived) {
      res.status(404).json({ error: '课程不存在或已下架' });
      return;
    }
    const enrollment = await prisma.enrollment.create({ data: input });
    res.status(201).json(enrollment);
  } catch (error) {
    next(error);
  }
});

app.patch('/api/enrollments/:id', async (req, res, next) => {
  try {
    const { status } = statusInput.parse(req.body);
    const enrollment = await prisma.enrollment.update({
      where: { id: req.params.id },
      data: { status },
    });
    res.json(enrollment);
  } catch (error) {
    next(error);
  }
});

app.delete('/api/enrollments/:id', async (req, res, next) => {
  try {
    await prisma.enrollment.delete({ where: { id: req.params.id } });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof z.ZodError) {
    res.status(400).json({ error: '提交信息不完整或格式不正确', details: error.issues });
    return;
  }
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = error.code;
    if (code === 'P2002') {
      res.status(409).json({ error: '该员工已经报名这门课程' });
      return;
    }
    if (code === 'P2025') {
      res.status(404).json({ error: '记录不存在或已被移除' });
      return;
    }
  }
  console.error('API 请求失败:', error);
  res.status(500).json({ error: '服务暂时不可用，请稍后重试' });
});

app.listen(port, '127.0.0.1', () => {
  console.log(`学习中心 API 已启动: http://127.0.0.1:${port}`);
});
