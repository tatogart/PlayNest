import { readFileSync, existsSync } from "node:fs";
import { buildApp } from "./app.js";
if (existsSync("release.json")) {
  const release = JSON.parse(readFileSync("release.json", "utf8"));
  if (typeof release.tag === "string")
    process.env.PLAYNEST_RELEASE = release.tag;
}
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
