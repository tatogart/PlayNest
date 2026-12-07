#!/usr/bin/env node
// Owner-only Gmail configuration. Never prints or accepts a secret in command arguments.
import { promises as fs } from "node:fs";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { randomBytes } from "node:crypto";
import { execFile as exec } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const execFile = promisify(exec);
export function mailEnvironment(user, password, secret) {
  user = user.trim().toLowerCase();
  password = password.replace(/\s/g, "");
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(user))
    throw Error("Укажите адрес Gmail без пробелов");
  if (!/^[a-zA-Z0-9]{16}$/.test(password))
    throw Error("Нужен 16-значный пароль приложения Google");
  if (!/^[a-f0-9]{64}$/.test(secret)) throw Error("Invalid email-code secret");
  return `SMTP_USER=${user}\nSMTP_PASS=${password}\nEMAIL_CODE_SECRET=${secret}\n`;
}
async function main() {
  if (process.getuid?.() !== 0) throw Error("Запустите команду как root");
  if (!process.stdin.isTTY)
    throw Error("Запустите в своей интерактивной SSH-консоли");
  await fs.access("/etc/playnest.env");
  let hidden = false;
  const output = new Writable({
    write(chunk, _encoding, callback) {
      if (!hidden) process.stdout.write(chunk);
      callback();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  let user, password;
  try {
    console.log(
      "Настройка Gmail для PlayNest. Используйте отдельный пароль приложения Google.",
    );
    user = await rl.question("Адрес Gmail: ");
    process.stdout.write("Пароль приложения (символы не отображаются): ");
    hidden = true;
    password = await rl.question("");
    hidden = false;
    process.stdout.write("\n");
  } finally {
    hidden = false;
    rl.close();
  }
  let secret;
  try {
    secret = (await fs.readFile("/etc/playnest-mail.env", "utf8")).match(
      /^EMAIL_CODE_SECRET=([a-f0-9]{64})$/m,
    )?.[1];
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  secret ??= randomBytes(32).toString("hex");
  const body = mailEnvironment(user, password, secret);
  const { gmailOptions } = await import("../server/dist/server/src/mail.js");
  const { default: nodemailer } = await import("nodemailer");
  const transport = nodemailer.createTransport(
    gmailOptions({ SMTP_USER: user.trim(), SMTP_PASS: password }),
  );
  console.log("Проверяю защищённое подключение к Gmail…");
  try {
    await transport.verify();
    const address = user.trim().toLowerCase();
    const result = await transport.sendMail({
      from: { name: "PlayNest", address },
      to: address,
      subject: "PlayNest — проверка почты",
      text: "Это проверка подключения Gmail к PlayNest. После настройки коды подтверждения будут отправляться через игру. Это письмо не является кодом входа.",
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    if (!result.accepted.some((a) => String(a).toLowerCase() === address))
      throw Error("recipient rejected");
  } catch {
    throw Error(
      "Gmail не принял подключение или тестовое письмо. Настройки не изменены. Проверьте пароль приложения и доступ к SMTP.",
    );
  } finally {
    transport.close();
  }
  const temp = "/etc/.playnest-mail-" + process.pid;
  try {
    await fs.writeFile(temp, body, { mode: 0o600, flag: "wx" });
    await fs.rename(temp, "/etc/playnest-mail.env");
  } finally {
    await fs.rm(temp, { force: true });
  }
  await fs.chmod("/etc/playnest-mail.env", 0o600);
  await fs.mkdir("/etc/systemd/system/playnest.service.d", { recursive: true });
  await fs.writeFile(
    "/etc/systemd/system/playnest.service.d/mail.conf",
    "[Service]\nEnvironmentFile=-/etc/playnest-mail.env\n",
    { mode: 0o644 },
  );
  await execFile("systemctl", ["daemon-reload"]);
  const res = await fetch("http://127.0.0.1:3000/api/health", {
    signal: AbortSignal.timeout(3000),
  });
  const status = await res.json();
  if (!res.ok || !status.ok || !Number.isInteger(status.rooms))
    throw Error(
      "Конфигурация сохранена. Проверьте состояние playnest.service перед перезапуском.",
    );
  console.log(
    "Тестовое письмо принято сервером Gmail. Проверьте входящие и папку «Спам».",
  );
  if (status.rooms > 0 || status.players > 0) {
    console.log(
      "Настройки сохранены. Сейчас есть игровые комнаты; перезапуск отложен. Когда все выйдут, выполните: systemctl restart playnest",
    );
    return;
  }
  await execFile("systemctl", ["restart", "playnest.service"]);
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try {
      const response = await fetch("http://127.0.0.1:3000/api/health", {
        signal: AbortSignal.timeout(2000),
      });
      const state = await response.json();
      if (response.ok && state.ok && state.emailDelivery) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!ready)
    throw Error(
      "Настройки сохранены, но сервер ещё не подтвердил готовность почты. Проверьте systemctl status playnest.",
    );
  console.log(
    "Настройки применены. В PlayNest откройте Settings.exe → Подтверждение почты и отправьте код.",
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
