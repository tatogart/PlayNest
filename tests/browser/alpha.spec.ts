import { test, expect, type Page } from "@playwright/test";
async function guest(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Create Room", exact: true }).click();
  await page.getByLabel("Guest username").fill(name);
  await page
    .locator(".rooms-app form")
    .getByRole("button", { name: "Создать комнату", exact: true })
    .click();
  await expect(page.locator(".world-room-tools")).toBeVisible();
}
async function openPlay(page: Page) {
  await page
    .locator(".world-room-tools")
    .getByRole("button", { name: "Play.exe", exact: true })
    .click();
  await expect(page.locator(".party-lobby")).toBeVisible();
}
async function backWorld(page: Page) {
  await page.locator(".back-world").click();
}
test("world-first private multiplayer: Draw, Quiz, Meeting, room chat, computers and shared spaces", async ({
  browser,
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const suffix = Date.now().toString(36);
  await page.goto("/");
  await expect(page.locator(".title-menu")).toBeVisible();
  await expect(page.locator(".social-world canvas")).toBeVisible();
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
  await expect(page.locator(".world-topbar")).toContainText("Retro Office");
  const c = await browser.newContext();
  const friend = await c.newPage();
  friend.on("pageerror", (e) => errors.push(e.message));
  await friend.goto("/room/" + code);
  await friend.getByLabel("Guest username").fill("Friend" + suffix);
  await friend
    .locator(".rooms-app form")
    .getByRole("button", { name: "Присоединиться", exact: true })
    .click();
  await expect(friend.locator(".world-room-tools")).toBeVisible({
    timeout: 15000,
  });
  await page.keyboard.press("KeyE");
  await expect(page.locator(".social-os")).toBeVisible();
  await expect(page.locator('[data-window="activities"]')).toBeVisible();
  await backWorld(page);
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
  await page.screenshot({
    path: "test-results/social-lobby.png",
    fullPage: true,
  });
  await backWorld(page);
  await backWorld(friend);
  await expect(
    friend.locator(".nametag").filter({ hasText: "Host" + suffix }),
  ).toBeVisible();
  const label = friend.locator(".nametag").filter({ hasText: "Host" + suffix });
  const x = (await label.boundingBox())!.x;
  await page.keyboard.down("KeyD");
  await page.waitForTimeout(600);
  await page.keyboard.up("KeyD");
  await expect
    .poll(async () => Math.abs((await label.boundingBox())!.x - x))
    .toBeGreaterThan(1);
  await page.screenshot({
    path: "test-results/social-world.png",
    fullPage: true,
  });
  await page
    .locator(".world-room-tools")
    .getByRole("button", { name: "Выйти из комнаты" })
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
  await page.getByLabel("Graphics", { exact: true }).selectOption("low");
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
  await expect(page.getByLabel("Graphics")).toHaveValue("low");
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
test("mobile world, private room, OS applications and synchronized avatar controls", async ({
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
  await expect(page.locator(".social-world canvas")).toBeVisible();
  await page.screenshot({
    path: "test-results/social-mobile-main.png",
    fullPage: true,
  });
  await guest(page, "Mobile" + Date.now().toString(36));
  await expect(page.getByLabel("Джойстик движения")).toBeVisible();
  await page
    .locator(".world-topbar")
    .getByRole("button", { name: "PlayNest OS" })
    .click();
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

test("all five spaces render; nearby secret opens a working game terminal", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await guest(page, "Explorer" + Date.now().toString(36));
  const self = page.locator('.nametag[data-self="true"]');
  await expect(self).toBeVisible();
  await page
    .locator(".social-world canvas")
    .click({ position: { x: 650, y: 530 } });
  await page.keyboard.down("KeyA");
  await expect
    .poll(async () => Number(await self.getAttribute("data-world-x")))
    .toBeLessThan(-6.5);
  await page.keyboard.up("KeyA");
  await page.keyboard.down("KeyW");
  await expect
    .poll(async () => Number(await self.getAttribute("data-world-z")))
    .toBeLessThan(-4.5);
  await page.keyboard.up("KeyW");
  await expect(
    page.getByRole("button", { name: "Interact", exact: true }),
  ).toContainText("Неизвестный терминал");
  await page.getByRole("button", { name: "Interact", exact: true }).click();
  await expect(page.locator('[data-window="terminal"]')).toBeVisible();
  await page.getByLabel("Terminal command").fill("status");
  await page.getByRole("button", { name: "Run command" }).click();
  await expect(page.locator(".secret-terminal pre")).toContainText("ONLINE");
  await backWorld(page);
  for (const [map, title] of [
    ["club", "Computer Club"],
    ["apartment", "Cozy Apartment"],
    ["chill", "Chill Room"],
    ["studio", "Game Studio"],
  ]) {
    // Room creation/leave are capped at two actions per second. A fast CI
    // renderer can tour the maps faster than a player and hit that limit.
    await page.waitForTimeout(1100);
    await page
      .locator(".world-room-tools")
      .getByRole("button", { name: "Выйти из комнаты" })
      .click();
    await expect(page.locator(".title-menu")).toBeVisible();
    await page
      .getByRole("button", { name: "Create Room", exact: true })
      .click();
    await page.getByLabel("Space", { exact: true }).selectOption(map);
    await page
      .locator(".rooms-app form")
      .getByRole("button", { name: "Создать комнату", exact: true })
      .click();
    await expect(page.locator(".world-topbar")).toContainText(title);
    await expect(page.locator(".social-world canvas")).toBeVisible();
  }
  await page.screenshot({
    path: "test-results/social-studio.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
