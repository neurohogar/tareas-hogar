import { cpSync, createReadStream, existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { dirname, extname, join } from 'node:path';
import { expect, type Page } from '@playwright/test';

// Two builds served from the same origin (port 4174), to simulate a new version being published.

export const ORIGIN_VERSIONS = 'http://127.0.0.1:4174';

const KINDS: Record<string, string> = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json',
	'.png': 'image/png',
	'.svg': 'image/svg+xml',
	'.webmanifest': 'application/manifest+json',
	'.woff2': 'font/woff2'
};

/**
 * What the version server can be told to do with the requests it receives, whoever makes them (the page or the
 * service worker: `page.route` does not see the latter).
 */
export interface Control {
	/** Every path requested, in order. */
	requests: string[];
	/** Requests to these paths are held without a response until `release` (or cut by `cutHeld`). */
	hold(paths: Iterable<string>): void;
	/** Requests to these paths are cut with a network error until `repair`. */
	cut(paths: Iterable<string>): void;
	repair(paths: Iterable<string>): void;
	/** Lets the held requests and any future ones continue. */
	release(): void;
	/** Cuts the held requests with a network error; future ones continue. */
	cutHeld(): void;
	/** `_app/version.json`: held without a response (`'hold'`), cut (`'cut'`) or answered (`'now'`). */
	answer(mode: 'now' | 'hold' | 'cut'): void;
	/** Lets the held answers go. */
	releaseAnswer(): void;
	/** How many times `path` was requested. */
	count(path: string): number;
}

const VERSION_FILE = '/_app/version.json';

export function createControl(): Control & { decide(path: string): Promise<'go' | 'cut'> } {
	const held = new Set<string>();
	const cut = new Set<string>();
	let answer: 'now' | 'hold' | 'cut' = 'now';
	let waiting: ((d: 'go' | 'cut') => void)[] = [];
	let waitingAnswer: ((d: 'go' | 'cut') => void)[] = [];
	const requests: string[] = [];
	return {
		requests,
		hold: (paths) => [...paths].forEach((p) => held.add(p)),
		cut: (paths) => [...paths].forEach((p) => cut.add(p)),
		repair: (paths) => [...paths].forEach((p) => cut.delete(p)),
		release() {
			held.clear();
			waiting.splice(0).forEach((f) => f('go'));
		},
		cutHeld() {
			held.clear();
			waiting.splice(0).forEach((f) => f('cut'));
		},
		answer: (mode) => {
			answer = mode;
		},
		releaseAnswer() {
			answer = 'now';
			waitingAnswer.splice(0).forEach((f) => f('go'));
		},
		count: (path) => requests.filter((p) => p === path).length,
		decide(path) {
			requests.push(path);
			if (path === VERSION_FILE) {
				if (answer === 'cut') return Promise.resolve('cut');
				if (answer === 'hold') return new Promise((ok) => waitingAnswer.push(ok));
				return Promise.resolve('go');
			}
			if (cut.has(path)) return Promise.resolve('cut');
			if (held.has(path)) return new Promise((ok) => waiting.push(ok));
			return Promise.resolve('go');
		}
	};
}

/** Serves `status.dir`; changing `status.dir` publishes another build. With a `control`, requests can be held, cut or counted. */
export function serve(status: { dir: string }, control = createControl()): Promise<Server & { control: Control }> {
	const server = createServer(async (req, res) => {
		const path = decodeURIComponent((req.url ?? '/').split('?')[0]);
		const decision = await control.decide(path);
		if (decision === 'cut') return void req.socket.destroy();
		let file = join(status.dir, path);
		if (!existsSync(file) || !statSync(file).isFile()) file = join(status.dir, 'index.html');
		res.writeHead(200, { 'content-type': KINDS[extname(file)] ?? 'application/octet-stream' });
		createReadStream(file).on('error', () => res.destroy()).pipe(res);
	});
	return new Promise((ok) => server.listen(4174, '127.0.0.1', () => ok(Object.assign(server, { control }))));
}

export const versionOf = (dir: string): string => JSON.parse(readFileSync(join(dir, '_app/version.json'), 'utf8')).version;

/** The app's caches, one per version; the fonts cache survives versions (spec §6.6) and does not count. */
export const cachesOf = (p: Page) =>
	p.evaluate(() => caches.keys().then((keys) => keys.filter((c) => c !== 'tareas-hogar-fuentes')));

/** Only the cache of `version` is left (plus the fonts): the old ones go once the new version has started, a moment after the restart. */
export const onlyCacheIs = (p: Page, version: string) =>
	expect
		.poll(() => cachesOf(p).catch(() => [] as string[]) /* the restart's reload may still be navigating */, { timeout: 30_000 })
		.toEqual([`tareas-hogar-${version}`]);

