import { z } from "zod";

export const courseSchema = z.object({
  id: z.string(), title: z.string(), summary: z.string().nullable(),
  category: z.string(), instructors: z.string(), durationLabel: z.string(),
  releaseLabel: z.string(), sourceUrl: z.url(), isActive: z.boolean(),
});
export const learningSchema = z.object({
  id: z.number(), course: courseSchema,
  progress: z.object({
    status: z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED"]),
    percentComplete: z.number().int().min(0).max(100),
  }).nullable(),
});
export const summarySchema = z.object({
  enrolled: z.number(), completed: z.number(), rate: z.number().nullable(),
  courses: z.array(z.object({
    courseId: z.string(), title: z.string(), enrolled: z.number(),
    completed: z.number(), rate: z.number().nullable(),
  })),
});

export type Course = z.infer<typeof courseSchema>;
export type Learning = z.infer<typeof learningSchema>;
export type Summary = z.infer<typeof summarySchema>;
export const chapterSchema = z.object({
  id: z.number(), title: z.string(), sortOrder: z.number(),
  lessons: z.array(z.object({
    id: z.number(), title: z.string(), sortOrder: z.number(),
    durationSeconds: z.number().nullable(),
  })),
});
export type Chapter = z.infer<typeof chapterSchema>;

export async function request<T>(url: string, schema: z.ZodType<T>, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  const payload: unknown = await response.json();
  if (!response.ok) {
    const error = z.object({ error: z.string() }).safeParse(payload);
    throw new Error(error.success ? error.data.error : `请求失败（${response.status}）`);
  }
  return schema.parse(payload);
}

export async function fetchSnapshot() {
  const [courses, learning, summary] = await Promise.all([
    request("/api/courses", z.array(courseSchema)),
    request("/api/learning", z.array(learningSchema)),
    request("/api/summary", summarySchema),
  ]);
  return { courses, learning, summary };
}

export async function enroll(courseId: string) {
  return request("/api/enrollments", z.object({ id: z.number() }), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ courseId }),
  });
}

export async function fetchChapters(courseId: string) {
  return request(`/api/courses/${encodeURIComponent(courseId)}/chapters`, z.array(chapterSchema));
}
