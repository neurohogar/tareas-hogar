import { expect, test, type Page } from "@playwright/test";
import {
  accountUid,
  Opening,
  reloadStopped,
  retain,
  screenName,
  userAll,
  DATA,
} from "./screen-support";
import {
  advance,
  cleanEmulators,
  complete,
  completeEntry as completeEntryWithoutClock,
  create,
  discard,
  goA,
  menu,
  menuButton,
  menuSwitch,
  openMenu,
  openSelector,
  openTask,
  selectorEmoji,
  row,
  setClock,
  stop,
  withClock,
} from "./support";
import {
  HOUR,
  PHONE,
  WIDE,
  bar,
  closeVersion,
  comeBack,
  continueButton,
  expectScreen,
  freezeAtHour,
  installedApp,
  isSamePage,
  labelOf,
  markPage,
  notCovered,
  openVersion,
  openWithHeldUpdate,
  pending,
  percentNow,
  restarted,
  sizeText,
  undoNotice,
  updateButton,
  updateIcon,
  versionDialog,
  versionLines,
  versionNotice,
  ys,
  type App,
} from "./update-support";
import { versionOf } from "./versions-support";
import { withAtkinson } from "./font-support";

// qa/update-screen.md, Flows 1 to 7 and 9 to 13 (Flow 8, the stacking of the notice, is in update-screen-layout.spec.ts).
// Two builds are served from the same origin (e2e/versions-support.ts); the service worker is the real one.
test.use({ serviceWorkers: "allow" });

test.beforeEach(async () => {
  await cleanEmulators();
});

/** The percentages the bar showed, kept in the tab (they survive the restart). Written by every document the context opens. */
async function recordBar(app: App) {
  await app.ctx.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      if (sessionStorage.getItem("qaBar") === null) sessionStorage.setItem("qaBar", "[]");
      const note = () => {
        const el = document.querySelector('[role="progressbar"]');
        if (!el) return;
        const list: string[] = JSON.parse(sessionStorage.getItem("qaBar") ?? "[]");
        const now = el.getAttribute("aria-valuenow") ?? "";
        if (list.at(-1) !== now) sessionStorage.setItem("qaBar", JSON.stringify([...list, now]));
      };
      new MutationObserver(note).observe(document, { subtree: true, childList: true, attributes: true });
      note();
    });
  });
}

const recordedBar = async (page: Page): Promise<number[]> =>
  (JSON.parse((await page.evaluate(() => sessionStorage.getItem("qaBar"))) ?? "[]") as string[]).map(Number);

/** Marks the loading screen each time a document starts with it (a restart is a start like any other). */
async function watchLoading(app: App) {
  await app.ctx.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      if (!document.getElementById("loading-screen")) return;
      sessionStorage.setItem("qaLoadingSeen", String(Number(sessionStorage.getItem("qaLoadingSeen") ?? 0) + 1));
    });
  });
}

const loadingSeen = async (page: Page): Promise<number> =>
  Number((await page.evaluate(() => sessionStorage.getItem("qaLoadingSeen"))) ?? 0);

/** The version dialog shows what the contract says after a restart: up to date in the new version, no size. */
async function expectUpToDate(app: App) {
  await openVersion(app.page);
  expect(await versionLines(app.page)).toEqual({ Actual: app.latest, Última: app.latest, Estado: "Al día" });
  await closeVersion(app.page);
}

/** Once restarted the page is controlled by the new worker, whose cache is the only one. */
async function controlledByNew(app: App) {
  expect(await app.page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  // The new worker deletes the earlier caches when it activates, a moment after the page restarts.
  await expect
    .poll(() =>
      app.page
        .evaluate(() => caches.keys().then((k) => k.filter((c) => c !== "tareas-hogar-fuentes")))
        .catch(() => [] as string[]), // the restart's reload may still be navigating
    )
    .toEqual([`tareas-hogar-${versionOf(app.fresh)}`]);
}

// ---------------------------------------------------------------------------
// Flow 1: the update screen appears
// ---------------------------------------------------------------------------

test("Flow 1 steps 1 to 3: the screen over the loading screen, held, and released", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await recordBar(app);
    await markPage(page);
    await openWithHeldUpdate(app);
    // Step 1: the contract, from top to bottom.
    await expectScreen(page, { percent: 45, bytes: app.total(), current: app.current, latest: app.latest });
    await expect(page.locator("body")).not.toContainText("2.0.0");
    const status = page.getByText("Descargando 45 %", { exact: true });
    const barLine = bar(page);
    const size = page.getByText(sizeText(app.total()), { exact: true });
    const actual = page.getByText(`Actual: ${app.current}`, { exact: true });
    const latest = page.getByText(`Última: ${app.latest}`, { exact: true });
    const order = await ys(updateIcon(page), status, barLine, size, actual, latest, continueButton(page));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(order.length);
    // It does not close by tapping outside the button.
    await updateIcon(page).click({ force: true });
    await page.mouse.click(5, 5);
    await expect(updateIcon(page)).toBeVisible();
    // Step 2: it does not go away by itself, more than the cap of the loading screen.
    await page.clock.runFor(60_000);
    await expect(updateIcon(page)).toBeVisible();
    expect(await percentNow(page)).toBe(45);
    // Step 3: released, the bar goes up and never back, and on reaching 100 the app restarts.
    app.control.release();
    await restarted(app);
    const seen = await recordedBar(page);
    expect(seen).toContain(45);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
  } finally {
    await app.close();
  }
});

test("Flow 1 step 4: coming back from the background, over the app, with no loading screen", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await markPage(page);
    app.holdAtPercent();
    app.publish();
    await expect(row(page, "Regar")).toBeVisible();
    await comeBack(page);
    await expect(updateIcon(page)).toBeVisible();
    await expect(bar(page)).toHaveAttribute("aria-valuenow", "45");
    expect(await isSamePage(page)).toBe(true);
    await expect(screenName(page)).toHaveCount(0);
    await expect(row(page, "Regar")).toBeVisible();
    await expectScreen(page, { percent: 45, bytes: app.total(), current: app.current, latest: app.latest });
  } finally {
    await app.close();
  }
});

test("Flow 1 step 5: the menu and the undo notice do not stop it, and the undo keeps its 5 seconds", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    app.holdAtPercent();
    app.publish();
    // With the menu open: the screen covers it.
    await openMenu(page);
    await comeBack(page);
    await expect(updateIcon(page)).toBeVisible();
    expect(await notCovered(menu(page).getByRole("menuitem", { name: "Historial", exact: true }))).toBe(false);
    expect(await notCovered(continueButton(page))).toBe(true);
    await continueButton(page).click();
    await expect(updateIcon(page)).toHaveCount(0);
    await page.keyboard.press("Escape");
    // With the undo notice open, the clock stopped at 08:00:00.
    await freezeAtHour(page);
    await complete(page, "Regar");
    await withClock(page, () => expect(undoNotice(page)).toBeVisible());
    await page.clock.setSystemTime(new Date(HOUR));
    await comeBack(page);
    await withClock(page, () => expect(updateIcon(page)).toBeVisible());
    await page.clock.setSystemTime(new Date(HOUR));
    await page.clock.runFor(3000);
    await continueButton(page).click();
    await expect(updateIcon(page)).toHaveCount(0);
    await expect(undoNotice(page)).toBeVisible();
    await page.clock.runFor(2000);
    await expect(undoNotice(page)).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test("Flow 1 step 6: a restart instead closes the notice, and the completion stays in the Historial", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    app.holdAtPercent();
    app.publish();
    await freezeAtHour(page);
    await complete(page, "Regar");
    await withClock(page, () => expect(undoNotice(page)).toBeVisible());
    await markPage(page);
    await comeBack(page);
    await withClock(page, () => expect(updateIcon(page)).toBeVisible());
    app.control.release();
    await restarted(app);
    await expect(undoNotice(page)).toHaveCount(0);
    await goA(page, "Historial");
    await expect(page.getByRole("listitem").filter({ hasText: "Regar" })).toBeVisible();
  } finally {
    await app.close();
  }
});

