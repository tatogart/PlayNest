import { buildApp } from "./app.js";
const { app } = await buildApp();
await app.listen({
  port: Number(process.env.PORT ?? 3001),
  host: process.env.HOST ?? "0.0.0.0",
});
console.log(`PlayNest listening on ${process.env.PORT ?? 3001}`);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    void app.close().then(() => process.exit(0));
  });
