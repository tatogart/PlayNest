// Bounded load against a separate local server process, never an external target.
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { io, type Socket } from "socket.io-client";
import { performance } from "node:perf_hooks";
const dir = await mkdtemp(join(tmpdir(), "playnest-load-"));
const origin = "http://127.0.0.1:3198";
const child = spawn(
  process.execPath,
  ["--max-old-space-size=128", "server/dist/server/src/index.js"],
  {
    env: {
      ...process.env,
      PORT: "3198",
      HOST: "127.0.0.1",
      PUBLIC_ORIGIN: origin,
      DB_PATH: join(dir, "load.db"),
      MAX_ROOMS: "8",
      MAX_PLAYERS: "32",
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let logs = "";
child.stdout.on("data", (d) => (logs += d));
child.stderr.on("data", (d) => (logs += d));
const clients: Socket[] = [];
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
function act(s: Socket, event: string, data: unknown): Promise<any> {
  return new Promise((resolve, reject) =>
    s
      .timeout(3000)
      .emit(event, data, (e: any, result: any) =>
        e
          ? reject(e)
          : !result.ok
            ? reject(Error(result.error))
            : resolve(result.data),
      ),
  );
}
try {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(origin + "/api/health")).ok) break;
    } catch {}
    await pause(100);
    if (i === 99) throw Error("Server did not start: " + logs);
  }
  const health = async () =>
    (await (await fetch(origin + "/api/health")).json()) as any;
  const before = await health();
  const start = performance.now();
  const latencies: number[] = [];
  let updates = 0,
    bytes = 0;
  let code = "";
  for (let i = 0; i < 8; i++) {
    const res = await fetch(origin + "/api/auth/guest", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ name: "LoadPlayer" + i }),
    });
    if (!res.ok) throw Error("Guest setup failed");
    const cookie = res.headers.get("set-cookie")!.split(";")[0];
    const socket = io(origin, {
      extraHeaders: { Origin: origin, Cookie: cookie },
      transports: ["websocket"],
      forceNew: true,
    });
    clients.push(socket);
    await new Promise<void>((r, j) => {
      socket.on("connect", r);
      socket.on("connect_error", j);
    });
    socket.on("positions", (data) => {
      updates++;
      bytes += JSON.stringify(data).length;
    });
    if (i === 0)
      code = (
        await act(socket, "room:create", {
          name: "Bounded load",
          capacity: 8,
          private: true,
          map: "house",
        })
      ).code;
    else await act(socket, "room:join", { code });
  }
  const cpuStart = await health();
  const measureStart = performance.now();
  for (let i = 0; i < 100; i++) {
    await Promise.all(
      clients.map(async (s, j) => {
        const t = performance.now();
        await act(s, "move", {
          x: Math.sin(i / 10 + j),
          z: Math.cos(i / 10 + j),
          jump: false,
        });
        latencies.push(performance.now() - t);
      }),
    );
    await pause(100);
  }
  const after = await health();
  const measuredMs = performance.now() - measureStart;
  latencies.sort((a, b) => a - b);
  const result = {
    at: new Date().toISOString(),
    scenario:
      "8 real WebSocket clients, one room, 10 Hz input; separate server process with 128 MB V8 heap cap",
    durationSeconds: +((performance.now() - start) / 1000).toFixed(2),
    measurementSeconds: +(measuredMs / 1000).toFixed(2),
    serverRssMiB: +(after.memory / 1048576).toFixed(1),
    idleRssMiB: +(before.memory / 1048576).toFixed(1),
    serverCpuOneCorePercent: +(
      ((after.cpu.user +
        after.cpu.system -
        cpuStart.cpu.user -
        cpuStart.cpu.system) /
        1000 /
        measuredMs) *
      100
    ).toFixed(1),
    ackP95Ms: +latencies[Math.floor(latencies.length * 0.95)].toFixed(2),
    positionMessages: updates,
    approxPositionPayloadBytes: bytes,
    errors: 0,
    limitation:
      "Cloud host and loopback network, not the target VPS; 128 MB is only the V8 heap cap, not an OS memory limit. Not a capacity or low-end-device certification.",
  };
  await writeFile(
    "docs/load-results.json",
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(JSON.stringify(result, null, 2));
} finally {
  clients.forEach((s) => s.disconnect());
  child.kill("SIGTERM");
  await new Promise((r) => child.once("exit", r));
  await rm(dir, { recursive: true, force: true });
}
