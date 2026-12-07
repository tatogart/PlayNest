import { test, expect, type Page } from "@playwright/test";
async function guest(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Create Room", exact: true }).click();
  await page.getByLabel("Guest username").fill(name);
  await page
    .locator(".rooms-app form")
    .getByRole("button", { name: "Создать комнату", exact: true })
    .click();
  await expect(page.locator(".party-lobby")).toBeVisible();
}
async function openPlay(page: Page) {
  if (await page.locator(".party-lobby").isVisible()) return;
  await page.getByRole("button", { name: "Play.exe", exact: true }).click();
  await expect(page.locator(".party-lobby")).toBeVisible();
}
async function backWorld(page: Page) {
  await page.locator(".back-world").click();
}
test("private multiplayer without 3D waiting rooms: Draw, Quiz, Meeting and chat", async ({
  browser,
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const suffix = Date.now().toString(36);
  await page.goto("/");
  await expect(page.locator(".title-menu")).toBeVisible();
  await expect(page.locator(".desktop-wallpaper")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".sidebar,.hero,.desktop-decoration")).toHaveCount(
    0,
  );
  await page.screenshot({
    path: "test-results/social-main.png",
    fullPage: true,
  });
  await guest(page, "Host" + suffix);
  const code = page.url().split("/").pop()!;
  await expect(page.locator(".room-heading")).toContainText(code);
  const c = await browser.newContext();
  const friend = await c.newPage();
  friend.on("pageerror", (e) => errors.push(e.message));
  await friend.goto("/room/" + code);
  await friend.getByLabel("Guest username").fill("Friend" + suffix);
  await friend
    .locator(".rooms-app form")
    .getByRole("button", { name: "Присоединиться", exact: true })
    .click();
  await expect(friend.locator(".party-lobby")).toBeVisible({
    timeout: 15000,
  });
  await openPlay(page);
  await openPlay(friend);
  await page.getByLabel("Количество раундов").selectOption("2");
  await friend
    .getByRole("button", { name: "Я готов к игре", exact: true })
    .click();
  await expect(page.getByRole("button", { name: "Начать игру" })).toBeEnabled();
  await page.getByRole("button", { name: "Начать игру" }).click();
  await expect(
    page.locator('[data-window="room"] .window-titlebar'),
  ).toContainText("Draw.exe");
  await expect(page.getByTestId("secret-word")).toBeVisible();
  await expect(friend.getByTestId("secret-word")).toHaveCount(0);
  const word = await page.getByTestId("secret-word").innerText();
  const before = await friend
    .locator(".draw-canvas")
    .evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const b = (await page.locator(".draw-canvas").boundingBox())!;
  await page.mouse.move(b.x + 40, b.y + 40);
  await page.mouse.down();
  await page.mouse.move(b.x + 90, b.y + 90, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(() =>
      friend
        .locator(".draw-canvas")
        .evaluate((c: HTMLCanvasElement) => c.toDataURL()),
    )
    .not.toBe(before);
  await friend.getByLabel("Сообщение в комнату").fill(word);
  await friend.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(page.locator(".game-heading .chip")).toHaveText("Раунд 2 / 2");
  const word2 = await friend.getByTestId("secret-word").innerText();
  await page.getByLabel("Сообщение в комнату").fill(word2);
  await page.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Отличная игра!" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Вернуться в лобби" }).click();
  for (const kind of ["quiz", "meeting"]) {
    await page.getByLabel("Activity", { exact: true }).selectOption(kind);
    await page.getByLabel("Количество раундов").selectOption("3");
    await friend
      .getByRole("button", { name: "Я готов к игре", exact: true })
      .click();
    await page.getByRole("button", { name: "Начать игру" }).click();
    for (let round = 1; round <= 3; round++) {
      await expect(page.locator(".game-heading .chip")).toHaveText(
        `Раунд ${round} / 3`,
      );
      await expect(friend.locator(".game-heading .chip")).toHaveText(
        `Раунд ${round} / 3`,
      );
      await page.locator(".quiz-answers button").first().click();
      await friend.locator(".quiz-answers button").first().click();
    }
    await expect(
      page.getByRole("heading", { name: "Отличная игра!" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Вернуться в лобби" }).click();
  }
  await expect(page.locator(".room-heading")).toBeInViewport();
  await expect(page.locator(".room-chat .chat-form")).toBeInViewport();
  await page.screenshot({
    path: "test-results/social-lobby.png",
    fullPage: true,
  });
  await expect(friend.locator(".participants")).toContainText("Host" + suffix);
  await page.getByLabel("Сообщение в комнату").fill("Hello from the lobby");
  await page.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(friend.locator(".chat-messages")).toContainText(
    "Hello from the lobby",
  );
  await page
    .locator(".room-heading")
    .getByRole("button", { name: "Выйти", exact: true })
    .click();
  await expect(page.locator(".title-menu")).toBeVisible();
  await c.close();
  expect(errors).toEqual([]);
});
test("English .exe apps, theme/account sync, context menu, window drag and real registration/login/recovery", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("Language", { exact: true }).selectOption("en");
  await expect(
    page.getByRole("heading", { name: "Settings", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Theme", { exact: true }).selectOption("system");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByLabel("Theme", { exact: true }).selectOption("classic");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByLabel("Wallpaper", { exact: true }).selectOption("dusk");
  await page.getByLabel("Keyboard sounds", { exact: true }).check();
  await page.getByLabel("CRT", { exact: true }).check();
  await backWorld(page);
  await page.getByRole("button", { name: "Sign Up", exact: true }).click();
  const name = "Account" + Date.now().toString(36);
  await page.getByLabel("Username", { exact: true }).fill(name);
  await page.getByLabel("Email", { exact: true }).fill(name + "@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Social-password42");
  await page
    .getByLabel("Confirm Password", { exact: true })
    .fill("Social-password42");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page.locator('[data-window="rooms"]')).toBeVisible();
  await page.locator(".back-world").click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByLabel("Language")).toHaveValue("en");
  await expect(page.getByLabel("Theme")).toHaveValue("classic");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByLabel("Wallpaper")).toHaveValue("dusk");
  await expect(page.getByLabel("Keyboard sounds")).toBeChecked();
  const settings = page.locator('[data-window="settings"]');
  const box = (await settings.locator(".window-titlebar").boundingBox())!;
  await page.mouse.move(box.x + 85, box.y + 13);
  await page.mouse.down();
  await page.mouse.move(20, 40, { steps: 4 });
  await page.mouse.up();
  expect((await settings.boundingBox())!.x).toBeGreaterThanOrEqual(10);
  await settings
    .getByRole("button", { name: "Minimize Settings.exe", exact: true })
    .click();
  await expect(settings).toBeHidden();
  await page.getByRole("button", { name: "Open Settings.exe" }).click();
  await expect(settings).toBeVisible();
  await page.locator(".window-titlebar").first().click({ button: "right" });
  await expect(page.locator(".context-menu")).toBeVisible();
  await page
    .locator(".context-menu")
    .getByRole("button", { name: "Arrange windows" })
    .click();
  await expect(page.locator(".context-menu")).toHaveCount(0);
  await page.screenshot({
    path: "test-results/social-settings.png",
    fullPage: true,
  });
  await backWorld(page);
  await page.getByRole("button", { name: "Sign Out", exact: true }).click();
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await page.getByRole("button", { name: "Forgot your password?" }).click();
  await expect(page.locator(".account-app")).toContainText("no email is sent");
  await page.getByRole("button", { name: "Back to sign in" }).click();
  await page.getByLabel("Email or username").fill(name + "@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Social-password42");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator('[data-window="rooms"]')).toBeVisible();
  expect(errors).toEqual([]);
});
test("mobile menu, private lobby and avatar customization", async ({
  browser,
}) => {
  const c = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await c.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator(".desktop-wallpaper")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.screenshot({
    path: "test-results/social-mobile-main.png",
    fullPage: true,
  });
  await guest(page, "Mobile" + Date.now().toString(36));
  await expect(page.locator(".party-lobby")).toBeVisible();
  await page.locator(".start-button").click();
  await page
    .locator(".start-menu")
    .getByRole("button", { name: "Avatar.exe", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Твой персонаж" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Цвет #65d7c3" }).click();
  await expect(page.getByRole("button", { name: "Цвет #65d7c3" })).toHaveClass(
    "selected",
  );
  expect(
    (await page.locator('[data-window="character"]').boundingBox())!.width,
  ).toBe(390);
  await page.screenshot({
    path: "test-results/social-mobile-os.png",
    fullPage: true,
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  expect(errors).toEqual([]);
  await c.close();
});

test("quiet wallpaper and original sounds obey mute and keyboard preferences", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const audio = AudioContext.prototype.createOscillator;
    (window as any).playedNotes = 0;
    AudioContext.prototype.createOscillator = function () {
      (window as any).playedNotes++;
      return audio.call(this);
    };
  });
  await page.goto("/");
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("Wallpaper", { exact: true }).selectOption("plain");
  await expect(page.locator("html")).toHaveAttribute("data-wallpaper", "plain");
  expect(
    await page
      .locator(".os-desktop")
      .evaluate((el) => getComputedStyle(el, "::before").content),
  ).toBe("none");
  await page.getByLabel("Sound preview", { exact: true }).selectOption("join");
  const before = await page.evaluate(() => (window as any).playedNotes);
  await page.getByRole("button", { name: "Прослушать", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => (window as any).playedNotes))
    .toBeGreaterThan(before);
  await page.getByLabel("Enable sound", { exact: true }).uncheck();
  const muted = await page.evaluate(() => (window as any).playedNotes);
  await page.getByLabel("Theme", { exact: true }).selectOption("classic");
  await expect(
    page.getByRole("button", { name: "Прослушать", exact: true }),
  ).toBeDisabled();
  expect(await page.evaluate(() => (window as any).playedNotes)).toBe(muted);
  await page.getByLabel("Enable sound", { exact: true }).check();
  await page.getByLabel("Keyboard sounds", { exact: true }).check();
  await backWorld(page);
  await page.getByRole("button", { name: "Create Room", exact: true }).click();
  const typing = await page.evaluate(() => (window as any).playedNotes);
  await page
    .getByLabel("Guest username")
    .pressSequentially("SoundGuest", { delay: 90 });
  await expect
    .poll(() => page.evaluate(() => (window as any).playedNotes))
    .toBeGreaterThan(typing);
  await backWorld(page);
  await page.screenshot({
    path: "test-results/social-clean-menu.png",
    fullPage: true,
  });
});

