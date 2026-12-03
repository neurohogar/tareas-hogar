import { expect, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { controlled, create, enter, openMenu, row, setClock } from "./support";
import {
  ATKINSON,
  NOTO,
  ORIGIN_VERSIONS,
  createControl,
  numberOf,
  serve,
  shapeDownload,
  sizeOfDownload,
  toDownload,
  versionOf,
  versionWithOtherFont,
  versionWithOtherSet,
  versionWithSameFonts,
  writeVersionFile,
  type Control,
} from "./versions-support";

// Helpers for the qa/update-screen.md procedure: an installed app on the old build, a new build to publish,
// and the elements of the update screen, the notice and the «Versión» dialog.

export const HOUR = "2026-07-15T08:00:00";
export const PHONE = { width: 390, height: 844 };
export const WIDE = { width: 1280, height: 800 };
const ZONE = "America/Argentina/Buenos_Aires";

// ---------------------------------------------------------------------------
// What the interface shows
// ---------------------------------------------------------------------------

export const pending = (page: Page) => page.getByRole("heading", { name: "Pendientes", level: 1 });
/** The update screen is recognized by its icon. */
export const updateIcon = (page: Page) => page.getByRole("img", { name: "Actualizando" });
export const continueButton = (page: Page) => page.getByRole("button", { name: "Continuar sin actualizar", exact: true });
export const bar = (page: Page) => page.getByRole("progressbar", { name: "Progreso de la descarga" });
export const versionNotice = (page: Page) => page.getByRole("status").filter({ hasText: "Hay una versión nueva" });
export const updateButton = (page: Page) => versionNotice(page).getByRole("button", { name: "Actualizar", exact: true });
export const undoNotice = (page: Page) =>
  page.getByRole("status").filter({ has: page.getByRole("button", { name: "Deshacer" }) });
export const versionDialog = (page: Page) => page.getByRole("dialog", { name: "Versión" });
export const strip = (page: Page) => page.getByText("Sin conexión", { exact: true });

/** Opens the menu and taps «Versión»: the dialog opens. */
export async function openVersion(page: Page) {
  await openMenu(page);
  await page.getByRole("menuitem", { name: "Versión", exact: true }).click();
  await expect(versionDialog(page)).toBeVisible();
}

export async function closeVersion(page: Page) {
  await versionDialog(page).getByRole("button", { name: "Cerrar", exact: true }).click();
  await expect(versionDialog(page)).toHaveCount(0);
}

/** The lines of the dialog, by their label. */
export async function versionLines(page: Page): Promise<Record<string, string>> {
  const lines = await versionDialog(page).getByRole("listitem").allInnerTexts();
  return Object.fromEntries(lines.map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]));
}

// ---------------------------------------------------------------------------
// Texts the contract defines (computed here, not read from the app)
// ---------------------------------------------------------------------------

/** «Versión 412 · 24 de noviembre de 2026 · 11:20»: local time, month in words, 24 h. */
export function labelOf(number: number, version: string): string {
  const built = new Date(Number(version));
  const date = new Intl.DateTimeFormat("es-AR", { timeZone: ZONE, day: "numeric", month: "long", year: "numeric" }).format(built);
  const time = new Intl.DateTimeFormat("es-AR", { timeZone: ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(built);
  return `Versión ${number} · ${date} · ${time}`;
}

/** «1,4 MB» (one decimal, a comma, cut) or «512 KB» below a megabyte. */
export function sizeText(bytes: number): string {
  if (bytes < 1_000_000) return `${Math.floor(bytes / 1000)} KB`;
  const tenths = Math.floor(bytes / 100_000);
  return `${Math.floor(tenths / 10)},${tenths % 10} MB`;
}

/** The update screen shows what the contract says, from top to bottom. */
export async function expectScreen(
  page: Page,
  expected: { percent: number; bytes: number; current: string; latest: string },
) {
  await expect(updateIcon(page)).toBeVisible();
  await expect(page.getByText(`Descargando ${expected.percent} %`, { exact: true })).toBeVisible();
  await expect(bar(page)).toHaveAttribute("aria-valuenow", String(expected.percent));
  await expect(page.getByText(`${expected.percent} %`, { exact: true }).last()).toBeVisible();
  await expect(page.getByText(sizeText(expected.bytes), { exact: true })).toBeVisible();
  await expect(page.getByText(`Actual: ${expected.current}`, { exact: true })).toBeVisible();
  await expect(page.getByText(`Última: ${expected.latest}`, { exact: true })).toBeVisible();
  await expect(continueButton(page)).toBeVisible();
  // It has no other button: any other one in the page is under the screen.
  for (const other of await page.getByRole("button").all())
    if ((await other.innerText()) !== "Continuar sin actualizar") expect(await notCovered(other)).toBe(false);
}

/** Orders: the vertical position of each element (top to bottom). */
export async function ys(...locators: Locator[]): Promise<number[]> {
  return Promise.all(locators.map(async (l) => (await l.boundingBox())!.y));
}

/**
 * An element is not covered: `elementFromPoint` at its four corners (moved a fifth of its size inward: a round
 * or rounded corner does not answer at the very corner) and its center returns it or a descendant.
 */
export async function notCovered(l: Locator): Promise<boolean> {
  return l.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const [dx, dy] = [r.width * 0.2, r.height * 0.2];
    const points = [
      [r.left + dx, r.top + dy],
      [r.right - dx, r.top + dy],
      [r.left + dx, r.bottom - dy],
      [r.right - dx, r.bottom - dy],
      [r.left + r.width / 2, r.top + r.height / 2],
    ];
    return points.every(([x, y]) => {
      const top = document.elementFromPoint(x, y);
      return !!top && (top === el || el.contains(top));
    });
  });
}

