// Spec §6.8: what the app learned about versions, shared by the update screen, the notice and the
// dialog. The decisions (when the screen appears, when the notice is shown, what the status says)
// are the core's; this module only gathers the situation and the moments.
import { version as installedVersion } from '$app/env';
import { observeConnection } from '#lib/adapters/connection.ts';
import { secondsSinceStart } from '#lib/adapters/loading-screen.ts';
import { announceVersion, finishRequestedRestart, hasInstalledVersion, newVersionAlreadyActive, observeDownload, restartInNewVersion, retryDownload, startDownload } from '#lib/adapters/service-worker.ts';
import { installedNumber, readLatestVersion } from '#lib/adapters/version.ts';
import {
	asksForNewVersion,
	updateScreenAppearsAt,
	type AskMoment,
	updateScreenOnShow,
	versionNoticeShown,
	type OpenThing
} from '#lib/core/update-screen.ts';
import { downloadComplete, versionLabel, type Download, type VersionCheck } from '#lib/core/version-info.ts';

/** A version as the screens show it: its number and the date of its build. */
export interface Stamp {
	number: number;
	built: Date;
	/** The build timestamp as the build wrote it: what tells two versions apart. */
	version: string;
}

const stampOf = (number: number, version: string): Stamp => ({ number, version, built: new Date(Number(version)) });

/** «Versión 412 · 24 de noviembre de 2026 · 11:20» (§6.8, A version). */
export const stampLabel = ({ number, built }: Stamp): string => versionLabel(number, built);

export const currentStamp: Stamp = stampOf(installedNumber(), installedVersion);

/** How long the worker has to report the first progress of a new version before the answer is given as it is. */
const FIRST_PROGRESS_LIMIT_IN_MS = 8000;

const state = $state({
	/** The app could not ask (offline), the last time it tried. */
	offline: !navigator.onLine,
	/** The latest version, when it is not the current one. */
	latest: undefined as Stamp | undefined,
	download: undefined as Download | undefined,
	/** The update screen is shown. */
	screen: false,
	/** The download goes on without the screen: after «Continuar sin actualizar», with something open or late. */
	inBackground: false,
	/** The answer of the opening arrived (or nothing is going to be asked). */
	answered: false
});

/** Spec §6.8, Status: what the app learned at the last opening or return from the background. */
export function versionCheck(): VersionCheck {
	if (state.offline) return { kind: 'offline' };
	if (state.latest && state.download) return { kind: 'newVersion', download: state.download };
	return { kind: 'upToDate' };
}

/** The latest version to show: the current one when it is up to date. */
export const latestStamp = (): Stamp => state.latest ?? currentStamp;
export const updateScreenShown = (): boolean => state.screen;
export const versionAnswered = (): boolean => state.answered;
export const downloadOf = (): Download | undefined => state.download;

/** Spec §6.8, The notice: only with the download complete and in the background; never over the update screen. */
export function noticeVisible(): boolean {
	return !state.screen && !!state.download && !!state.latest && versionNoticeShown(state.inBackground, state.download);
}

/** What is open now (§6.8, «something open»): the screens that hold something that can be lost register here. */
const open: OpenThing[] = [];

export function registerOpen(thing: OpenThing): () => void {
	open.push(thing);
	return () => open.splice(open.indexOf(thing), 1);
}

let restarting = false;

/** Applies the new version: with the download complete the worker takes over and the page reloads. */
export function applyUpdate(): void {
	void restartInNewVersion();
}

function restartOnce(): void {
	if (restarting) return;
	restarting = true;
	applyUpdate();
}

export function continueWithoutUpdating(): void {
	state.screen = false;
	state.inBackground = true;
}

/** Called for each progress of the worker. A new version's download that completes on the screen restarts the app. */
function onProgress(download: Download, known: boolean): void {
	if (!known || !state.latest) return;
	state.download = download;
	if (state.screen && downloadComplete(download)) restartOnce();
}

let asking = false;

/** The progress is waited for only until the first message of the worker (or a limit). */
function firstProgress(): Promise<void> {
	return new Promise((resolve) => {
		const timeout = setTimeout(resolve, FIRST_PROGRESS_LIMIT_IN_MS);
		const stop = observeDownload((_download, known) => {
			if (!known) return;
			clearTimeout(timeout);
			stop();
			resolve();
		});
	});
}

async function learnLatest(): Promise<boolean> {
	const latest = await readLatestVersion();
	if (!latest) {
		state.offline = true;
		return false;
	}
	state.offline = false;
	if (latest.version === installedVersion) {
		state.latest = undefined;
		state.download = undefined;
		return false;
	}
	if (state.latest?.version !== latest.version) state.download = undefined;
	state.latest = stampOf(latest.number, latest.version);
	return true;
}

/** «Is there a new version?» (§6.8, When it asks), at an opening or a return from the background. */
async function ask(moment: AskMoment): Promise<void> {
	if (asking) return;
	asking = true;
	try {
		const online = navigator.onLine;
		const installed = hasInstalledVersion();
		if (!asksForNewVersion(installed, online)) {
			state.offline = !online;
			return;
		}
		const found = await learnLatest();
		if (!found) return;
		const progress = firstProgress();
		const started = await startDownload();
		if (started) await progress;
		else if (newVersionAlreadyActive()) state.download = { total: 0, stored: 0 };
		decide(moment, installed, online);
	} finally {
		asking = false;
		if (moment === 'opening') state.answered = true;
	}
}

/** Spec §6.8: the screen appears with a new version and nothing open (and, on an opening, if the answer was in time). */
function decide(moment: AskMoment, installed: boolean, online: boolean): void {
	const situation = { hasInstalledVersion: installed, online, newVersion: true, open };
	const appears = updateScreenAppearsAt(moment, secondsSinceStart(), situation) && !!state.download;
	if (!appears) {
		state.inBackground = true;
		return;
	}
	state.screen = true;
	if (state.download && updateScreenOnShow(state.download) === 'restart') restartOnce();
}

/** Starts asking: on opening now, and on every return from the background. Returns how to stop. */
export function startUpdates(): () => void {
	const stops = [
		observeDownload(onProgress),
		observeConnection((online) => {
			if (online && state.latest) void retryDownload();
		})
	];
	const onVisible = () => document.visibilityState === 'visible' && void ask('return');
	document.addEventListener('visibilitychange', onVisible);
	announceVersion(installedVersion);
	void finishRequestedRestart();
	void ask('opening');
	return () => {
		stops.forEach((stop) => stop());
		document.removeEventListener('visibilitychange', onVisible);
	};
}
