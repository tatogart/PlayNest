import nodemailer from "nodemailer";
import { z } from "zod";
export type VerificationLetter = {
  to: string;
  code: string;
  language: "ru" | "en";
};
export type Mailer = {
  available: boolean;
  sendVerification: (letter: VerificationLetter) => Promise<void>;
  close?: () => void;
};
export function gmailOptions(env: NodeJS.ProcessEnv) {
  const user = z.email().parse(env.SMTP_USER);
  const pass = env.SMTP_PASS?.replace(/\s/g, "");
  if (!pass || !/^[a-zA-Z0-9]{16}$/.test(pass))
    throw Error("A Gmail app password is required");
  return {
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
    tls: { rejectUnauthorized: true },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    logger: false,
    debug: false,
  };
}
export function createMailer(env: NodeJS.ProcessEnv = process.env): Mailer {
  let options;
  try {
    options = gmailOptions(env);
  } catch {
    return {
      available: false,
      async sendVerification() {
        throw Error("Email delivery is not configured");
      },
    };
  }
  const transport = nodemailer.createTransport(options);
  return {
    available: true,
    close: () => transport.close(),
    async sendVerification({ to, code, language }) {
      z.email().parse(to);
      if (!/^\d{6}$/.test(code))
        throw Error("Invalid verification code format");
      const ru = language === "ru";
      const result = await transport.sendMail({
        from: { name: "PlayNest", address: options.auth.user },
        to,
        subject: ru
          ? "PlayNest — код подтверждения почты"
          : "PlayNest — email verification code",
        text: ru
          ? `Ваш код PlayNest: ${code}\n\nОн действует 10 минут. Никому не сообщайте код.\nЕсли вы не запрашивали письмо, просто проигнорируйте его.`
          : `Your PlayNest code: ${code}\n\nIt expires in 10 minutes. Do not share the code.\nIf you did not request this email, ignore it.`,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      if (
        !result.accepted.some(
          (a) => String(a).toLowerCase() === to.toLowerCase(),
        )
      )
        throw Error("SMTP did not accept the recipient");
    },
  };
}