// ---------------------------------------------------------------------------
// Moments
// ---------------------------------------------------------------------------

/** Comes back from the background: hidden, then visible. The app stays as it was, without reloading. */
export function comeBack(page: Page) {
  return page.evaluate(() => {
    for (const status of ["hidden", "visible"]) {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => status });
      document.dispatchEvent(new Event("visibilitychange"));
    }
  });
}

/** Counts how many times the document was navigated (a restart is a new navigation). */
export const markPage = (page: Page) => page.evaluate(() => ((window as unknown as { qaMark: number }).qaMark = 1));
export const isSamePage = (page: Page) =>
  page.evaluate(() => (window as unknown as { qaMark?: number }).qaMark === 1);

/** Stops the simulated clock at exactly `HOUR` (08:00:00): the timers wait for what the script lets run. */
export async function freezeAtHour(page: Page) {
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(new Date(now + 500));
  await page.clock.setSystemTime(new Date(HOUR));
}

// ---------------------------------------------------------------------------
// The installed app and the new build
// ---------------------------------------------------------------------------

export type Change = "same" | "set" | "font";

const ROOT = join(process.cwd(), "tmp", "update-screen");
const derived = { same: versionWithSameFonts, set: versionWithOtherSet, font: versionWithOtherFont };
const CHANGED = { same: [], set: [NOTO], font: [ATKINSON] };
let oldTaken = false;
const built = new Map<Change, { old: string; fresh: string; unstored: string[] }>();

/** Two builds on disk: the old one (a copy of the current build) and the new one derived from it. Made once per kind. */
function builds(change: Change) {
  const known = built.get(change);
  if (known && existsSync(known.fresh)) return known;
  const old = join(ROOT, "old");
  const fresh = join(ROOT, change);
  // The old build is a copy of the current build, taken once by each process (a rebuild in between must not leave a stale one).
  if (!oldTaken || !existsSync(old)) {
    rmSync(ROOT, { recursive: true, force: true });
    mkdirSync(ROOT, { recursive: true });
    cpSync(join(process.cwd(), "build"), old, { recursive: true });
    oldTaken = true;
    built.clear();
  }
  rmSync(fresh, { recursive: true, force: true });
  derived[change](old, fresh);
  const made = { old, fresh, unstored: toDownload(old, fresh, CHANGED[change]) };
  built.set(change, made);
  return made;
}

export interface App {
  ctx: BrowserContext;
  page: Page;
  control: Control;
  old: string;
  fresh: string;
  /** The paths the device downloads from the new build. */
  unstored: string[];
  /** The size of that download, as `_app/version.json` of the new build says. */
  total: () => number;
  /** The old and the new version as the screens write them. */
  current: string;
  latest: string;
  /** Makes the new build the one the server serves. */
  publish: () => void;
  /** Holds the new version at its first file (the app): every other file waits for `release`. */
  holdAtPercent: () => void;
  close: () => Promise<void>;
}