test("Flow 1 step 7: the same elements, in the same order, on a wide screen", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser, { viewport: WIDE });
  try {
    const { page } = app;
    await openWithHeldUpdate(app);
    await expectScreen(page, { percent: 45, bytes: app.total(), current: app.current, latest: app.latest });
    const order = await ys(
      updateIcon(page),
      page.getByText("Descargando 45 %", { exact: true }),
      bar(page),
      page.getByText(sizeText(app.total()), { exact: true }),
      page.getByText(`Actual: ${app.current}`, { exact: true }),
      page.getByText(`Última: ${app.latest}`, { exact: true }),
      continueButton(page),
    );
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(order.length);
  } finally {
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// Flow 2: «Continuar sin actualizar» and the notice
// ---------------------------------------------------------------------------

/** The app entered with «Continuar sin actualizar» on the held screen. */
async function continueFromHeld(app: App) {
  await openWithHeldUpdate(app);
  await continueButton(app.page).click();
  await expect(updateIcon(app.page)).toHaveCount(0);
  await expect(row(app.page, "Regar")).toBeVisible();
}

/** The download completes in the background: the notice appears. */
async function completeInBackground(app: App) {
  app.control.release();
  await expect(versionNotice(app.page)).toBeVisible();
}

test("Flow 2 steps 1 to 5: the old app, the dialog, no notice until complete, and Actualizar", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await continueFromHeld(app);
    // Step 1: the old version, «Descargando 45 %» in the dialog, no notice.
    await expect(versionNotice(page)).toHaveCount(0);
    await openVersion(page);
    const lines = await versionLines(page);
    expect(lines["Actual"]).toBe(app.current);
    expect(lines["Estado"]).toBe("Descargando 45 %");
    await closeVersion(page);
    // Step 2: held, no notice at any moment.
    await page.clock.runFor(30_000);
    await expect(versionNotice(page)).toHaveCount(0);
    // Step 3: complete, the notice with a single button, at the bottom edge beside +.
    await completeInBackground(app);
    await expect(versionNotice(page).getByRole("button")).toHaveCount(1);
    const box = (await versionNotice(page).boundingBox())!;
    const plus = (await page.getByRole("button", { name: "+" }).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(plus.x);
    expect(box.y + box.height).toBeGreaterThan(PHONE.height - 40);
    expect(await notCovered(page.getByRole("button", { name: "+" }))).toBe(true);
    expect(await notCovered(updateButton(page))).toBe(true);
    // Step 4: it stays on every screen and nothing closes it.
    await goA(page, "Historial");
    await expect(versionNotice(page)).toBeVisible();
    await goA(page, "Pendientes");
    await expect(versionNotice(page)).toBeVisible();
    await openTask(page, "Regar");
    await expect(versionNotice(page)).toBeVisible();
    await page.clock.runFor(600_000);
    await page.mouse.click(200, 120);
    await expect(versionNotice(page)).toBeVisible();
    await expect(versionNotice(page).getByRole("button")).toHaveCount(1);
    await page.getByRole("button", { name: "Cerrar" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // Step 5: Actualizar restarts in the new version, with no second wait on the screen.
    await markPage(page);
    await updateButton(page).click();
    await restarted(app);
    await expect(updateIcon(page)).toHaveCount(0);
    await expect(versionNotice(page)).toHaveCount(0);
    await expect(row(page, "Regar")).toBeVisible();
    await expect(page.getByRole("button", { name: "Entrar con Google" })).toHaveCount(0);
    await controlledByNew(app);
    await expectUpToDate(app);
  } finally {
    await app.close();
  }
});

test("Flow 2 step 6: coming back from the background, the app stays as it was", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await markPage(page);
    app.holdAtPercent();
    app.publish();
    await goA(page, "Historial");
    await comeBack(page);
    await expect(updateIcon(page)).toBeVisible();
    await continueButton(page).click();
    await expect(updateIcon(page)).toHaveCount(0);
    expect(await isSamePage(page)).toBe(true);
    await expect(screenName(page)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Historial", level: 1 })).toBeVisible();
    await expect(versionNotice(page)).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test("Flow 2 step 7: nothing is remembered: the screen appears again, and nothing goes to Firestore", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    const uid = await accountUid();
    const before = await userAll(uid);
    await continueFromHeld(app);
    await comeBack(page);
    await expect(updateIcon(page)).toBeVisible();
    await expect(bar(page)).toHaveAttribute("aria-valuenow", "45");
    expect(await userAll(uid)).toBe(before);
    expect(before).not.toMatch(/versi[oó]n|version/i);

  } finally {
    await app.close();
  }
});

// Opening again with the download still going on asks again (qa/update-screen.md, Flow 2 step 7).
test("Flow 2 step 7 (opening): opening again with the download still going on shows the screen again", async ({ browser }) => {
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await continueFromHeld(app);
    await page.reload();
    await expect(updateIcon(page)).toBeVisible();
    await expect(bar(page)).toHaveAttribute("aria-valuenow", "45");
  } finally {
    await app.close();
  }
});

test("Flow 2 step 8: an answer after the loading screen entered gives the notice, not the screen", async ({ browser }) => {
  test.setTimeout(180_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    app.publish();
    app.control.answer("hold");
    const opening = await reloadStopped(page);
    await opening.to(12);
    await expect(screenName(page)).toHaveCount(0);
    await expect(row(page, "Regar")).toBeVisible();
    app.control.releaseAnswer();
    await withClock(page, () => expect(versionNotice(page)).toBeVisible());
    await expect(updateIcon(page)).toHaveCount(0);
  } finally {
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// Flow 3: the download finishes on the screen
// ---------------------------------------------------------------------------

test("Flow 3 steps 1 to 3: it restarts by itself, the loading screen, up to date, and nothing afterwards", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await watchLoading(app);
    const dialogs: string[] = [];
    page.on("dialog", (d) => {
      dialogs.push(d.message());
      void d.dismiss();
    });
    const keysOf = (name: string) => page.evaluate(async (n) => (await (await caches.open(n)).keys()).length, name);
    const oldKeys = await keysOf(`tareas-hogar-${versionOf(app.old)}`);
    await openWithHeldUpdate(app);
    await expect(bar(page)).toHaveAttribute("aria-valuenow", "45");
    await markPage(page);
    const loadingBefore = await loadingSeen(page);
    app.control.release();
    // Step 1: it reaches 100 % and restarts without asking and without any tap.
    await restarted(app);
    expect(dialogs).toEqual([]);
    // Step 2: a start like any other, in the new build; no screen, no notice.
    expect(await loadingSeen(page)).toBeGreaterThan(loadingBefore);
    await expect(updateIcon(page)).toHaveCount(0);
    await expect(versionNotice(page)).toHaveCount(0);
    await controlledByNew(app);
    // The new cache holds the whole version (the old one's files; the progress record is the extra key).
    expect(await keysOf(`tareas-hogar-${versionOf(app.fresh)}`)).toBeGreaterThanOrEqual(oldKeys);
    await expectUpToDate(app);
    // Step 3: opening again and coming back from the background: nothing appears.
    await page.reload();
    await expect(pending(page)).toBeVisible();
    await comeBack(page);
    await page.waitForTimeout(1000);
    await expect(updateIcon(page)).toHaveCount(0);
    await expect(versionNotice(page)).toHaveCount(0);
    // The storage does not keep growing: after two more openings only the new cache (and the fonts) is there.
    await page.reload();
    await expect(pending(page)).toBeVisible();
    await page.reload();
    await expect(pending(page)).toBeVisible();
    expect(await page.evaluate(() => caches.keys().then((k) => k.sort()))).toEqual(
      ["tareas-hogar-fuentes", `tareas-hogar-${versionOf(app.fresh)}`].sort(),
    );
    // Offline after the update nothing is missing.
    await app.ctx.setOffline(true);
    await page.reload();
    await expect(row(page, "Regar")).toBeVisible();
    await goA(page, "Historial");
    await page.reload();
    await expect(page.getByRole("heading", { name: "Historial", level: 1 })).toBeVisible();
  } finally {
    await app.close();
  }
});

test("Flow 3 step 5 (lazy chunk): an old page under the new worker still loads what it needs", async ({ browser }) => {
  test.setTimeout(180_000);
  const app = await installedApp(browser, { clock: false, change: "set", percent: 0 });
  try {
    const { page } = app;
    const second = await app.ctx.newPage();
    await second.goto("/");
    await expect(row(second, "Regar")).toBeVisible();
    await markPage(second);
    app.publish();
    await page.reload();
    await restarted(app);
    await controlledByNew(app);
    // The second window is still the old version under the new worker: its lazy emoji picker loads.
    expect(await isSamePage(second)).toBe(true);
    await openTask(second, "Regar");
    await openSelector(second);
    await expect(selectorEmoji(second)).toBeVisible();
  } finally {
    await app.close();
  }
});

test("Flow 3 step 4: a new set and fonts: the restart does not wait for them again (0.5 s)", async ({ browser }) => {
  test.setTimeout(200_000);
  const app = await installedApp(browser, { change: "set" });
  try {
    const { page } = app;
    await openWithHeldUpdate(app);
    await expect(page.getByText(sizeText(app.total()), { exact: true })).toBeVisible();
    app.control.release();
    await restarted(app);
    await controlledByNew(app);
    // Opening again with the clock stopped: it goes away at 0.5 s, with Atkinson and Noto.
    const opening = await reloadStopped(page);
    await opening.to(0.45);
    await expect(screenName(page)).toBeVisible();
    await opening.goesA(0.55);
    await expect(pending(page)).toBeVisible();
    await expect(row(page, "Regar")).toBeVisible();
    await expectUpToDate(app);
  } finally {
    await app.close();
  }
});

test("Flow 3 step 5: the second window restarts at once on coming back, with nothing left to wait for", async ({ browser }) => {
  test.setTimeout(180_000);
  const app = await installedApp(browser, { clock: false });
  try {
    const { page } = app;
    // A second window, open in the old version.
    const second = await app.ctx.newPage();
    await second.goto("/");
    await expect(pending(second)).toBeVisible();
    await expect(row(second, "Regar")).toBeVisible();
    await markPage(second);
    // The first window installs the new version (the download is not held).
    app.publish();
    await page.reload();
    await restarted(app);
    // The second one is not reloaded by itself while in view.
    await second.waitForTimeout(1500);
    expect(await isSamePage(second)).toBe(true);
    await expect(updateIcon(second)).toHaveCount(0);
    // Coming back with nothing open: it restarts at once, with no percentage to wait for.
    await comeBack(second);
    await expect(async () => {
      expect(await isSamePage(second)).toBe(false);
    }).toPass();
    await expect(pending(second)).toBeVisible();
    await expect(row(second, "Regar")).toBeVisible();
    expect(await second.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await expectUpToDate({ ...app, page: second });
  } finally {
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// Flow 4: something open
// ---------------------------------------------------------------------------



const overdueRegar = async (app: App) => {
  await create(app.page, { title: "Regar", kind: "Intervalo", every: "1", unit: "días" });
  await complete(app.page, "Regar");
  await advance(app.page, "2026-07-18T08:00:00");
  await expect(row(app.page, "Regar").getByText(/^Tocaba /)).toBeVisible();
};

const preview = (page: Page) => page.getByRole("dialog", { name: "Reprogramar vencidas" });

async function openPreview(page: Page) {
  await openMenu(page);
  await page.getByRole("menuitem", { name: "Reprogramar vencidas" }).click();
  await expect(preview(page)).toBeVisible();
}

interface Thing {
  name: string;
  /** Opens it, with something to lose where there is. */
  open: (app: App) => Promise<void>;
  /** What is still there after the answer arrived. */
  intact: (page: Page) => Promise<void>;
  /** Closes it the way a person does. */
  close: (page: Page) => Promise<void>;
  overdue?: boolean;
}

const things: Thing[] = [
  {
    name: "the panel with unsaved changes",
    open: async ({ page }) => {
      await openTask(page, "Regar");
      await page.getByLabel("Nota").fill("algo para recordar");
    },
    intact: async (page) => {
      await expect(page.getByRole("heading", { name: "Editar tarea" })).toBeVisible();
      await expect(page.getByLabel("Nota")).toHaveValue("algo para recordar");
    },
    close: (page) => discard(page),
  },
  {
    name: "the emoji picker",
    open: async ({ page }) => {
      await openTask(page, "Regar");
      await openSelector(page);
    },
    intact: async (page) => void (await expect(selectorEmoji(page)).toBeVisible()),
    close: async (page) => {
      await page.keyboard.press("Escape");
      await expect(selectorEmoji(page)).toHaveCount(0);
      await page.getByRole("button", { name: "Cerrar" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    },
  },
  {
    name: "the Borrar tarea confirmation",
    open: async ({ page }) => {
      await openTask(page, "Regar");
      await page.getByRole("tab", { name: /^Acciones/ }).click();
      await page.getByRole("button", { name: "Borrar tarea" }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
    },
    intact: async (page) => void (await expect(page.getByRole("alertdialog")).toBeVisible()),
    close: async (page) => {
      await page.getByRole("alertdialog").getByRole("button", { name: "Cancelar" }).click();
      await page.getByRole("button", { name: "Cerrar" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    },
  },
  {
    name: "the notice of Unsaved changes",
    open: async ({ page }) => {
      await openTask(page, "Regar");
      await page.getByLabel("Nota").fill("sin guardar");
      await page.getByRole("button", { name: "Cerrar" }).click();
      await expect(page.getByRole("alertdialog", { name: "Tenés cambios sin guardar" })).toBeVisible();
    },
    intact: async (page) =>
      void (await expect(page.getByRole("alertdialog", { name: "Tenés cambios sin guardar" })).toBeVisible()),
    close: async (page) => {
      await page.getByRole("alertdialog").getByRole("button", { name: "Descartar", exact: true }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    },
  },
  {
    name: "the Reprogramar vencidas preview",
    overdue: true,
    open: async ({ page }) => openPreview(page),
    intact: async (page) => void (await expect(preview(page)).toBeVisible()),
    close: async (page) => {
      await preview(page).getByRole("button", { name: "Cancelar", exact: true }).click();
      await expect(preview(page)).toHaveCount(0);
    },
  },
  {
    name: "the Versión dialog",
    open: async ({ page }) => openVersion(page),
    intact: async (page) => void (await expect(versionDialog(page)).toBeVisible()),
    close: (page) => closeVersion(page),
  },
  {
    name: "the Borrar confirmation of the Historial",
    open: async ({ page }) => {
      await complete(page, "Regar");
      await goA(page, "Historial");
      await page.getByRole("listitem").filter({ hasText: "Regar" }).getByRole("button", { name: "Borrar" }).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
    },
    intact: async (page) => void (await expect(page.getByRole("alertdialog")).toBeVisible()),
    close: async (page) => {
      await page.getByRole("alertdialog").getByRole("button", { name: "Cancelar" }).click();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      await goA(page, "Pendientes");
    },
  },
];

for (const [i, thing] of things.entries()) {
  test(`Flow 4 steps 1 to 4 and 6 (${i + 1}/${things.length}): ${thing.name} stops the screen, and the notice comes with the download`, async ({ browser }) => {
    test.setTimeout(150_000);
    const app = await installedApp(browser, { task: !thing.overdue });
    try {
      const { page } = app;
      if (thing.overdue) await overdueRegar(app);
      await thing.open(app);
      app.holdAtPercent();
      app.publish();
      await markPage(page);
      // Step 1: the answer arrives with it open: no screen, what was open is intact.
      await comeBack(page);
      await page.waitForTimeout(1500);
      await expect(updateIcon(page)).toHaveCount(0);
      await thing.intact(page);
      // Step 2: the download finishes: the notice appears, still no screen.
      app.control.release();
      await expect(versionNotice(page)).toBeVisible();
      await expect(updateIcon(page)).toHaveCount(0);
      await thing.intact(page);
      // Step 3: closing it does not bring the screen; the notice is there.
      await thing.close(page);
      await page.waitForTimeout(1000);
      await expect(updateIcon(page)).toHaveCount(0);
      await expect(versionNotice(page)).toBeVisible();
      expect(await isSamePage(page)).toBe(true);
      // Step 6: coming back with nothing open and the download complete: the app restarts at once.
      await comeBack(page);
      await restarted(app);
      await expect(updateIcon(page)).toHaveCount(0);
    } finally {
      await app.close();
    }
  });
}

test("Flow 4 step 1 to 3: the screen does not come back for the closed panel, until the next opening or return", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await openTask(page, "Regar");
    await page.getByLabel("Nota").fill("algo");
    app.holdAtPercent();
    app.publish();
    await comeBack(page);
    await page.waitForTimeout(1000);
    await expect(updateIcon(page)).toHaveCount(0);
    await discard(page);
    await page.waitForTimeout(1000);
    await expect(updateIcon(page)).toHaveCount(0);
    // Still downloading (held): the next return shows the screen.
    await comeBack(page);
    await expect(updateIcon(page)).toBeVisible();
    await expect(bar(page)).toHaveAttribute("aria-valuenow", "45");
  } finally {
    await app.close();
  }
});

test("Flow 4 step 5: only the menu open, or the notice of Tareas reprogramadas: the screen appears", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser, { task: false });
  try {
    const { page } = app;
    await overdueRegar(app);
    app.holdAtPercent();
    app.publish();
    // The notice of Tareas reprogramadas open.
    await openPreview(page);
    await preview(page).getByRole("button", { name: "Reprogramar", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Tareas reprogramadas" })).toBeVisible();
    await comeBack(page);
    await expect(updateIcon(page)).toBeVisible();
    expect(await notCovered(continueButton(page))).toBe(true);
  } finally {
    await app.close();
  }
});

test("Flow 4 step 7: opening with the panel open does not reopen it, so the screen appears on opening", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await openTask(page, "Regar");
    await page.getByLabel("Nota").fill("algo");
    await openWithHeldUpdate(app);
    await expect(page.getByRole("heading", { name: "Editar tarea" })).toHaveCount(0);
    await expectScreen(page, { percent: 45, bytes: app.total(), current: app.current, latest: app.latest });
  } finally {
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// Flow 5: the download fails and resumes
// ---------------------------------------------------------------------------

const withoutSession = (page: Page) => page.getByRole("button", { name: "Entrar con Google" });

test("Flow 5 steps 1 and 2: offline the strip shows on the screen, back online it resumes from what was stored", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await recordBar(app);
    await openWithHeldUpdate(app);
    // Step 1.
    await app.ctx.setOffline(true);
    await expect(page.getByText("Sin conexión", { exact: true })).toBeVisible();
    await expect(updateIcon(page)).toBeVisible();
    await expect(bar(page)).toHaveAttribute("aria-valuenow", "45");
    await expect(page.getByText("Descargando 45 %", { exact: true })).toBeVisible();
    await expect(continueButton(page)).toBeEnabled();
    // Step 2: back online, the strip goes and it resumes from 45, never from 0.
    await app.ctx.setOffline(false);
    await expect(page.getByText("Sin conexión", { exact: true })).toHaveCount(0);
    app.control.release();
    await restarted(app);
    const seen = await recordedBar(page);
    expect(seen).toContain(45);
    expect(seen.slice(seen.indexOf(45))).toEqual([...seen.slice(seen.indexOf(45))].sort((a, b) => a - b));
  } finally {
    await app.close();
  }
});

test("Flow 5 step 3: a failure on the files holds the bar where it was and it resumes when removed", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    app.control.cut(app.unstored.filter((p) => p !== "/"));
    app.publish();
    await page.reload();
    await expect(updateIcon(page)).toBeVisible();
    await expect(page.getByText("Descargando 45 %", { exact: true })).toBeVisible();
    await page.waitForTimeout(2500);
    expect(await percentNow(page)).toBe(45);
    await expect(updateIcon(page)).toBeVisible();
    app.control.repair(app.unstored);
    await restarted(app);
    await expect(row(page, "Regar")).toBeVisible();
  } finally {
    await app.close();
  }
});

test("Flow 5 step 4: with the connection down «Continuar sin actualizar» opens the old app, no notice", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await openWithHeldUpdate(app);
    await app.ctx.setOffline(true);
    await expect(page.getByText("Sin conexión", { exact: true })).toBeVisible();
    await continueButton(page).click();
    await expect(updateIcon(page)).toHaveCount(0);
    await expect(row(page, "Regar")).toBeVisible();
    await expect(page.getByText("Sin conexión", { exact: true })).toBeVisible();
    await expect(versionNotice(page)).toHaveCount(0);
    await openVersion(page);
    expect((await versionLines(page))["Estado"]).toBe("Descargando 45 %");
  } finally {
    await app.close();
  }
});

test("Flow 5 step 5 and Flow 13 step 5: a failure on the set (or a font) keeps the screen, the button works, and removing it completes", async ({ browser }) => {
  test.setTimeout(200_000);
  for (const [change, file] of [
    ["set", "noto-color-emoji-emoji-400-normal.woff2"],
    ["font", "atkinson-hyperlegible-next-latin-400-normal.woff2"],
  ] as const) {
    await cleanEmulators();
    const app = await installedApp(browser, { change, percent: 0 });
    try {
      const { page } = app;
      const path = `/fuentes/${file}`;
      app.control.cut([path]);
      app.publish();
      await page.reload();
      await expect(updateIcon(page)).toBeVisible();
      await expect(page.getByText(/^Descargando \d+ %$/)).toBeVisible();
      // The bar settles at the percentage the files before the failure give; it then stays there.
      let reached = await percentNow(page);
      for (let again = await percentNow(page); ; again = await percentNow(page)) {
        await page.waitForTimeout(1200);
        reached = again;
        if ((await percentNow(page)) === again) break;
      }
      expect(reached).toBeLessThan(100);
      await page.waitForTimeout(2500);
      expect(await percentNow(page)).toBe(reached);
      await expect(updateIcon(page)).toBeVisible();
      await expect(continueButton(page)).toBeEnabled();
      // The screen does not end by itself; removing the failure completes the download and restarts.
      app.control.repair([path]);
      await restarted(app);
      await expect(row(page, "Regar")).toBeVisible();
    } finally {
      await app.close();
    }
  }
});

test("Flow 13 step 5: with a failure on a font, after «Continuar sin actualizar» the app keeps working offline with the old version", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser, { change: "font", percent: 0 });
  try {
    const { page } = app;
    app.control.cut(["/fuentes/atkinson-hyperlegible-next-latin-400-normal.woff2"]);
    app.publish();
    await page.reload();
    await expect(updateIcon(page)).toBeVisible();
    await continueButton(page).click();
    await expect(row(page, "Regar")).toBeVisible();
    await expect(versionNotice(page)).toHaveCount(0);
    await app.ctx.setOffline(true);
    await page.reload();
    await expect(row(page, "Regar")).toBeVisible();
    await openVersion(page);
    expect((await versionLines(page))["Actual"]).toBe(app.current);
  } finally {
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// Flow 6: opening and the answer to «is there a new version?»
// ---------------------------------------------------------------------------

test("Flow 6 step 1: the answer delayed 3 s: the loading screen lasts until 3 s, then the screen", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    app.holdAtPercent();
    app.publish();
    app.control.answer("hold");
    const opening = await reloadStopped(page);
    await opening.staysA(2.9);
    await expect(updateIcon(page)).toHaveCount(0);
    await opening.to(3);
    app.control.releaseAnswer();
    await opening.to(3.2);
    await expect(updateIcon(page)).toBeVisible();
  } finally {
    await app.close();
  }
});

test("Flow 6 step 1 (immediate answer): the loading screen lasts at least 0.5 s", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    app.holdAtPercent();
    app.publish();
    const opening = await reloadStopped(page);
    await opening.to(0.4);
    await expect(screenName(page)).toBeVisible();
    await opening.to(0.7);
    await withClock(page, () => expect(updateIcon(page)).toBeVisible());
  } finally {
    await app.close();
  }
});

test("Flow 6 step 2: an answer after 10 s: the loading screen goes at 10 s, then the notice and no screen", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    app.publish();
    app.control.answer("hold");
    const opening = await reloadStopped(page);
    await opening.staysA(9.7);
    await opening.goesA(10.2);
    await expect(row(page, "Regar")).toBeVisible();
    app.control.releaseAnswer();
    await withClock(page, () => expect(versionNotice(page)).toBeVisible());
    await expect(updateIcon(page)).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test("Flow 6 step 3: no new version, the answer delayed 3 s: it goes at 3 s and no screen appears", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    app.control.answer("hold");
    const opening = await reloadStopped(page);
    await opening.staysA(2.9);
    app.control.releaseAnswer();
    await opening.goesA(3.2);
    await expect(updateIcon(page)).toHaveCount(0);
    await expect(row(page, "Regar")).toBeVisible();
  } finally {
    await app.close();
  }
});

test("Flow 6 step 4: offline it goes at 0.5 s without waiting; going offline at 2 s it goes at that moment", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    app.publish();
    await app.ctx.setOffline(true);
    let opening = await reloadStopped(page);
    await opening.goesA(0.6);
    await expect(updateIcon(page)).toHaveCount(0);
    await expect(row(page, "Regar")).toBeVisible();
    // Online again, the answer delayed, offline at 2 s.
    await app.ctx.setOffline(false);
    app.control.answer("hold");
    opening = await reloadStopped(page);
    await opening.to(2);
    await expect(screenName(page)).toBeVisible();
    await app.ctx.setOffline(true);
    await opening.goesA(2.3);
    await expect(updateIcon(page)).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test("Flow 6 step 5: without a session the screen comes before the sign-in; signing in shows the notice", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser, { session: false, percent: 45 });
  try {
    const { page } = app;
    app.holdAtPercent();
    app.publish();
    await page.reload();
    await expect(updateIcon(page)).toBeVisible();
    await expect(withoutSession(page)).toBeVisible();
    expect(await notCovered(withoutSession(page))).toBe(false);
    await continueButton(page).click();
    await expect(updateIcon(page)).toHaveCount(0);
    await expect(withoutSession(page)).toBeVisible();
    expect(await notCovered(withoutSession(page))).toBe(true);
    await completeEntryWithoutClock(page);
    await expect(screenName(page)).toHaveCount(0);
    await expect(updateIcon(page)).toHaveCount(0);
    app.control.release();
    await expect(versionNotice(page)).toBeVisible();
    await expect(updateIcon(page)).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test("Flow 6 step 6: first time on a device: no screen even with the latest build served", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser, { session: false });
  try {
    app.publish();
    const fresh = await browser.newContext({ baseURL: "http://127.0.0.1:4174", locale: "es-AR", serviceWorkers: "allow" });
    const page = await fresh.newPage();
    await page.goto("/");
    await expect(withoutSession(page)).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(updateIcon(page)).toHaveCount(0);
    await expect(versionNotice(page)).toHaveCount(0);
    // The app installs in the background.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await fresh.close();
  } finally {
    await app.close();
  }
});

test("Flow 6 step 7: «Continuar sin actualizar» during an opening waits for the minimum; beyond 10 s it enters at once", async ({ browser }) => {
  test.setTimeout(200_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    app.holdAtPercent();
    app.publish();
    // Tapped early: the loading screen goes on waiting, without the button and without the progress.
    const opening = await reloadStopped(page);
    await opening.to(0.2);
    await withClock(page, () => expect(updateIcon(page)).toBeVisible(), 1);
    await continueButton(page).click();
    await expect(updateIcon(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Continuar sin actualizar" })).toHaveCount(0);
    await expect(page.getByRole("progressbar")).toHaveCount(0);
    await opening.to(0.8);
    await expect(screenName(page)).toHaveCount(0);
    await expect(row(page, "Regar")).toBeVisible();
  } finally {
    await app.close();
  }
});

test("Flow 6 step 7 (beyond the cap): tapping the button at 15 s enters at once", async ({ browser }) => {
  test.setTimeout(200_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    app.holdAtPercent();
    app.publish();
    // Beyond the 10 s cap the loading screen is gone behind the update screen: tapping at 15 s enters at once.
    const opening = await reloadStopped(page);
    await opening.to(1);
    await withClock(page, () => expect(updateIcon(page)).toBeVisible());
    await opening.to(15);
    await expect(updateIcon(page)).toBeVisible();
    await continueButton(page).click();
    await expect(updateIcon(page)).toHaveCount(0);
    await expect(screenName(page)).toHaveCount(0);
    await expect(pending(page)).toBeVisible();
  } finally {
    await app.close();
  }
});

test("Flow 6 step 8: the screen does not appear a second time on the same opening", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await continueFromHeld(app);
    await page.clock.runFor(20_000);
    await page.waitForTimeout(1000);
    await expect(updateIcon(page)).toHaveCount(0);
    await expect(row(page, "Regar")).toBeVisible();
  } finally {
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// Flow 7: the «Versión» dialog
// ---------------------------------------------------------------------------

test("Flow 7 steps 1 to 3 (and 8 on Wide): the menu, the dialog up to date, and closing it", async ({ browser }) => {
  test.setTimeout(150_000);
  for (const viewport of [PHONE, WIDE]) {
    await cleanEmulators();
    const app = await installedApp(browser, { viewport });
    try {
      const { page } = app;
      await openMenu(page);
      await expect(menu(page).locator('[role^="menuitem"]')).toHaveText([
        /Historial/,
        /Modo mínimo/,
        /Completadas/,
        /Pausadas/,
        /Reprogramar vencidas/,
        /Versión/,
      ]);
      const item = menu(page).getByRole("menuitem", { name: "Versión", exact: true });
      await expect(item).toBeEnabled();
      await expect(item).not.toHaveAttribute("aria-checked", /.*/);
      await expect(item).not.toHaveAttribute("aria-disabled", "true");
      await menuSwitch(page, "Modo mínimo").click();
      await openMenu(page);
      await expect(item).toBeEnabled();
      await expect(item).not.toHaveAttribute("aria-disabled", "true");
      // Step 2.
      await item.click();
      await expect(menu(page)).toHaveCount(0);
      await expect(versionDialog(page)).toBeVisible();
      expect(await versionLines(page)).toEqual({ Actual: app.current, Última: app.current, Estado: "Al día" });
      await expect(versionDialog(page).getByRole("button")).toHaveText(["Cerrar"]);
      // Step 3.
      await closeVersion(page);
      await openVersion(page);
      await page.goBack();
      await expect(versionDialog(page)).toHaveCount(0);
      await expect(pending(page)).toBeVisible();
    } finally {
      await app.close();
    }
  }
});

test("Flow 7 step 4: publishing with the dialog open changes nothing; the next return gives the new data", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await openVersion(page);
    app.holdAtPercent();
    app.publish();
    await page.waitForTimeout(1200);
    expect((await versionLines(page))["Estado"]).toBe("Al día");
    await closeVersion(page);
    await comeBack(page);
    await expect(updateIcon(page)).toBeVisible();
    await continueButton(page).click();
    await openVersion(page);
    expect(await versionLines(page)).toEqual({
      Actual: app.current,
      Última: app.latest,
      Estado: "Descargando 45 %",
      Tamaño: sizeText(app.total()),
    });
  } finally {
    await app.close();
  }
});

test("Flow 7 step 5: the dialog follows the download, offers Actualizar, and it restarts", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    app.holdAtPercent();
    app.publish();
    await comeBack(page);
    await expect(updateIcon(page)).toBeVisible();
    await continueButton(page).click();
    await openVersion(page);
    await expect(versionDialog(page).getByRole("button")).toHaveText(["Cerrar"]);
    app.control.release();
    await expect.poll(async () => (await versionLines(page))["Estado"]).toBe("Lista: tocá Actualizar");
    await expect(versionDialog(page).getByRole("button")).toHaveText([/^(Cerrar|Actualizar)$/, /^(Cerrar|Actualizar)$/]);
    await expect(versionDialog(page).getByRole("button", { name: "Cerrar", exact: true })).toBeVisible();
    await expect(versionDialog(page).getByRole("button", { name: "Actualizar", exact: true })).toBeVisible();
    await expect(versionNotice(page)).toBeVisible();
    await expect(updateIcon(page)).toHaveCount(0);
    await markPage(page);
    await versionDialog(page).getByRole("button", { name: "Actualizar", exact: true }).click();
    await restarted(app);
    await expectUpToDate(app);
  } finally {
    await app.close();
  }
});