test("email confirmation UI uses one real server code, rejects wrong input and persists verification", async ({
  page,
}) => {
  const { buildApp } = await import("../../server/src/app.js");
  const letters: { to: string; code: string }[] = [];
  const ctx = await buildApp({
    dbPath: ":memory:",
    origin: "http://localhost:3101",
    emailSecret: "b".repeat(64),
    mailer: {
      available: true,
      async sendVerification(letter) {
        letters.push(letter);
      },
    },
  });
  await ctx.app.listen({ host: "127.0.0.1", port: 3101 });
  try {
    await page.goto("http://localhost:3101/");
    await page
      .getByRole("button", { name: "Регистрация", exact: true })
      .click();
    const name = "Mail" + Date.now().toString(36);
    await page.getByLabel("Username", { exact: true }).fill(name);
    await page
      .getByLabel("Email", { exact: true })
      .fill(name + "@example.test");
    await page
      .getByLabel("Password", { exact: true })
      .fill("Verification12345");
    await page
      .getByLabel("Confirm Password", { exact: true })
      .fill("Verification12345");
    await page
      .getByRole("button", { name: "Создать аккаунт", exact: true })
      .click();
    await expect(page.getByLabel("Verification code")).toBeVisible();
    await expect.poll(() => letters.length).toBe(1);
    await expect(page.locator(".email-verification")).toContainText(
      "Код отправлен",
    );
    const wrong = letters[0].code === "000000" ? "111111" : "000000";
    await page.getByLabel("Verification code").fill(wrong);
    await page
      .getByRole("button", { name: "Подтвердить", exact: true })
      .click();
    await expect(
      page.locator(".email-verification [role=alert]"),
    ).toContainText("Код неверный");
    await page.getByLabel("Verification code").fill(letters[0].code);
    await page
      .getByRole("button", { name: "Подтвердить", exact: true })
      .click();
    await expect(page.locator(".email-verification")).toContainText(
      "Почта подтверждена",
    );
    await page.screenshot({
      path: "test-results/social-email-verified.png",
      fullPage: true,
    });
    await page.getByRole("button", { name: "Продолжить", exact: true }).click();
    await backWorld(page);
    await page.reload();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(page.locator(".email-verification")).toContainText(
      "Почта подтверждена",
    );
    assertEmailVerified();
    function assertEmailVerified() {
      expect(
        ctx.db
          .prepare("SELECT email_verified FROM users WHERE name=?")
          .get(name)?.email_verified,
      ).toBe(1);
    }
  } finally {
    ctx.io.disconnectSockets(true);
    await page.close().catch(() => {});
    await ctx.app.close();
  }
});
