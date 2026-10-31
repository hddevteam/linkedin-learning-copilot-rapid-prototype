import { createClient } from "./client.js";
import { loadCatalog } from "./catalog.js";

const client = createClient();
try {
  const catalog = loadCatalog();
  await client.$transaction(async (tx) => {
    for (const course of catalog) {
      await tx.course.update({ where: { id: course.id }, data: course });
    }
  });
  console.log(`已更新 ${catalog.length} 门课程目录与简介；现有报名和进度保持不变。`);
} catch (error) {
  console.error("更新课程目录失败，未重置报名或进度：", error);
  process.exitCode = 1;
} finally {
  await client.$disconnect();
}
