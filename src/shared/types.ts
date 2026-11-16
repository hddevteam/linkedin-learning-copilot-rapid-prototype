export const learningStatuses = ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'] as const;
export type LearningStatus = (typeof learningStatuses)[number];
export type Role = 'employee' | 'admin';

export interface Lesson {
  id: string;
  title: string;
  order: number;
  duration: string | null;
}

export interface Chapter {
  id: string;
  title: string;
  order: number;
  lessons: Lesson[];
}

export interface Course {
  slug: string;
  title: string;
  category: string;
  instructors: string;
  durationLabel: string;
  releaseLabel: string;
  summary: string;
  sourceUrl: string;
  archived: boolean;
  chapters?: Chapter[];
  enrollmentCount: number;
  completedCount: number;
  inProgressCount: number;
}

export interface Enrollment {
  id: string;
  courseSlug: string;
  employeeId: string;
  employeeName: string;
  status: LearningStatus;
  enrolledAt: string;
  updatedAt: string;
  course?: Pick<Course, 'slug' | 'title' | 'category' | 'durationLabel'>;
}

export interface Employee {
  id: string;
  name: string;
  department: string;
  initials: string;
}

export const demoEmployees: Employee[] = [
  { id: 'lin-xia', name: '林夏', department: '产品设计', initials: '林' },
  { id: 'chen-yu', name: '陈宇', department: '数据分析', initials: '陈' },
  { id: 'zhou-ke', name: '周可', department: '工程研发', initials: '周' },
  { id: 'xu-nan', name: '许楠', department: '市场运营', initials: '许' },
];