export const hasVersionWaiting = (p: Page) =>
	p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => !!r?.waiting));

const FONTS_FOLDER = '/fuentes/';
const NOTO_NAME = 'noto-color-emoji-emoji-400-normal.woff2';
const ATKINSON_NAME = 'atkinson-hyperlegible-next-latin-400-normal.woff2';

const walk = (dir: string): string[] =>
	(readdirSync(dir, { recursive: true }) as string[]).filter((a) => statSync(join(dir, a)).isFile());

const filesJs = (dir: string): string[] => walk(dir).filter((a) => a.endsWith('.js')).map((a) => join(dir, a));

/** A string from the minified code with its quotes, which depending on the minifier are ", ' or `. */
const QUOTE = '(["\'`])';

const codeOf = (target: string): string =>
	filesJs(join(target, '_app/immutable')).map((a) => readFileSync(a, 'utf8')).join();

const TEXT = /\.(js|css|html|json|webmanifest)$/;

/** Text files of a build, by path: where a change of name or of content has to be written. */
const textFiles = (target: string): string[] => walk(target).filter((a) => TEXT.test(a)).map((a) => join(target, a));

/**
 * Changes a text in the app code and makes the change reach the devices: a device that stores a Vite file by its
 * name does not download it again (the files never change under a name), so the changed files and every file that
 * imports them get another name, written in every file of the build that mentions them. Fails if the text was
 * not there: this way a change in the build does not go unnoticed.
 */
function changeCode(target: string, changes: [old: string, updated: string][], suffix: string): void {
	const immutable = join(target, '_app/immutable');
	const changed = new Set<string>();
	for (const [old, updated] of changes) {
		const withText = filesJs(immutable).filter((a) => readFileSync(a, 'utf8').includes(old));
		if (withText.length === 0) throw new Error(`the build does not contain ${old}`);
		for (const a of withText) {
			writeFileSync(a, readFileSync(a, 'utf8').replaceAll(old, updated));
			changed.add(a);
		}
	}
	const names = new Map<string, string>();
	const base = (a: string) => a.slice(a.lastIndexOf('/') + 1);
	const renamed = new Set(changed);
	for (let grew = true; grew; ) {
		grew = false;
		for (const a of filesJs(immutable)) {
			if (renamed.has(a)) continue;
			const text = readFileSync(a, 'utf8');
			if ([...renamed].some((r) => text.includes(base(r)))) (renamed.add(a), (grew = true));
		}
	}
	for (const a of renamed) names.set(base(a), base(a).replace(/\.js$/, `-${suffix}.js`));
	for (const file of textFiles(target)) {
		const text = readFileSync(file, 'utf8');
		let updated = text;
		for (const [from, to] of names) updated = updated.replaceAll(from, to);
		if (updated !== text) writeFileSync(file, updated);
	}
	for (const a of renamed) renameSync(a, join(dirname(a), names.get(base(a))!));
}

/** The fingerprint with which the code names a font file (the page and the service worker read it). */
function fingerprintOf(target: string, name: string): string {
	const found = codeOf(target).match(new RegExp(`${QUOTE}${name.replaceAll('.', '\\.')}\\1:${QUOTE}(\\w+)\\2`))?.[3];
	if (found === undefined) throw new Error(`the build does not declare the fingerprint of ${name}`);
	return found;
}

/** Every file of the build as `files` of `_app/version.json` lists them: the app, the Vite files and those of `static/`. */
export function filesOf(dir: string): { path: string; size: number }[] {
	return walk(dir)
		.filter((a) => a !== '_app/version.json' && a !== 'service-worker.js' && !a.endsWith('.map'))
		.map((a) => ({ path: a === 'index.html' ? '/' : `/${a}`, size: statSync(join(dir, a)).size }));
}

/** The number of a version, as `_app/version.json` has it. */
export const numberOf = (dir: string): number => JSON.parse(readFileSync(join(dir, '_app/version.json'), 'utf8')).number;

/** Writes `_app/version.json` with the version, the number and the sizes of the files. */
export function writeVersionFile(dir: string, version: string, number: number, files = filesOf(dir)): void {
	writeFileSync(join(dir, '_app/version.json'), JSON.stringify({ version, number, files }));
}

const HOUR_MS = 3_600_000;

