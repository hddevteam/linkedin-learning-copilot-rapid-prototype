import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { prisma } from './db.js';
import { demoEmployees } from '../shared/types.js';

interface CatalogRow {
  courseSlug: string;
  title: string;
  category: string;
  instructors: string;
  durationLabel: string;
  releaseLabel: string;
  summary: string;
  sourceUrl: string;
}

interface ChapterRow {
  courseSlug: string;
  chapterTitle: string;
  chapterOrder: string;
  lessonTitle: string;
  lessonOrder: string;
  durationLabel: string;
}

const dataDirectory = path.resolve(process.cwd(), 'data');
const catalogPath = path.join(dataDirectory, 'catalog.csv');
const chaptersPath = path.join(dataDirectory, 'chapters.csv');

async function loadCsv<T>(filePath: string): Promise<T[]> {
  const contents = await readFile(filePath, 'utf8');
  return parse(contents, { columns: true, bom: true, skip_empty_lines: true, trim: true }) as T[];
}

async function importCatalog() {
  const catalog = await loadCsv<CatalogRow>(catalogPath);
  const chapterRows = await loadCsv<ChapterRow>(chaptersPath);
  const catalogSlugs = new Set(catalog.map((course) => course.courseSlug));
  const unknownSlugs = [...new Set(chapterRows.map((row) => row.courseSlug))]
    .filter((slug) => !catalogSlugs.has(slug));
  if (unknownSlugs.length) {
    throw new Error(`章节 CSV 引用了不存在的课程: ${unknownSlugs.join(', ')}`);
  }

  await prisma.$transaction(async (tx) => {
    for (const course of catalog) {
      await tx.course.upsert({
        where: { slug: course.courseSlug },
        create: {
          slug: course.courseSlug,
          title: course.title,
          category: course.category,
          instructors: course.instructors,
          durationLabel: course.durationLabel,
          releaseLabel: course.releaseLabel,
          summary: course.summary,
          sourceUrl: course.sourceUrl,
        },
        update: {
          title: course.title,
          category: course.category,
          instructors: course.instructors,
          durationLabel: course.durationLabel,
          releaseLabel: course.releaseLabel,
          summary: course.summary,
          sourceUrl: course.sourceUrl,
        },
      });
    }

    await tx.chapter.deleteMany({ where: { courseSlug: { in: [...catalogSlugs] } } });
    for (const courseSlug of catalogSlugs) {
      const byOrder = new Map<number, { title: string; lessons: ChapterRow[] }>();
      for (const row of chapterRows.filter((item) => item.courseSlug === courseSlug)) {
        const order = Number(row.chapterOrder);
        const chapter = byOrder.get(order) ?? { title: row.chapterTitle, lessons: [] };
        chapter.lessons.push(row);
        byOrder.set(order, chapter);
      }

      for (const [order, chapter] of byOrder) {
        await tx.chapter.create({
          data: {
            courseSlug,
            title: chapter.title,
            order,
            lessons: {
              create: chapter.lessons.map((lesson) => ({
                title: lesson.lessonTitle,
                order: Number(lesson.lessonOrder),
                duration: lesson.durationLabel || null,
              })),
            },
          },
        });
      }
    }

    const demoEnrollments = [
      ['programming-foundations-database', demoEmployees[0], 'COMPLETED'],
      ['getting-started-with-copilot-in-excel-turning-messy-data-into-actionable-insights', demoEmployees[0], 'IN_PROGRESS'],
      ['excel-avoid-common-mistakes', demoEmployees[0], 'NOT_STARTED'],
      ['python-level-up', demoEmployees[1], 'IN_PROGRESS'],
      ['programming-foundations-data-structure', demoEmployees[1], 'COMPLETED'],
      ['excel-dashboard', demoEmployees[2], 'NOT_STARTED'],
      ['learn-office-2024-word-excel-powerpoint-and-outlook', demoEmployees[3], 'IN_PROGRESS'],
      ['python-in-excel-23084722', demoEmployees[3], 'COMPLETED'],
    ] as const;
    for (const [courseSlug, employee, status] of demoEnrollments) {
      await tx.enrollment.upsert({
        where: { courseSlug_employeeId: { courseSlug, employeeId: employee.id } },
        create: { courseSlug, employeeId: employee.id, employeeName: employee.name, status },
        update: {},
      });
    }
  });

  console.log(`已导入 ${catalog.length} 门课程、${chapterRows.length} 节课时；演示报名数据已就绪。`);
}

importCatalog()
  .catch((error: unknown) => {
    console.error('课程数据导入失败:', error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
