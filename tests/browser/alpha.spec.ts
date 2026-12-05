import { test, expect } from "@playwright/test";
async function newGuest(page: import("@playwright/test").Page, name: string) {
  await page.goto("/");
  await page.getByLabel("Никнейм гостя").fill(name);
  await page.locator(".create-main").click();
  await expect(page.locator(".party-lobby")).toBeVisible();
}
test("Retro Party: two browsers finish Draw and Quiz, preserve 3D, chat and room controls", async ({
  browser,
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const suffix = Date.now().toString(36);
  await page.goto("/");
  await expect(page.locator(".welcome-logo h1")).toBeVisible();
  await expect(page.locator(".os-boot")).toHaveCount(0);
  await page.screenshot({
    path: "test-results/retro-desktop.png",
    fullPage: true,
  });
  await page.getByLabel("Никнейм гостя").fill("Host" + suffix);
  await page.locator(".create-main").click();
  await expect(page.locator(".party-lobby")).toBeVisible();
  const code = page.url().split("/").pop()!;
  const other = await browser.newContext();
  const friend = await other.newPage();
  friend.on("pageerror", (e) => errors.push(e.message));
  await friend.goto("/room/" + code);
  await friend.getByLabel("Никнейм гостя").fill("Friend" + suffix);
  await friend.getByRole("button", { name: "Присоединиться" }).click();
  await expect(friend.locator(".party-lobby")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Начать игру" }),
  ).toBeDisabled();
  await page.getByLabel("Количество раундов").selectOption("2");
  await expect(friend.getByLabel("Количество раундов")).toHaveValue("2");
  await friend
    .getByRole("button", { name: "Я готов к игре", exact: true })
    .click();
  await expect(page.getByRole("button", { name: "Начать игру" })).toBeEnabled();
  await page.screenshot({
    path: "test-results/retro-lobby.png",
    fullPage: true,
  });
  await friend
    .getByLabel("Сообщение в комнату")
    .fill("Привет, пиксельная компания!");
  await friend.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(
    page.getByText("Привет, пиксельная компания!", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Начать игру" }).click();
  await expect(page.getByTestId("secret-word")).toBeVisible();
  await expect(friend.getByTestId("secret-word")).toHaveCount(0);
  const secret = await page.getByTestId("secret-word").innerText();
  const blank = await friend
    .locator(".draw-canvas")
    .evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const canvas = page.getByLabel("Холст PlayDraw");
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + 90, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(() =>
      friend
        .locator(".draw-canvas")
        .evaluate((c: HTMLCanvasElement) => c.toDataURL()),
    )
    .not.toBe(blank);
  await page.screenshot({
    path: "test-results/retro-draw.png",
    fullPage: true,
  });
  await friend.getByLabel("Сообщение в комнату").fill(secret);
  await friend.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(
    friend.getByText("✨ Вы угадали!", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".game-heading .chip")).toHaveText("Раунд 2 / 2");
  const word = await friend.getByTestId("secret-word").innerText();
  await page.getByLabel("Сообщение в комнату").fill(word);
  await page.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Отличная игра!" }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/retro-results.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Вернуться в лобби" }).click();
  await expect(friend.locator(".party-lobby")).toBeVisible();
  await page.getByRole("button", { name: "Выбрать PlayQuiz" }).click();
  await page.getByLabel("Количество раундов").selectOption("3");
  await expect(friend.getByLabel("Количество раундов")).toHaveValue("3");
  await friend
    .getByRole("button", { name: "Я готов к игре", exact: true })
    .click();
  await expect(page.getByRole("button", { name: "Начать игру" })).toBeEnabled();
  await page.getByRole("button", { name: "Начать игру" }).click();
  for (let round = 1; round <= 3; round++) {
    await expect(page.locator(".game-heading .chip")).toHaveText(
      `Раунд ${round} / 3`,
    );
    await expect(friend.locator(".game-heading .chip")).toHaveText(
      `Раунд ${round} / 3`,
    );
    await friend.locator(".quiz-answers button").first().click();
    await page.locator(".quiz-answers button").first().click();
    if (round === 1)
      await friend.screenshot({
        path: "test-results/retro-quiz.png",
        fullPage: true,
      });
  }
  await expect(
    page.getByRole("heading", { name: "Отличная игра!" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Вернуться в лобби" }).click();
  await page.locator(".house-details summary").click();
  await friend.locator(".house-details summary").click();
  await expect(page.locator(".world-canvas canvas")).toBeVisible();
  await expect(friend.locator(".world-canvas canvas")).toBeVisible();
  const label = friend.locator(".nametag").filter({ hasText: "Host" + suffix });
  await expect(label).toBeVisible();
  const before = (await label.boundingBox())!.x;
  await page.locator(".world-caption").click({ force: true });
  await page.keyboard.down("KeyD");
  await page.waitForTimeout(600);
  await page.keyboard.up("KeyD");
  await expect
    .poll(async () => Math.abs((await label.boundingBox())!.x - before))
    .toBeGreaterThan(1);
  await page.getByRole("button", { name: "Управление комнатой" }).click();
  await page.getByRole("button", { name: "Закрыть комнату для всех" }).click();
  await expect(page.locator(".welcome-logo")).toBeVisible();
  await expect(friend.locator(".welcome-logo")).toBeVisible();
  await other.close();
  expect(errors).toEqual([]);
});
test("OS windows drag within screen, persist, minimize, close and switch; preferences and start menu work", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator('[data-window="welcome"]')).toBeVisible();
  await page.getByRole("button", { name: "Новости", exact: true }).click();
  const news = page.locator('[data-window="news"]');
  await expect(news).toBeVisible();
  const title = news.locator(".window-titlebar");
  const b = (await title.boundingBox())!;
  await page.mouse.move(b.x + 80, b.y + 12);
  await page.mouse.down();
  await page.mouse.move(40, 40, { steps: 6 });
  await page.mouse.up();
  const box = (await news.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(10);
  expect(box.y).toBeGreaterThanOrEqual(45);
  const saved = { x: box.x, y: box.y };
  await page
    .getByRole("button", { name: "Свернуть PlayNest — что нового?" })
    .click();
  await expect(news).toBeHidden();
  await page
    .getByRole("button", { name: "Открыть PlayNest — что нового?" })
    .click();
  await expect(news).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Открыть PlayNest — что нового?" })
    .click();
  expect((await news.boundingBox())!.x).toBe(saved.x);
  expect((await news.boundingBox())!.y).toBe(saved.y);
  await page
    .getByRole("button", { name: "Закрыть PlayNest — что нового?" })
    .click();
  await expect(news).toHaveCount(0);
  await page.getByRole("button", { name: "Настройки", exact: true }).click();
  await expect(page.locator('[data-window="settings"]')).toBeVisible();
  await page.getByLabel("Тема PlayNest OS").selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Мятные окна" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-accent", "mint");
  await page.getByRole("button", { name: "Обои Клетка", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-wallpaper", "grid");
  await page.getByLabel("Включить звуки PlayNest").uncheck();
  await page.getByLabel("Громкость звука", { exact: true }).fill("20");
  await page.reload();
  await page.getByRole("button", { name: "Открыть Панель управления" }).click();
  await expect(page.getByLabel("Включить звуки PlayNest")).not.toBeChecked();
  await expect(page.getByLabel("Громкость звука", { exact: true })).toHaveValue(
    "20",
  );
  await page.getByRole("button", { name: "PlayNest", exact: true }).click();
  await expect(page.locator(".start-menu")).toBeVisible();
  await page
    .locator(".start-menu")
    .getByRole("button", { name: "Мини-игры" })
    .click();
  await expect(page.locator('[data-window="activities"]')).toBeVisible();
  await expect(page.locator('.os-boot')).toHaveCount(0);
  await page.screenshot({
    path: "test-results/retro-dark-windows.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
test("mobile fullscreen OS, guest lobby, character, sound and touch controls", async ({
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
  await expect(page.locator(".welcome-logo")).toBeVisible();
  await expect(page.locator(".os-boot")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.screenshot({
    path: "test-results/retro-mobile.png",
    fullPage: true,
  });
  await page
    .getByLabel("Никнейм гостя")
    .fill("Mobile" + Date.now().toString(36));
  await page.locator(".create-main").click();
  await expect(page.locator(".party-lobby")).toBeVisible();
  await page.screenshot({
    path: "test-results/retro-mobile-lobby.png",
    fullPage: true,
  });
  const bounds = (await page.locator('[data-window="room"]').boundingBox())!;
  expect(bounds.width).toBe(390);
  await page.locator(".house-details summary").click();
  await expect(page.getByLabel("Джойстик движения")).toBeVisible();
  await page
    .getByRole("button", { name: "Настройки звука", exact: true })
    .click();
  await expect(page.locator(".sound-tray")).toBeVisible();
  await page
    .locator(".sound-tray")
    .getByRole("button", { name: "Выключить звуки" })
    .click();
  await page
    .getByRole("button", { name: "Настройки звука", exact: true })
    .click();
  await page.getByRole("button", { name: "PlayNest", exact: true }).click();
  await page
    .locator(".start-menu")
    .getByRole("button", { name: "Персонаж" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Твой персонаж" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Цвет #65d7c3" }).click();
  await expect(page.getByRole("button", { name: "Цвет #65d7c3" })).toHaveClass(
    "selected",
  );
  await page.getByRole("button", { name: "Открыть Комната друзей" }).click();
  await expect(page.locator(".party-lobby")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  expect(errors).toEqual([]);
  await c.close();
});