/** Another version: its service worker installs and waits, and the page it serves says it is the new one. The hours are what tells it apart in the date. */
function changeVersion(origin: string, target: string, hours: number): void {
	const version = versionOf(origin);
	const other = String(Number(version) + hours * HOUR_MS);
	for (const file of [join(target, 'service-worker.js'), join(target, 'index.html')])
		writeFileSync(file, readFileSync(file, 'utf8').replaceAll(version, other));
	writeVersionFile(target, other, numberOf(origin));
}

/**
 * From build `origin` derives in `target` the version prior to the bundled font: without the font files,
 * with the page requesting them at a path that does not exist (they never arrive) and with another version.
 * No rebuild is needed, so the 4173 preview stays up.
 */
export function versionWithoutFonts(origin: string, target: string): void {
	cpSync(origin, target, { recursive: true });
	rmSync(join(target, 'fuentes'), { recursive: true });
	const folder = codeOf(target).match(new RegExp(`${QUOTE}${FONTS_FOLDER}\\1`))?.[0];
	if (folder === undefined) throw new Error(`the build does not contain ${FONTS_FOLDER}`);
	changeCode(target, [[folder, folder.replace(FONTS_FOLDER, '/sin-fuentes/')]], 'sf');
	changeVersion(origin, target, 1);
}

/** A new version that touches neither the font nor the emoji set. */
export function versionWithSameFonts(origin: string, target: string): void {
	cpSync(origin, target, { recursive: true });
	changeVersion(origin, target, 2);
}

/** What changes a font: its fingerprint, in the page and in the service worker (vite.config.ts). The file's content is the same. */
function versionWithOtherFingerprint(origin: string, target: string, name: string, hours: number): void {
	cpSync(origin, target, { recursive: true });
	const fingerprint = fingerprintOf(target, name);
	const other = fingerprint.replace(/^./, (c) => (c === '0' ? '1' : '0'));
	changeCode(target, [[fingerprint, other]], `f${hours}`);
	const worker = join(target, 'service-worker.js');
	writeFileSync(worker, readFileSync(worker, 'utf8').replaceAll(fingerprint, other));
	changeVersion(origin, target, hours);
}

/** A new version whose emoji set changed: what changes is the fingerprint of its content. */
export const versionWithOtherSet = (origin: string, target: string) => versionWithOtherFingerprint(origin, target, NOTO_NAME, 3);

/** A new version whose font (Atkinson 400) changed. */
export const versionWithOtherFont = (origin: string, target: string) => versionWithOtherFingerprint(origin, target, ATKINSON_NAME, 4);

/**
 * What the device downloads of `target` when it has `origin`: the app, the files of `static/` that are not fonts,
 * the Vite files that `origin` does not have and the fonts named in `changedFonts` (the others are stored).
 */
export function toDownload(origin: string, target: string, changedFonts: string[] = []): string[] {
	const stored = new Set(filesOf(origin).map((f) => f.path));
	return filesOf(target)
		.map((f) => f.path)
		.filter((path) => {
			if (path === '/') return true;
			if (path.startsWith(FONTS_FOLDER) && path.endsWith('.woff2')) return changedFonts.some((n) => path.endsWith(n));
			return !path.startsWith('/_app/immutable/') || !stored.has(path);
		});
}

/**
 * Makes the download of `target` (the paths `unstored`) split so that the app (`/`, the first file the service worker
 * downloads) is `percent` % of it: holding every other file stops the progress exactly there. Only the sizes
 * written in `_app/version.json` change (the service worker reads them to measure the progress).
 */
export function shapeDownload(target: string, unstored: string[], percent: number): { total: number } {
	const files = filesOf(target);
	const rest = files.filter((f) => f.path !== '/' && unstored.includes(f.path)).reduce((sum, f) => sum + f.size, 0);
	let first = Math.round((rest * percent) / (100 - percent));
	while (Math.floor((first * 100) / (rest + first)) < percent) first++;
	while (Math.floor((first * 100) / (rest + first)) > percent) first--;
	const { version, number } = JSON.parse(readFileSync(join(target, '_app/version.json'), 'utf8'));
	writeVersionFile(target, version, number, files.map((f) => (f.path === '/' ? { ...f, size: first } : f)));
	return { total: rest + first };
}

/** The size, in bytes, of what the device downloads according to the `_app/version.json` of `target`. */
export function sizeOfDownload(target: string, unstored: string[]): number {
	const sizes = new Map(JSON.parse(readFileSync(join(target, '_app/version.json'), 'utf8')).files.map((f: { path: string; size: number }) => [f.path, f.size]));
	return unstored.reduce((sum, path) => sum + ((sizes.get(path) as number | undefined) ?? 0), 0);
}

export const NOTO = NOTO_NAME;
export const ATKINSON = ATKINSON_NAME;
