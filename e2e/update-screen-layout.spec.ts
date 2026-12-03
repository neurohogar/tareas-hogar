import { expect, test, type Locator, type Page } from "@playwright/test";
import { screenName, reloadStopped } from "./screen-support";
import {
  advance,
  cleanEmulators,
  complete,
  create,
  goA,
  menuButton,
  openMenu,
  openTask,
  row,
  withClock,
} from "./support";
import {
  PHONE,
  WIDE,
  freezeAtHour,
  installedApp,
  isSamePage,
  markPage,
  noticeShown,
  notCovered,
  restarted,
  undoNotice,
  updateButton,
  updateIcon,
  versionNotice,
  type App,
} from "./update-support";
import { filesOf, versionOf } from "./versions-support";

// qa/update-screen.md, Flow 8: the notice «Hay una versión nueva», alone and stacked above the undo notice.
test.use({ serviceWorkers: "allow" });

test.beforeEach(async () => {
  await cleanEmulators();
});

/** The checkbox of the row whose title is exactly `title` (T1 is not T10). */
const completeExact = (page: Page, title: string) => page.getByRole("checkbox", { name: `Completar ${title}`, exact: true }).click();
/** Stops the simulated clock where it is. */
async function pauseNow(page: Page) {
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(new Date(now + 500));
}
const plus = (page: Page) => page.getByRole("button", { name: "+" });
const box = async (l: Locator) => (await l.boundingBox())!;
const rescheduled = (page: Page) => page.getByRole("status").filter({ hasText: "Tareas reprogramadas" });

