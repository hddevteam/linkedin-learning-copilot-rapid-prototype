CREATE TABLE "Course" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "title" TEXT NOT NULL,
  "summary" TEXT,
  "category" TEXT NOT NULL,
  "instructors" TEXT NOT NULL,
  "durationLabel" TEXT NOT NULL,
  "durationSeconds" INTEGER NOT NULL CHECK ("durationSeconds" > 0),
  "durationMinutes" INTEGER NOT NULL CHECK ("durationMinutes" > 0),
  "releaseLabel" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE "Enrollment" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "courseId" TEXT NOT NULL,
  "learnerKey" TEXT NOT NULL,
  "enrolledAt" DATETIME NOT NULL,
  CONSTRAINT "Enrollment_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Enrollment_courseId_learnerKey_key" ON "Enrollment" ("courseId", "learnerKey");
CREATE TABLE "Progress" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "enrollmentId" INTEGER NOT NULL,
  "status" TEXT NOT NULL,
  "percentComplete" INTEGER NOT NULL,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "Progress_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CHECK (
    ("status" = 'NOT_STARTED' AND "percentComplete" = 0)
    OR ("status" = 'IN_PROGRESS' AND "percentComplete" BETWEEN 1 AND 99)
    OR ("status" = 'COMPLETED' AND "percentComplete" = 100)
  )
);
CREATE UNIQUE INDEX "Progress_enrollmentId_key" ON "Progress" ("enrollmentId");
CREATE TABLE "Chapter" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "courseId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL CHECK ("sortOrder" > 0),
  FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Chapter_courseId_sortOrder_key" ON "Chapter" ("courseId", "sortOrder");
CREATE TABLE "Lesson" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "chapterId" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL CHECK ("sortOrder" > 0),
  "durationSeconds" INTEGER,
  FOREIGN KEY ("chapterId") REFERENCES "Chapter" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CHECK ("durationSeconds" IS NULL OR "durationSeconds" > 0)
);
CREATE UNIQUE INDEX "Lesson_chapterId_sortOrder_key" ON "Lesson" ("chapterId", "sortOrder");