test("Flow 7 step 6: opened offline the dialog says it could not ask", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await app.ctx.setOffline(true);
    await page.reload();
    await expect(row(page, "Regar")).toBeVisible();
    await openVersion(page);
    expect(await versionLines(page)).toEqual({ Actual: app.current, Estado: "Sin conexión: no se pudo consultar" });
  } finally {
    await app.close();
  }
});

test("Flow 7 step 7: the menu exists only in Pendientes: not on the sign-in screen nor in the Historial", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await goA(page, "Historial");
    await expect(menuButton(page)).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: "Versión" })).toHaveCount(0);
  } finally {
    await app.close();
  }
  const signedOut = await installedApp(browser, { session: false });
  try {
    await expect(menuButton(signedOut.page)).toHaveCount(0);
    await expect(signedOut.page.getByRole("menuitem", { name: "Versión" })).toHaveCount(0);
  } finally {
    await signedOut.close();
  }
});

// ---------------------------------------------------------------------------
// Flow 9: the version and what the build writes
// ---------------------------------------------------------------------------

import { execSync } from "node:child_process";
import { existsSync, readFileSync, rmSync as rmTree, statSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { readVersionFile } from "./update-support";

test("Flow 9 steps 1 and 2: what the build writes, and the number from the history", async () => {
  test.setTimeout(400_000);
  const root = process.cwd();
  const head = Number(execSync("git rev-list --count HEAD", { cwd: root, encoding: "utf8" }).trim());
  // Step 1: the build in use.
  const written = readVersionFile(join(root, "build"));
  expect(typeof written.version).toBe("string");
  expect(Number.isInteger(written.number)).toBe(true);
  expect(written.number).toBe(head);
  expect(written.number).not.toBe(2);
  const sum = (written.files as { path: string; size: number }[]).reduce((s, f) => s + f.size, 0);
  for (const f of written.files as { path: string; size: number }[]) {
    const onDisk = join(root, "build", f.path === "/" ? "index.html" : f.path);
    expect(statSync(onDisk).size).toBe(f.size);
  }
  const paths = (written.files as { path: string }[]).map((f) => f.path);
  expect(paths).toContain("/");
  expect(paths.some((p) => p.startsWith("/fuentes/atkinson") && p.endsWith(".woff2"))).toBe(true);
  expect(paths.some((p) => p.includes("noto-color-emoji"))).toBe(true);
  expect(paths.some((p) => p.startsWith("/_app/immutable/"))).toBe(true);
  expect(sum).toBeGreaterThan(5_000_000);
  // Step 2: in a clone of the history, building twice gives the same number; a commit adds one.
  const clone = join(root, "tmp", "qa-version-clone");
  rmTree(clone, { recursive: true, force: true });
  execSync(`git clone -q --no-hardlinks "${root}" "${clone}"`);
  symlinkSync(join(root, "node_modules"), join(clone, "node_modules"));
  const build = () => {
    execSync("npx vite build", { cwd: clone, stdio: "ignore" });
    return readVersionFile(join(clone, "build"));
  };
  const first = build();
  expect(first.number).toBe(head);
  await new Promise((r) => setTimeout(r, 1100));
  const again = build();
  expect(again.number).toBe(first.number);
  expect(Number(again.version)).toBeGreaterThan(Number(first.version));
  execSync('git -c user.name=qa -c user.email=qa@example.com commit -q --allow-empty -m "one more"', { cwd: clone });
  await new Promise((r) => setTimeout(r, 1100));
  const next = build();
  expect(next.number).toBe(first.number + 1);
  expect(Number(next.version)).toBeGreaterThan(Number(again.version));
  rmTree(clone, { recursive: true, force: true });
});

test("Flow 9 step 3: the label of the new build in the screen and the dialog, and no 2.0.0 anywhere", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    expect(app.latest).toMatch(/^Versión \d+ · \d{1,2} de [a-záéíóú]+ de \d{4} · \d{2}:\d{2}$/);
    await openWithHeldUpdate(app);
    await expect(page.getByText(`Última: ${app.latest}`, { exact: true })).toBeVisible();
    await expect(page.locator("body")).not.toContainText("2.0.0");
    await continueButton(page).click();
    await openVersion(page);
    expect((await versionLines(page))["Última"]).toBe(app.latest);
    await expect(page.locator("body")).not.toContainText("2.0.0");
  } finally {
    await app.close();
  }
});