export interface Options {
  change?: Change;
  viewport?: { width: number; height: number };
  /** The app is the one of the new build's download shaped so that holding stops the progress at this percent. */
  percent?: number;
  /** A task `Regar` is created. */
  task?: boolean;
  /** The clock is installed (the page runs with the simulated clock). */
  clock?: boolean;
  /** Signed in (the default); without a session the page is the sign-in screen. */
  session?: boolean;
}

/**
 * **Installed app**: the old build served, the service worker controlling the page, the fonts and the set stored,
 * and the new build ready to publish. The page is on Pendientes.
 */
export async function installedApp(browser: Browser, options: Options = {}): Promise<App> {
  const { change = "same", viewport = PHONE, percent = 45, task = true, clock = true, session = true } = options;
  const { old, fresh, unstored } = builds(change);
  if (percent) shapeDownload(fresh, unstored, percent);
  else writeVersionFile(fresh, versionOf(fresh), numberOf(fresh));
  const status = { dir: old };
  const control = createControl();
  const server = await serve(status, control);
  const ctx = await browser.newContext({
    baseURL: ORIGIN_VERSIONS,
    locale: "es-AR",
    timezoneId: ZONE,
    viewport,
    hasTouch: viewport.width < 600,
    serviceWorkers: "allow",
  });
  const page = await ctx.newPage();
  if (session) {
    await enter(page);
    if (task) await create(page, { title: "Regar", kind: "No se repite" });
    if (task) await expect(row(page, "Regar")).toBeVisible();
    await controlled(page);
    await expect(pending(page)).toBeVisible();
  } else {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Entrar con Google" })).toBeVisible();
    await controlled(page);
  }
  await storedFonts(page);
  if (clock && session) await setClock(page, HOUR);
  return {
    ctx,
    page,
    control,
    old,
    fresh,
    unstored,
    total: () => sizeOfDownload(fresh, unstored),
    current: labelOf(numberOf(old), versionOf(old)),
    latest: labelOf(numberOf(fresh), versionOf(fresh)),
    publish: () => {
      status.dir = fresh;
    },
    holdAtPercent: () => control.hold(unstored.filter((p) => p !== "/")),
    close: async () => {
      // Requests still held would keep the browser from closing.
      control.release();
      control.releaseAnswer();
      await ctx.close().catch(() => {});
      server.closeAllConnections();
      server.close();
    },
  };
}

/** The fonts and the emoji set are stored on the device (Atkinson and Noto). */
export async function storedFonts(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const urls = (await (await caches.open("tareas-hogar-fuentes")).keys()).map((r) => r.url);
        return { atkinson: urls.filter((u) => u.includes("atkinson")).length, noto: urls.filter((u) => u.includes("noto")).length };
      }),
    )
    .toEqual({ atkinson: 6, noto: 1 });
}

/** The percentage the bar shows now. */
export async function percentNow(page: Page): Promise<number> {
  return Number(await bar(page).getAttribute("aria-valuenow"));
}

/** Publishes the new build held at 45 % and opens the app: the update screen appears over the loading screen. */
export async function openWithHeldUpdate(app: App) {
  app.holdAtPercent();
  app.publish();
  await app.page.reload();
  await expect(updateIcon(app.page)).toBeVisible();
  await expect(bar(app.page)).toHaveAttribute("aria-valuenow", "45");
}

/** The page of the restart: a new document controlled by the new worker and showing Pendientes. */
export async function restarted(app: App) {
  await expect(async () => {
    expect(await isSamePage(app.page)).toBe(false);
  }).toPass();
  // A clock stopped by the script stays stopped in the new document: the loading screen needs it to run.
  await app.page.clock.resume().catch(() => {});
  await expect(pending(app.page)).toBeVisible();
}

export const readVersionFile = (dir: string) => JSON.parse(readFileSync(join(dir, "_app/version.json"), "utf8"));

/** The download is complete in the background and the notice is in view: «Continuar sin actualizar» on the held screen, then release. */
export async function noticeShown(app: App) {
  await openWithHeldUpdate(app);
  await continueButton(app.page).click();
  await expect(updateIcon(app.page)).toHaveCount(0);
  app.control.release();
  await expect(versionNotice(app.page)).toBeVisible();
}
