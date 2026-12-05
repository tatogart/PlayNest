import { test, expect } from "@playwright/test";
test("friends join the house, chat, draw, quiz and return; mobile layout", async ({
  browser,
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const suffix = Date.now().toString(36);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Привет/ })).toBeVisible();
  await page.screenshot({
    path: "test-results/home-desktop.png",
    fullPage: true,
  });
  await page
    .locator(".hero-actions")
    .getByRole("button", { name: "Создать комнату", exact: true })
    .click();
  await page.getByLabel("Никнейм", { exact: true }).fill("Host" + suffix);
  await page.getByRole("button", { name: "Войти гостем" }).click();
  await expect(
    page.getByRole("dialog", { name: "Соберём друзей?" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Создать комнату", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("heading", { name: "Уютный вечер" }),
  ).toBeVisible();
  await expect(page.locator("canvas")).toBeVisible();
  const code = page.url().split("/").pop()!;
  const friendContext = await browser.newContext();
  const friend = await friendContext.newPage();
  friend.on("pageerror", (e) => errors.push(e.message));
  await friend.goto("/room/" + code);
  await friend.getByRole("button", { name: "Войти", exact: true }).click();
  await friend.getByLabel("Никнейм", { exact: true }).fill("Friend" + suffix);
  await friend.getByRole("button", { name: "Войти гостем" }).click();
  await expect(
    friend.getByRole("heading", { name: "Уютный вечер" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Friend" + suffix, exact: true }),
  ).toBeVisible();
  await friend
    .getByLabel("Сообщение в комнату")
    .fill("Привет из другого браузера!");
  await friend.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(
    page.getByText("Привет из другого браузера!", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "PlayDraw", exact: true }).click();
  await expect(page.getByTestId("secret-word")).toBeVisible();
  await expect(friend.getByTestId("secret-word")).toHaveCount(0);
  const secret = await page.getByTestId("secret-word").innerText();
  const blank = await friend
    .locator(".draw-canvas")
    .evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const canvas = page.getByLabel("Холст PlayDraw");
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 100, box.y + 100, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(async () =>
      friend
        .locator(".draw-canvas")
        .evaluate((c: HTMLCanvasElement) => c.toDataURL()),
    )
    .not.toBe(blank);
  await friend.getByLabel("Сообщение в комнату").fill(secret);
  await friend.getByRole("button", { name: "Отправить", exact: true }).click();
  await expect(
    friend.getByText("✨ Вы угадали!", { exact: true }),
  ).toBeVisible();
  // Finish every draw round through independent browser UIs.
  for (let round = 2; round <= 4; round++) {
    await expect(page.locator(".game-heading .chip")).toHaveText(
      `Раунд ${round} / 4`,
    );
    const drawing = round % 2 === 0 ? friend : page;
    const guessing = round % 2 === 0 ? page : friend;
    const word = await drawing.getByTestId("secret-word").innerText();
    await expect(guessing.getByTestId("secret-word")).toHaveCount(0);
    await guessing.getByLabel("Сообщение в комнату").fill(word);
    await guessing
      .getByRole("button", { name: "Отправить", exact: true })
      .click();
    await expect(
      guessing.getByText("✨ Вы угадали!", { exact: true }),
    ).toBeVisible();
  }
  await expect(
    page.getByRole("heading", { name: "Отличная игра!" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Вернуться в дом" }).click();
  await expect(friend.locator(".world-canvas canvas")).toBeVisible();
  // Movement rendered in the peer browser follows the host's server input.
  const peerName = friend
    .locator(".nametag")
    .filter({ hasText: "Host" + suffix });
  await expect(peerName).toBeVisible();
  const before = (await peerName.boundingBox())!.x;
  await page.locator(".world-caption").click({ force: true });
  await page.keyboard.down("KeyD");
  await page.waitForTimeout(600);
  await page.keyboard.up("KeyD");
  await expect
    .poll(async () => Math.abs((await peerName.boundingBox())!.x - before))
    .toBeGreaterThan(1);
  await page.screenshot({
    path: "test-results/house-two-players.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "PlayQuiz", exact: true }).click();
  for (let round = 1; round <= 5; round++) {
    await expect(page.locator(".game-heading .chip")).toHaveText(
      `Раунд ${round} / 5`,
    );
    await expect(friend.locator(".game-heading .chip")).toHaveText(
      `Раунд ${round} / 5`,
    );
    await friend.locator(".quiz-answers button").first().click();
    await expect(
      friend.getByText("Ответ принят. Ждём остальных…"),
    ).toBeVisible();
    await page.locator(".quiz-answers button").first().click();
    if (round === 1)
      await friend.screenshot({
        path: "test-results/quiz.png",
        fullPage: true,
      });
  }
  await expect(
    page.getByRole("heading", { name: "Отличная игра!" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Вернуться в дом" }).click();
  await expect(friend.locator(".world-canvas canvas")).toBeVisible();
  await page.getByRole("button", { name: "Управление комнатой" }).click();
  await page.getByRole("button", { name: "Закрыть комнату для всех" }).click();
  await expect(page.getByRole("heading", { name: /Привет/ })).toBeVisible();
  await expect(friend.getByRole("heading", { name: /Привет/ })).toBeVisible();
  await friendContext.close();
  expect(errors).toEqual([]);
});
test("mobile guest flow and responsive layout", async ({ browser }) => {
  const c = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const p = await c.newPage();
  await p.goto("/");
  await expect(p.getByRole("heading", { name: /Привет/ })).toBeVisible();
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await p.screenshot({ path: "test-results/home-mobile.png", fullPage: true });
  await p
    .locator(".hero-actions")
    .getByRole("button", { name: "Создать комнату", exact: true })
    .click();
  await p
    .getByLabel("Никнейм", { exact: true })
    .fill("Mobile" + Date.now().toString(36));
  await p.getByRole("button", { name: "Войти гостем" }).click();
  await expect(
    p.getByRole("dialog", { name: "Соберём друзей?" }),
  ).toBeVisible();
  await p
    .getByRole("button", { name: "Создать комнату", exact: true })
    .last()
    .click();
  await expect(p.getByRole("heading", { name: "Уютный вечер" })).toBeVisible();
  await expect(p.getByLabel("Джойстик движения")).toBeVisible();
  const joy = await p.getByLabel("Джойстик движения").boundingBox();
  await p.mouse.move(joy!.x + 80, joy!.y + 50);
  await p.mouse.down();
  await p.waitForTimeout(300);
  await p.mouse.up();
  await p.screenshot({ path: "test-results/room-mobile.png", fullPage: true });
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await c.close();
});
