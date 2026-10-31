import { createApp } from "./app.js";
import { createClient } from "./client.js";

const client = createClient();
await client.$queryRaw`SELECT 1`;
const server = createApp(client).listen(3001, "127.0.0.1", () => {
  console.log("本地模拟 API：http://127.0.0.1:3001");
});
server.on("error", (error) => {
  console.error("启动 API 失败：", error);
  process.exitCode = 1;
});
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close(async () => {
      await client.$disconnect();
    });
  });
}
