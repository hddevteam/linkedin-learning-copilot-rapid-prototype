import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "csv-parse/sync";
import { z } from "zod";
import { projectRoot } from "./database.js";

export interface CatalogCourse {
  id: string;
  title: string;
  summary: string | null;
  category: string;
  instructors: string;
  durationLabel: string;
  durationSeconds: number;
  durationMinutes: number;
  releaseLabel: string;
  sourceUrl: string;
  isActive: boolean;
}

export function parseDuration(label: string): number {
  const units: Record<string, number> = { 小时: 3600, 分钟: 60, 秒: 1 };
  let seconds = 0;
  const remaining = label.replace(/(\d+)\s*(小时|分钟|秒)/g, (_, value: string, unit: string) => {
    seconds += Number(value) * units[unit];
    return "";
  });
  if (remaining.trim() || !Number.isSafeInteger(seconds) || seconds <= 0) {
    throw new Error(`无法解析课程时长：${label}`);
  }
  return seconds;
}

export function loadCatalog(): CatalogCourse[] {
  const records: unknown = parse(readFileSync(resolve(projectRoot, "seed/catalog.csv"), "utf8"), {
    columns: true,
    bom: true,
    skip_empty_lines: true,
  });
  if (!Array.isArray(records) || records.length !== 15) {
    throw new Error("课程种子必须包含已核准的 15 门课程。");
  }

  const ids = new Set<string>();
  return records.map((record: unknown) => {
    if (typeof record !== "object" || record === null) throw new Error("课程记录格式无效。");
    function field(key: string) {
      if (typeof record !== "object" || record === null || !(key in record)) throw new Error(`课程记录缺少字段：${key}`);
      const value: unknown = Reflect.get(record, key);
      if (typeof value !== "string" || !value.trim()) throw new Error(`课程字段为空：${key}`);
      return value.trim();
    }
    const id = field("courseSlug");
    if (ids.has(id)) throw new Error(`课程标识重复：${id}`);
    ids.add(id);
    const durationLabel = field("durationLabel");
    const durationSeconds = parseDuration(durationLabel);
    const releaseLabel = field("releaseLabel");
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(releaseLabel)) throw new Error(`月份标签无效：${id}`);
    const sourceUrl = field("sourceUrl");
    const url = new URL(sourceUrl);
    if (url.protocol !== "https:" || url.hostname !== "www.linkedin.com") throw new Error(`来源地址无效：${id}`);
    return {
      id, title: field("title"), summary: field("summary"), category: field("category"),
      instructors: field("instructors"), durationLabel, durationSeconds,
      durationMinutes: Math.ceil(durationSeconds / 60), releaseLabel, sourceUrl, isActive: true,
    };
  });
}

export function loadChapters() {
  const rows = z.array(z.record(z.string(), z.string())).parse(
    parse(readFileSync(resolve(projectRoot, "seed/chapters.csv"), "utf8"), {
      columns: true, bom: true, skip_empty_lines: true,
    }),
  );
  const catalog = new Set(loadCatalog().map((course) => course.id));
  const positions = new Set<string>();
  return rows.map((row) => {
    const courseId = row.courseSlug;
    const chapterOrder = Number(row.chapterOrder);
    const lessonOrder = Number(row.lessonOrder);
    if (!catalog.has(courseId) || !Number.isInteger(chapterOrder) || chapterOrder < 1 ||
        !Number.isInteger(lessonOrder) || lessonOrder < 1 || !row.chapterTitle?.trim() || !row.lessonTitle?.trim()) {
      throw new Error(`课程目录字段无效：${courseId}`);
    }
    const key = `${courseId}/${chapterOrder}/${lessonOrder}`;
    if (positions.has(key)) throw new Error(`目录顺序重复：${key}`);
    positions.add(key);
    return {
      courseId, chapterTitle: row.chapterTitle.trim(), chapterOrder,
      lessonTitle: row.lessonTitle.trim(), lessonOrder,
      durationSeconds: row.durationLabel?.trim() ? parseDuration(row.durationLabel.trim()) : null,
    };
  });
}
