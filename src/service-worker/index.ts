// Spec §8: precaches the static build to open offline on any
// route. The new version installs in the background and waits: it activates (and deletes
// the old cache) when no page of the previous version is left, that is,
// the next time the app is opened, or when the page asks for it («Actualizar», spec §6.8).
//
// An installed version that is replaced (spec §6.8) downloads its files one by one, in the order of
// the precache, with the sizes of `_app/version.json`, and reports the bytes stored to the pages; it
// resumes by itself from what is stored. The very first install keeps the plain precache.
//
// The fonts are not precached: if one file fails, `addAll` cancels the
// whole install (§8). The page downloads and stores them (adapters/fonts.ts)
// in its own cache, which survives the versions that do not change them (§6.6).
import { version } from '$app/env';
import { immutable, assets } from '$app/manifest';
import { asset } from '$app/paths';
import { FONT_CACHE, FIRST_RETRY_IN_MS, fontPath, isFontFile, keyInCache, nextWait, replacedKeys } from '#lib/core/bundled-fonts.ts';
import { downloadBytes, type Download } from '#lib/core/version-info.ts';

/** For each font file, the fingerprint of its contents (vite.config.ts). */
declare const __FONT_FINGERPRINTS__: Record<string, string>;

const sw = self as unknown as ServiceWorkerGlobalScope;
const CACHE = `tareas-hogar-${version}`;
/** The adapter-static fallback: the app that serves any route. */
const APP = '/';
/** The Vite files: the manifest gives them relative to the base, which in this app is the root. */
const build = immutable.map(({ path }) => `/${path}`);
/** The files of `static/`. */
const files = assets.map(({ path }) => asset(path));

/** The version's files, in the order they are downloaded; the fonts too (the update downloads them, spec §6.8). */
const everything = [APP, ...build, ...files];
/** Where the progress of the download is kept, so that a restarted worker still knows it. */
const PROGRESS_KEY = '/_app/update-progress.json';
const VERSION_FILE = '/_app/version.json';

sw.addEventListener('install', (evento) => {
	evento.waitUntil(sw.registration.active ? installUpdate() : installFirst());
});

function installFirst(): Promise<void> {
	return caches.open(CACHE).then((cache) => cache.addAll([APP, ...build, ...files.filter((archivo) => !isFontFile(archivo))]));
}

/** What the download has stored: its size is fixed on the first attempt and kept across retries. */
let progress: Download | undefined;
let retryNow: (() => void) | undefined;

async function installUpdate(): Promise<void> {
	const cache = await caches.open(CACHE);
	progress = await readProgress(cache);
	for (let wait = FIRST_RETRY_IN_MS; ; wait = nextWait(wait)) {
		try {
			await downloadVersion(cache);
			return;
		} catch {
			await waitToRetry(wait);
		}
	}
}

function waitToRetry(waitInMs: number): Promise<void> {
	return new Promise((resolve) => {
		const timeout = setTimeout(done, waitInMs);
		function done() {
			clearTimeout(timeout);
			retryNow = undefined;
			resolve();
		}
		retryNow = done;
	});
}

async function readProgress(cache: Cache): Promise<Download | undefined> {
	const saved = await cache.match(PROGRESS_KEY);
	return saved ? ((await saved.json()) as Download) : undefined;
}

async function reportProgress(cache: Cache, download: Download): Promise<void> {
	progress = download;
	await cache.put(PROGRESS_KEY, new Response(JSON.stringify(download)));
	const pages = await sw.clients.matchAll({ includeUncontrolled: true, type: 'window' });
	pages.forEach((page) => page.postMessage({ type: 'update-progress', ...download }));
}

async function sizesOfTheVersion(): Promise<Map<string, number>> {
	const response = await fetch(VERSION_FILE, { cache: 'no-store' });
	if (!response.ok) throw new Error(`Could not read ${VERSION_FILE}: ${response.status}`);
	const { files: listed } = (await response.json()) as { files: { path: string; size: number }[] };
	return new Map(listed.map(({ path, size }) => [path, size]));
}

const fontName = (path: string): string => path.slice(fontPath('').length);
const fontKey = (path: string): string => keyInCache(fontName(path), __FONT_FINGERPRINTS__[fontName(path)]);

/** A file the device already has: in this version's cache, in an earlier version's (the Vite files never change under a name) or, for a font, in the fonts cache. */
async function alreadyStored(path: string, cache: Cache): Promise<boolean> {
	if (isFontFile(path)) return !!(await (await caches.open(FONT_CACHE)).match(fontKey(path)));
	if (await cache.match(path)) return true;
	const earlier = build.includes(path) ? await caches.match(path) : undefined;
	if (earlier) await cache.put(path, earlier);
	return !!earlier;
}