/** Waits for the ResizeObserver that publishes the reserved height, scrolls to the end and checks the last element. */
async function lastIsNotCovered(page: Page, last: Locator, notices: Locator[]) {
  await page.waitForTimeout(300);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.clock.runFor(100);
  const b = await box(last);
  expect(b.y + b.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  for (const n of notices) {
    const nb = await box(n);
    expect(b.y + b.height, "the last row is behind a notice").toBeLessThanOrEqual(nb.y + 0.5);
  }
  expect(await notCovered(last)).toBe(true);
}

async function twelveTasks(page: Page) {
  for (let i = 1; i <= 12; i++) await create(page, { title: `T${i}`, kind: "No se repite" });
  await expect(row(page, "T12")).toBeVisible();
}

/** The two notices stacked: both visible, not overlapping, the version one above, the undo one in its place. */
async function stacked(page: Page, lower: Locator, atBottom: number) {
  const [up, down] = [await box(versionNotice(page)), await box(lower)];
  expect(up.y + up.height).toBeLessThanOrEqual(down.y);
  expect(down.y - (up.y + up.height)).toBeLessThanOrEqual(24);
  expect(Math.abs(down.y + down.height - atBottom)).toBeLessThanOrEqual(2);
  expect(await notCovered(updateButton(page))).toBe(true);
  expect(await notCovered(lower)).toBe(true);
  expect(Math.abs(up.width - down.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(up.x - down.x)).toBeLessThanOrEqual(1);
}

for (const [name, viewport] of [["Phone", PHONE], ["Wide", WIDE]] as const) {
  test(`Flow 8 steps 1 to 3 (${name}): alone beside +, then stacked above the undo notice`, async ({ browser }) => {
    test.setTimeout(200_000);
    const app = await installedApp(browser, { viewport });
    try {
      const { page } = app;
      await noticeShown(app);
      // Step 1: at the bottom edge, beside +, which it does not cover.
      const alone = await box(versionNotice(page));
      const p = await box(plus(page));
      expect(alone.x + alone.width).toBeLessThanOrEqual(p.x);
      expect(await notCovered(plus(page))).toBe(true);
      expect(await notCovered(updateButton(page))).toBe(true);
      // Step 2: twelve tasks, the last row is not covered.
      await twelveTasks(page);
      await lastIsNotCovered(page, row(page, "T12"), [versionNotice(page)]);
      expect(await notCovered(row(page, "T12"))).toBe(true);
      // Step 3: the undo notice appears at the bottom edge and the version notice moves right above it.
      await freezeAtHour(page);
      await page.evaluate(() => window.scrollTo(0, 0));
      await completeExact(page, "T1");
      await withClock(page, () => expect(undoNotice(page)).toBeVisible());
      await page.waitForTimeout(300);
      await stacked(page, undoNotice(page), viewport.height - 20);
      await lastIsNotCovered(page, row(page, "T12"), [versionNotice(page), undoNotice(page)]);
      await page.clock.runFor(5200);
      await expect(undoNotice(page)).toHaveCount(0);
      await page.waitForTimeout(300);
      const back = await box(versionNotice(page));
      expect(Math.abs(back.y - alone.y)).toBeLessThanOrEqual(2);
      await lastIsNotCovered(page, row(page, "T12"), [versionNotice(page)]);
    } finally {
      await app.close();
    }
  });
}

async function overdueRegar(app: App) {
  await create(app.page, { title: "Regar", kind: "Intervalo", every: "1", unit: "días" });
  await complete(app.page, "Regar");
  await advance(app.page, "2026-07-18T08:00:00");
  await expect(row(app.page, "Regar").getByText(/^Tocaba /)).toBeVisible();
}

test("Flow 8 step 4: the same stacking with the notice of Tareas reprogramadas, and it goes back down", async ({ browser }) => {
  test.setTimeout(200_000);
  const app = await installedApp(browser, { task: false });
  try {
    const { page } = app;
    await overdueRegar(app);
    await noticeShown(app);
    const alone = await box(versionNotice(page));
    await openMenu(page);
    await page.getByRole("menuitem", { name: "Reprogramar vencidas" }).click();
    await pauseNow(page);
    await page.getByRole("dialog", { name: "Reprogramar vencidas" }).getByRole("button", { name: "Reprogramar", exact: true }).click();
    await withClock(page, () => expect(rescheduled(page)).toBeVisible());
    await page.waitForTimeout(300);
    await stacked(page, rescheduled(page), PHONE.height - 20);
    await page.clock.runFor(5200);
    await expect(rescheduled(page)).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(Math.abs((await box(versionNotice(page))).y - alone.y)).toBeLessThanOrEqual(2);
  } finally {
    await app.close();
  }
});

test("Flow 8 step 5: the Historial with the two notices: the last entry is not covered, the notice is the same", async ({ browser }) => {
  test.setTimeout(200_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await noticeShown(app);
    const alone = await box(versionNotice(page));
    await twelveTasks(page);
    await freezeAtHour(page);
    for (let i = 1; i <= 12; i++) await completeExact(page, `T${i}`);
    await withClock(page, () => expect(undoNotice(page)).toBeVisible());
    await goA(page, "Historial");
    await page.waitForTimeout(300);
    await expect(versionNotice(page)).toBeVisible();
    await lastIsNotCovered(page, page.getByRole("listitem").last(), [versionNotice(page), undoNotice(page)]);
    await page.clock.runFor(5200);
    await page.waitForTimeout(300);
    const same = await box(versionNotice(page));
    expect(Math.abs(same.x - alone.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(same.width - alone.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(same.y - alone.y)).toBeLessThanOrEqual(2);
  } finally {
    await app.close();
  }
});

test("Flow 8 step 6: the reserved space follows the real height of what is shown", async ({ browser }) => {
  test.setTimeout(200_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await noticeShown(app);
    await twelveTasks(page);
    // One line only: no more space than needed (the last row ends close above the notice).
    await page.waitForTimeout(300);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const last = await box(row(page, "T12"));
    const one = await box(versionNotice(page));
    expect(one.y - (last.y + last.height)).toBeGreaterThanOrEqual(0);
    expect(one.y - (last.y + last.height)).toBeLessThan(one.height * 2);
    // A long title: the undo notice has two lines and the last row is still not covered.
    await create(page, { title: "Sacar la basura del patio de atrás y llevarla a la esquina de la calle", kind: "No se repite" });
    await freezeAtHour(page);
    await complete(page, "Sacar la basura");
    await withClock(page, () => expect(undoNotice(page)).toBeVisible());
    await page.waitForTimeout(300);
    const undoBox = await box(undoNotice(page));
    expect(undoBox.height).toBeGreaterThan(60);
    await lastIsNotCovered(page, row(page, "T12"), [versionNotice(page), undoNotice(page)]);
  } finally {
    await app.close();
  }
});

test("Flow 8 step 7: over the panel the notices are above Guardar and cover neither the header nor the tabs", async ({ browser }) => {
  test.setTimeout(200_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await noticeShown(app);
    await create(page, { title: "Otra", kind: "No se repite" });
    await freezeAtHour(page);
    const check = async (notices: Locator[]) => {
      await page.waitForTimeout(300);
      const save = page.getByRole("button", { name: "Guardar" });
      const saveBox = await box(save);
      for (const n of notices) {
        const nb = await box(n);
        expect(nb.y + nb.height).toBeLessThanOrEqual(saveBox.y + 0.5);
        expect(await notCovered(n)).toBe(true);
      }
      expect(await notCovered(save)).toBe(true);
      expect(await notCovered(page.getByRole("heading", { name: "Editar tarea" }))).toBe(true);
      for (const tab of await page.getByRole("tab").all()) expect(await notCovered(tab)).toBe(true);
      // The end of each tab's content is not covered by the notices.
      for (const tab of await page.getByRole("tab").all()) {
        await tab.click();
        const content = page.getByRole("tabpanel").locator("> *").last();
        await content.scrollIntoViewIfNeeded();
        const cb = await box(content);
        for (const n of notices) expect(cb.y + cb.height).toBeLessThanOrEqual((await box(n)).y + 0.5);
      }
    };
    await openTask(page, "Regar");
    await check([versionNotice(page)]);
    await page.getByRole("button", { name: "Cerrar" }).click();
    // With the undo notice still in its 5 seconds, before opening the panel.
    await complete(page, "Otra");
    await withClock(page, () => expect(undoNotice(page)).toBeVisible());
    await openTask(page, "Regar");
    await page.clock.setSystemTime(new Date("2026-07-15T08:00:00"));
    await check([versionNotice(page), undoNotice(page)]);
    const [up, down] = [await box(versionNotice(page)), await box(undoNotice(page))];
    expect(up.y + up.height).toBeLessThanOrEqual(down.y);
  } finally {
    await app.close();
  }
});

test("Flow 8 step 8: with the keyboard open the notices are above it, the version one above the undo one", async ({ browser }) => {
  test.setTimeout(200_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await noticeShown(app);
    await create(page, { title: "Otra", kind: "No se repite" });
    await freezeAtHour(page);
    await complete(page, "Otra");
    await withClock(page, () => expect(undoNotice(page)).toBeVisible());
    await openTask(page, "Regar");
    await page.getByRole("textbox", { name: "Título" }).click();
    await page.setViewportSize({ width: 390, height: 300 });
    await page.waitForTimeout(400);
    await expect(page.getByRole("button", { name: "Guardar" })).toBeHidden();
    const [up, down] = [await box(versionNotice(page)), await box(undoNotice(page))];
    expect(up.y + up.height).toBeLessThanOrEqual(down.y);
    expect(down.y + down.height).toBeLessThanOrEqual(300);
    expect(await notCovered(versionNotice(page))).toBe(true);
  } finally {
    await app.close();
  }
});

test("Flow 8 step 9: Actualizar with unsaved changes asks the browser first; cancel changes nothing, accept restarts", async ({ browser }) => {
  test.setTimeout(200_000);
  const app = await installedApp(browser, { change: "set", percent: 0 });
  try {
    const { page } = app;
    const names = () => page.evaluate(() => caches.keys().then((k) => k.filter((c) => c !== "tareas-hogar-fuentes").sort()));
    const oldCache = `tareas-hogar-${versionOf(app.old)}`;
    const newCache = `tareas-hogar-${versionOf(app.fresh)}`;
    app.control.hold(["/fuentes/noto-color-emoji-emoji-400-normal.woff2"]);
    app.publish();
    await page.reload();
    await expect(updateIcon(page)).toBeVisible();
    await page.getByRole("button", { name: "Continuar sin actualizar" }).click();
    app.control.release();
    await expect(versionNotice(page)).toBeVisible();
    await openTask(page, "Regar");
    await page.getByLabel("Nota").fill("sin guardar");
    const asked: string[] = [];
    page.once("dialog", (d) => {
      asked.push(d.type());
      void d.dismiss();
    });
    await markPage(page);
    await updateButton(page).click();
    await expect.poll(() => asked).toEqual(["beforeunload"]);
    // Canceled: nothing is lost, also after a few seconds. The new worker may already control the page; the
    // old version's cache stays and its files keep being served.
    await page.waitForTimeout(4000);
    expect(await names()).toEqual([oldCache, newCache].sort());
    expect(await isSamePage(page)).toBe(true);
    await expect(versionNotice(page)).toBeVisible();
    await expect(page.getByLabel("Nota")).toHaveValue("sin guardar");
    // A real chunk of the old version, which the new build no longer has under that name, is still served.
    const gone = filesOf(app.old)
      .map((f) => f.path)
      .filter((path) => path.startsWith("/_app/immutable/") && path.endsWith(".js") && !filesOf(app.fresh).some((f) => f.path === path));
    expect(gone.length).toBeGreaterThan(0);
    for (const path of gone.slice(0, 3)) {
      const served = await page.evaluate((u) => fetch(u).then((r) => `${r.status} ${r.headers.get("content-type")}`), path);
      expect(served).toMatch(/^200 text\/javascript/);
    }
    // And the lazy emoji picker still opens.
    await page.getByRole("button", { name: /^(Elegir emoji|Cambiar emoji)/ }).click();
    await expect(page.getByRole("dialog", { name: "Elegir emoji" })).toBeVisible();
    await page.keyboard.press("Escape");
    // Tapping again asks again; accepted, the app restarts in the new version and the old cache goes.
    const askedAgain: string[] = [];
    page.once("dialog", (d) => {
      askedAgain.push(d.type());
      void d.accept();
    });
    await updateButton(page).click();
    await expect.poll(() => askedAgain).toEqual(["beforeunload"]);
    await restarted(app);
    await expect(row(page, "Regar")).toBeVisible();
    await expect.poll(() => names().catch(() => [] as string[]), { timeout: 30_000 }).toEqual([newCache]);
    await expect(versionNotice(page)).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test("Flow 8 step 10: offline the two notices are visible at once and Actualizar opens the new version offline", async ({ browser }) => {
  test.setTimeout(200_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await noticeShown(app);
    await app.ctx.setOffline(true);
    const strip = page.getByText("Sin conexión", { exact: true });
    await expect(strip).toBeVisible();
    await freezeAtHour(page);
    await complete(page, "Regar");
    await withClock(page, () => expect(undoNotice(page)).toBeVisible());
    await page.waitForTimeout(300);
    await expect(versionNotice(page)).toBeVisible();
    await stacked(page, undoNotice(page), PHONE.height - 20);
    await page.clock.runFor(5200);
    await updateButton(page).click();
    await restarted(app);
    await expect(strip).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pendientes", level: 1 })).toBeVisible();
    await goA(page, "Historial");
    await expect(page.getByRole("listitem").filter({ hasText: "Regar" })).toBeVisible();
  } finally {
    await app.close();
  }
});

test("Flow 8 step 11: on the sign-in screen the notice is at the bottom with the width of the undo notice", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser, { session: false });
  try {
    const { page } = app;
    await noticeShown(app);
    const b = await box(versionNotice(page));
    expect(Math.abs(b.width - Math.min(448, PHONE.width - 16 - 96))).toBeLessThanOrEqual(1);
    expect(b.y + b.height).toBeGreaterThan(PHONE.height - 40);
    await expect(menuButton(page)).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: "Versión" })).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test("Flow 8 step 12: the notice is not on the loading screen nor on the update screen", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await noticeShown(app);
    app.control.answer("hold");
    const opening = await reloadStopped(page);
    await opening.to(0.3);
    await expect(screenName(page)).toBeVisible();
    await expect(versionNotice(page)).toHaveCount(0);
    app.control.releaseAnswer();
    // The download is complete: the screen restarts at once and the notice is not on it.
    await comeBackCheck(page);
  } finally {
    await app.close();
  }
});

async function comeBackCheck(page: Page) {
  await withClock(page, async () => {
    await expect(versionNotice(page)).toHaveCount(0);
  });
}