test("Flow 9 step 4: version.json is read from the network on each opening or return, and is not in the cache", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser);
  try {
    const { page, control } = app;
    const file = "/_app/version.json";
    const base = control.count(file);
    await page.reload();
    await expect(pending(page)).toBeVisible();
    await expect.poll(() => control.count(file)).toBe(base + 1);
    await comeBack(page);
    await expect.poll(() => control.count(file)).toBe(base + 2);
    await page.waitForTimeout(1500);
    expect(control.count(file)).toBe(base + 2);
    await page.waitForTimeout(0);
    const cached = await page.evaluate(async () => {
      const out: string[] = [];
      for (const name of await caches.keys())
        for (const r of await (await caches.open(name)).keys()) if (r.url.endsWith("/_app/version.json")) out.push(name);
      return out;
    });
    expect(cached).toEqual([]);
  } finally {
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// Flow 10: where the notice and the screen are not
// ---------------------------------------------------------------------------

test("Flow 10 steps 1 and 2: the screen has no notice nor Versión item; the loading screen has nothing", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    app.holdAtPercent();
    app.publish();
    app.control.answer("hold");
    const opening = await reloadStopped(page);
    // With the answer pending the loading screen has no text, no button and no progress.
    await opening.staysA(2);
    await expect(page.getByRole("button")).toHaveCount(0);
    await expect(page.getByRole("progressbar")).toHaveCount(0);
    app.control.releaseAnswer();
    await withClock(page, () => expect(updateIcon(page)).toBeVisible());
    await expect(versionNotice(page)).toHaveCount(0);
    expect(await notCovered(menuButton(page))).toBe(false);
    await expect(page.getByRole("menuitem", { name: "Versión" })).toHaveCount(0);
  } finally {
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// Flow 11: how the update screen looks
// ---------------------------------------------------------------------------

const backgroundOf = (page: Page) =>
  updateIcon(page).evaluate((icon) => {
    let node: Element | null = icon;
    while (node && getComputedStyle(node).position !== "fixed") node = node.parentElement;
    return getComputedStyle(node ?? document.body).backgroundColor;
  });

for (const scheme of ["light", "dark"] as const) {
  test(`Flow 11 step 1: ${scheme} theme: the screen follows it, with no flash of another color`, async ({ browser }) => {
    test.setTimeout(150_000);
    const app = await installedApp(browser);
    try {
      const { page } = app;
      await page.emulateMedia({ colorScheme: scheme });
      await page.reload();
      await expect(pending(page)).toBeVisible();
      const appColor = await page.locator("body").evaluate((b) => getComputedStyle(b).backgroundColor);
      // Every color the screen's background takes, from the moment it is added until it goes.
      await page.evaluate(() => {
        const seen: string[] = [];
        (window as unknown as { qaColors: string[] }).qaColors = seen;
        const watch = () => {
          const icon = document.querySelector('[aria-label="Actualizando"]');
          let node: Element | null = icon;
          while (node && getComputedStyle(node).position !== "fixed") node = node.parentElement;
          if (node) seen.push(getComputedStyle(node).backgroundColor);
        };
        new MutationObserver(watch).observe(document, { subtree: true, childList: true, attributes: true });
      });
      app.holdAtPercent();
      app.publish();
      await comeBack(page);
      await expect(updateIcon(page)).toBeVisible();
      expect(await backgroundOf(page)).toBe(appColor);
      await continueButton(page).click();
      await expect(updateIcon(page)).toHaveCount(0);
      const seen = await page.evaluate(() => (window as unknown as { qaColors: string[] }).qaColors);
      expect(new Set(seen)).toEqual(new Set([appColor]));
    } finally {
      await app.close();
    }
  });
}

test("Flow 11 step 2: the icon pulses, with reduced motion it is still, and the bar still advances", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    app.holdAtPercent();
    app.publish();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.reload();
    await expect(updateIcon(page)).toBeVisible();
    expect(await updateIcon(page).evaluate((e) => e.getAnimations().length)).toBeGreaterThan(0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(() => updateIcon(page).evaluate((e) => e.getAnimations().length)).toBe(0);
    // The bar still advances with the download.
    const fill = bar(page).locator("> *").first();
    expect(await fill.evaluate((e) => (e as HTMLElement).style.width)).toBe("45%");
    app.control.release();
    await restarted(app);
  } finally {
    await app.close();
  }
});

test("Flow 11 step 3: the status line is drawn with the font of the installed version", async ({ browser }) => {
  test.setTimeout(150_000);
  const app = await installedApp(browser, { change: "font" });
  try {
    const { page } = app;
    await openWithHeldUpdate(app);
    await withAtkinson(page, page.getByText("Descargando 45 %", { exact: true }));
  } finally {
    await app.close();
  }
});

test("Flow 11 step 4: the button is in view and not covered, on the phone, wide, offline and short", async ({ browser }) => {
  test.setTimeout(200_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    await openWithHeldUpdate(app);
    const inView = async () => {
      const b = (await continueButton(page).boundingBox())!;
      const size = page.viewportSize()!;
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height).toBeLessThanOrEqual(size.height);
      expect(b.x + b.width).toBeLessThanOrEqual(size.width);
      expect(await notCovered(continueButton(page))).toBe(true);
    };
    await inView();
    await page.setViewportSize(WIDE);
    await inView();
    await page.setViewportSize(PHONE);
    // Offline: the strip at the top does not cover any element of the screen.
    await app.ctx.setOffline(true);
    const strip = page.getByText("Sin conexión", { exact: true });
    await expect(strip).toBeVisible();
    await inView();
    const stripBox = (await strip.boundingBox())!;
    for (const part of [
      updateIcon(page),
      page.getByText("Descargando 45 %", { exact: true }),
      bar(page),
      page.getByText(`Actual: ${app.current}`, { exact: true }),
      page.getByText(`Última: ${app.latest}`, { exact: true }),
    ]) {
      const box = (await part.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(stripBox.y + stripBox.height - 1);
      expect(await notCovered(part)).toBe(true);
    }
    // A very small height.
    await page.setViewportSize({ width: 390, height: 500 });
    await inView();
  } finally {
    await app.close();
  }
});

test("Flow 11 step 5: the screen does not lock the orientation", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser);
  try {
    const { page } = app;
    const calls: string[] = [];
    await app.ctx.exposeBinding("qaOrientation", (_s, text: string) => void calls.push(text));
    await app.ctx.addInitScript(() => {
      const note = (t: string) => (window as unknown as Record<string, (t: string) => void>).qaOrientation(t);
      for (const method of ["lock", "unlock"] as const) {
        const original = screen.orientation[method] as (...a: unknown[]) => unknown;
        (screen.orientation as unknown as Record<string, unknown>)[method] = function (...args: unknown[]) {
          note(method);
          return original.apply(screen.orientation, args);
        };
      }
    });
    await openWithHeldUpdate(app);
    await page.waitForTimeout(1000);
    expect(calls).toEqual([]);
    const rotated = await updateIcon(page).evaluate((e) => {
      for (let n: Element | null = e; n; n = n.parentElement) if (getComputedStyle(n).rotate !== "none" || /rotate/.test(getComputedStyle(n).transform)) return true;
      return false;
    });
    expect(rotated).toBe(false);
  } finally {
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// Flow 12: it is local to each device
// ---------------------------------------------------------------------------

test("Flow 12 step 1: what device A learned is not in device B nor in Firestore", async ({ browser }) => {
  test.setTimeout(180_000);
  const app = await installedApp(browser);
  try {
    const uid = await accountUid();
    const before = await userAll(uid);
    await openWithHeldUpdate(app);
    await continueButton(app.page).click();
    // Device B: same account, the old build, nothing found.
    const other = await app.ctx.browser()!.newContext({ baseURL: "http://127.0.0.1:4174", locale: "es-AR", serviceWorkers: "allow" });
    try {
      const b = await other.newPage();
      await b.goto("/");
      await b.getByRole("button", { name: "Entrar con Google" }).waitFor();
      const popup = b.waitForEvent("popup");
      await b.getByRole("button", { name: "Entrar con Google" }).click();
      const emulator = await popup;
      await emulator.waitForLoadState();
      await emulator.locator(".js-reuse-account").first().click();
      await expect(pending(b)).toBeVisible();
      await openVersion(b);
      const lines = await versionLines(b);
      expect(lines["Estado"]).not.toMatch(/Descargando|Lista/);
      expect(lines["Tamaño"]).toBeUndefined();
    } finally {
      await other.close();
    }
    expect(await userAll(uid)).toBe(before);
  } finally {
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// Flow 13: the fonts and the emoji set inside the single progress
// ---------------------------------------------------------------------------

test("Flow 13 steps 1 to 3: the size includes the set, one bar, no external service, offline after the restart", async ({ browser }) => {
  test.setTimeout(240_000);
  const app = await installedApp(browser, { change: "set", percent: 0 });
  try {
    const { page } = app;
    const external: string[] = [];
    await app.ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => {
      external.push(route.request().url());
      return route.abort();
    });
    // Step 2: the set held at its end: the percentage stops below 100 % and the screen does not restart.
    app.control.hold(["/fuentes/noto-color-emoji-emoji-400-normal.woff2"]);
    app.publish();
    await page.reload();
    await expect(updateIcon(page)).toBeVisible();
    // Step 1: the size includes the set (about 5.8 MB more) and what changed, from `_app/version.json`.
    const bytes = app.total();
    expect(bytes).toBeGreaterThan(5_700_000);
    await expect(page.getByText(sizeText(bytes), { exact: true })).toBeVisible();
    await expect(bar(page)).toHaveCount(1);
    await page.waitForTimeout(1500);
    expect(await percentNow(page)).toBeLessThan(100);
    await expect(updateIcon(page)).toBeVisible();
    expect(await page.getByRole("progressbar").count()).toBe(1);
    // A build that changes neither shows only the precache.
    expect(sizeText(bytes)).toMatch(/MB$/);
    app.control.release();
    await restarted(app);
    // Step 3: no external service, and offline it works, also an emoji never seen on the device.
    expect(external.filter((u) => !/cleardot\.gif/.test(u))).toEqual([]);
    await app.ctx.setOffline(true);
    await page.reload();
    await expect(row(page, "Regar")).toBeVisible();
    await openTask(page, "Regar");
    await openSelector(page);
    await page.locator("input.search").fill("tiburón");
    await expect(selectorEmoji(page).locator(".tabpanel button.emoji").first()).toBeVisible();
    expect(external.filter((u) => !/cleardot\.gif/.test(u))).toEqual([]);
  } finally {
    await app.close();
  }
});

test("Flow 13 step 1: a build that changes neither shows only the precache, without the set", async ({ browser }) => {
  test.setTimeout(120_000);
  const app = await installedApp(browser, { change: "same", percent: 0 });
  try {
    expect(app.total()).toBeLessThan(1_000_000);
    app.control.hold(app.unstored.filter((p) => p !== "/"));
    app.publish();
    await app.page.reload();
    await expect(updateIcon(app.page)).toBeVisible();
    await expect(app.page.getByText(sizeText(app.total()), { exact: true })).toBeVisible();
    await expect(app.page.getByText(/KB$/)).toBeVisible();
  } finally {
    await app.close();
  }
});

test("Flow 13 step 4: once Noto is stored the memory of the cap is forgotten", async ({ browser }) => {
  test.setTimeout(240_000);
  const app = await installedApp(browser, { change: "set", percent: 0 });
  try {
    const { page } = app;
    const key = "tareas-hogar:tope-de-noto";
    // The situation of the cap: Noto is not on the device and does not arrive in 10 s.
    await page.evaluate(() => caches.delete("tareas-hogar-fuentes"));
    const noto = "/fuentes/noto-color-emoji-emoji-400-normal.woff2";
    app.control.hold([noto]);
    const opening = await reloadStopped(page);
    await opening.staysA(9.9);
    await opening.goesA(10.2);
    await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), key)).not.toBeNull();
    // Once Noto is stored the memory is forgotten.
    await page.clock.resume();
    app.control.release();
    await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), key), { timeout: 30_000 }).toBeNull();
    // The new build that changes the set: the update screen downloads it, the app restarts, and nothing is remembered.
    app.publish();
    await page.reload();
    await restarted(app);
    expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
  } finally {
    await app.close();
  }
});