async function download(path: string, cache: Cache): Promise<void> {
	const response = await fetch(path, { cache: 'no-cache' });
	if (!response.ok || (response.headers.get('content-type') ?? '').startsWith('text/html') !== (path === APP)) {
		throw new Error(`Could not fetch ${path}: ${response.status}`);
	}
	if (isFontFile(path)) await (await caches.open(FONT_CACHE)).put(fontKey(path), response);
	else await cache.put(path, response);
}

async function downloadVersion(cache: Cache): Promise<void> {
	const sizes = await sizesOfTheVersion();
	const stored = new Set<string>();
	for (const path of everything) if (await alreadyStored(path, cache)) stored.add(path);
	const entries = everything.map((path) => ({ path, size: sizes.get(path) ?? 0 }));
	progress ??= { total: downloadBytes(entries, stored), stored: 0 };
	await reportProgress(cache, progress);
	for (const { path, size } of entries.filter(({ path }) => !stored.has(path))) {
		await download(path, cache);
		await reportProgress(cache, { total: progress.total, stored: Math.min(progress.total, progress.stored + size) });
	}
	await reportProgress(cache, { total: progress.total, stored: progress.total });
}

sw.addEventListener('message', (evento) => {
	const { type } = (evento.data ?? {}) as { type?: string };
	if (type === 'skip-waiting') void sw.skipWaiting();
	if (type === 'retry') retryNow?.();
	if (type === 'started' && cleansFor((evento.data as { version?: string }).version)) evento.waitUntil(dropOldVersions());
	if (type === 'get-progress') evento.waitUntil(answerProgress(evento.source));
});

async function answerProgress(source: ExtendableMessageEvent['source']): Promise<void> {
	const known = progress ?? (await readProgress(await caches.open(CACHE)));
	source?.postMessage({ type: 'update-progress', ...(known ?? { total: 0, stored: 0 }), known: !!known });
}

// The old caches are not deleted here: a page that still runs the old version (the person canceled the
// browser confirmation of «Actualizar» after the worker took over) keeps finding its files. They go when a
// page of this version says it started (`started`, below).
sw.addEventListener('activate', (evento) => {
	evento.waitUntil(dropReplacedFonts());
});

/**
 * Only a page of this very version cleans, and never while a newer worker is still installing or waiting:
 * the cache it fills must not be deleted from under it.
 */
function cleansFor(pageVersion: string | undefined): boolean {
	return pageVersion === version && !sw.registration.installing && !sw.registration.waiting;
}

/** A page of this version is running: the caches of the earlier versions are not needed any more. */
async function dropOldVersions(): Promise<void> {
	const names = await caches.keys();
	await Promise.all(names.filter((name) => name !== CACHE && name !== FONT_CACHE).map((name) => caches.delete(name)));
}

/** The fonts a version stored under their new key leave the entries of the old ones: the page deletes them only when it saves a font itself. */
async function dropReplacedFonts(): Promise<void> {
	const fonts = await caches.open(FONT_CACHE);
	const urls = (await fonts.keys()).map(({ url }) => url);
	for (const path of files.filter(isFontFile)) {
		const key = fontKey(path);
		if (urls.some((url) => url.endsWith(key))) await Promise.all(replacedKeys(urls, fontName(path), key).map((old) => fonts.delete(old)));
	}
}

sw.addEventListener('fetch', (evento) => {
	const { request } = evento;
	const url = new URL(request.url);
	// HEAD too: the emoji picker queries the ETag of its catalog, which is in the cache.
	if (!['GET', 'HEAD'].includes(request.method) || url.origin !== sw.location.origin) return;
	if (isFontFile(url.pathname)) return;
	evento.respondWith(responder(request, url));
});

async function responder(request: Request, url: URL): Promise<Response> {
	const cache = await caches.open(CACHE);
	const navigating = request.mode === 'navigate';
	// A page of an earlier version under this worker still finds its files in the caches that remain.
	const guardado = (await cache.match(navigating ? APP : url.pathname)) ?? (navigating ? undefined : await caches.match(url.pathname));
	if (!guardado) return fetch(request);
	return request.method === 'HEAD' ? sinCuerpo(guardado) : guardado;
}

/** The response to a HEAD: the same headers as the stored one, without a body. */
function sinCuerpo(respuesta: Response): Response {
	return new Response(null, { status: respuesta.status, statusText: respuesta.statusText, headers: respuesta.headers });
}
