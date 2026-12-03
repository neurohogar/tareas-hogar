// Spec §6.8: the messages between the page and the service worker (src/service-worker/index.ts),
// which downloads the new version and reports the bytes stored; and the restart in the new version.
import type { Download } from '#lib/core/version-info.ts';

/** A version is installed when a service worker controls this page: the first time on a device none does. */
export function hasInstalledVersion(): boolean {
	return 'serviceWorker' in navigator && navigator.serviceWorker.controller !== null;
}

/** The worker that controlled this page when it loaded: if it is another one now, the new version already took over. */
const controllerAtLoad = 'serviceWorker' in navigator ? navigator.serviceWorker.controller : null;

/** Another window installed and applied the new version: this page still runs the old one, with nothing left to download. */
export function newVersionAlreadyActive(): boolean {
	return controllerAtLoad !== null && navigator.serviceWorker.controller !== controllerAtLoad;
}

async function registration(): Promise<ServiceWorkerRegistration | undefined> {
	return 'serviceWorker' in navigator ? navigator.serviceWorker.getRegistration() : undefined;
}

/** The worker of the new version: still downloading or already waiting for the restart. */
const newWorker = (reg: ServiceWorkerRegistration): ServiceWorker | null => reg.installing ?? reg.waiting;

/** Reports the progress of the new version's download each time the worker sends it. Returns how to stop. */
export function observeDownload(onProgress: (download: Download, known: boolean) => void): () => void {
	if (!('serviceWorker' in navigator)) return () => {};
	const onMessage = ({ data }: MessageEvent) => {
		if (data?.type === 'update-progress') onProgress({ total: data.total, stored: data.stored }, data.known !== false);
	};
	navigator.serviceWorker.addEventListener('message', onMessage);
	return () => navigator.serviceWorker.removeEventListener('message', onMessage);
}

/** Asks the worker to check for a new version and report its download; the download resumes by itself if it was cut. */
export async function startDownload(): Promise<boolean> {
	const reg = await registration();
	if (!reg) return false;
	// `update()` does not return while a worker is still installing: with a download already going on it is not waited for.
	const updating = reg.update().catch(() => undefined);
	if (!newWorker(reg)) await updating;
	newWorker(reg)?.postMessage({ type: 'get-progress' });
	watchFailure(reg);
	return newWorker(reg) !== null;
}

/** A worker that ends without finishing (the browser stopped it) is replaced by asking again. */
function watchFailure(reg: ServiceWorkerRegistration): void {
	const installing = reg.installing;
	installing?.addEventListener('statechange', () => {
		if (installing.state === 'redundant' && !reg.waiting) setTimeout(() => void startDownload(), 5000);
	});
}

/** The connection returned: the worker tries again at once instead of waiting for its next attempt. */
export async function retryDownload(): Promise<void> {
	const reg = await registration();
	if (!reg || !newWorker(reg)) {
		await startDownload();
		return;
	}
	newWorker(reg)?.postMessage({ type: 'retry' });
}

/** The worker reports the last byte while it still installs: it takes the turn of waiting a moment later. */
function untilInstalled(worker: ServiceWorker): Promise<void> {
	return new Promise((resolve) => {
		if (worker.state !== 'installing') return resolve();
		worker.addEventListener('statechange', () => worker.state !== 'installing' && resolve());
	});
}

/**
 * Restarts in the new version. The reload comes first, so that with unsaved changes the browser asks
 * before anything changes (§6.2). If the person cancels, nothing happened: the new worker keeps waiting and
 * the old version keeps working with its caches. If the page leaves, it leaves a mark and the page that
 * loads next hands over to the new worker (`finishRequestedRestart`). Without a new worker (it already
 * took over) it only reloads.
 */
export async function restartInNewVersion(): Promise<void> {
	const reg = await registration();
	const worker = reg ? newWorker(reg) : null;
	if (worker) await untilInstalled(worker);
	if (worker?.state === 'installed') addEventListener('pagehide', rememberRestart, { once: true });
	location.reload();
}

/** Tells the worker that controls this page which version the page runs: it deletes the caches of the earlier ones. */
export function announceVersion(version: string): void {
	if (!('serviceWorker' in navigator)) return;
	const send = () => navigator.serviceWorker.controller?.postMessage({ type: 'started', version });
	send();
	navigator.serviceWorker.addEventListener('controllerchange', send);
}

const RESTART_KEY = 'tareas-hogar:reinicio-pedido';

/** The page is leaving to restart: the next page finishes it if the message to the worker did not arrive. */
function rememberRestart(): void {
	try {
		sessionStorage.setItem(RESTART_KEY, '1');
	} catch {
		// Without storage, the next opening applies the version as any other.
	}
}

/**
 * A restart was asked and confirmed, but the page came back still on the old version with the new worker
 * waiting: the worker takes over now (there is nothing unsaved in a page that has just loaded) and it reloads.
 */
export async function finishRequestedRestart(): Promise<void> {
	let asked: string | null = null;
	try {
		asked = sessionStorage.getItem(RESTART_KEY);
		sessionStorage.removeItem(RESTART_KEY);
	} catch {
		return;
	}
	const waiting = asked ? (await registration())?.waiting : null;
	if (!waiting) return;
	navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
	waiting.postMessage({ type: 'skip-waiting' });
}
