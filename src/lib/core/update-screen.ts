// Spec §6.8: when the update screen appears, what counts as something open, how the
// screen ends and when the notice «Hay una versión nueva» appears. The core receives the
// situation and the moments; it uses no timers, no network and no storage.
import { SCREEN_LIMIT_IN_SECONDS, loadingScreenLeaves, type WaitStatus } from './loading-screen';
import {
	downloadComplete,
	progressInText,
	progressPercent,
	sizeInText,
	statusText,
	type Download
} from './version-info';

/** What can be on screen when the answer about a new version arrives (§6.8, When the update screen appears). */
export type OpenThing =
	| 'menu'
	| 'undoNotice'
	| 'rescheduledNotice'
	| 'versionNotice'
	| 'editPanel'
	| 'editPanelWithChanges'
	| 'emojiPicker'
	| 'deleteTaskConfirmation'
	| 'unsavedChangesNotice'
	| 'reschedulePreview'
	| 'versionDialog'
	| 'historyDeleteConfirmation';

/** Spec §6.8: the open menu and the notices do not count as something open: the update screen covers them. */
const COVERED_BY_THE_UPDATE_SCREEN: readonly OpenThing[] = [
	'menu',
	'undoNotice',
	'rescheduledNotice',
	'versionNotice'
];

/** Spec §6.8: «something open» is the panel and what opens over it, the preview, the «Versión» dialog and the Historial dialogs. */
export function interruptsUpdate(open: OpenThing): boolean {
	return !COVERED_BY_THE_UPDATE_SCREEN.includes(open);
}

/** Spec §6.8, When it asks: only with a connection and with a version already installed on the device. */
export function asksForNewVersion(hasInstalledVersion: boolean, online: boolean): boolean {
	return hasInstalledVersion && online;
}

/** The moment the app asks (an opening or a return from the background) and its answer. */
export interface UpdateSituation {
	hasInstalledVersion: boolean;
	online: boolean;
	/** The answer says there is a new version. */
	newVersion: boolean;
	/** What is on screen when the answer arrives; on opening, nothing. */
	open: readonly OpenThing[];
}

/**
 * Spec §6.8, When the update screen appears: the app asked, the answer says there is a new
 * version and nothing is open. Otherwise the download goes on in the background.
 */
export function updateScreenAppears(situation: UpdateSituation): boolean {
	return (
		asksForNewVersion(situation.hasInstalledVersion, situation.online) &&
		situation.newVersion &&
		!situation.open.some(interruptsUpdate)
	);
}

/**
 * Spec §6.6 and §6.8: on opening, an answer that arrives before the 10 s cap (counted from
 * the start) finds the loading screen and turns it into the update screen; a later one is
 * treated like «Continuar sin actualizar».
 */
export function answerReachesOpening(answerSecondsSinceStart: number): boolean {
	return answerSecondsSinceStart < SCREEN_LIMIT_IN_SECONDS;
}

/** The moments the app asks: an opening or a return from the background. */
export type AskMoment = 'opening' | 'return';

/**
 * Spec §6.8, When the update screen appears, on a moment: the situation lets it appear and, on an
 * opening, the answer arrived in time. A return from the background has no cap.
 */
export function updateScreenAppearsAt(
	moment: AskMoment,
	answerSecondsSinceStart: number,
	situation: UpdateSituation
): boolean {
	const inTime = moment === 'return' || answerReachesOpening(answerSecondsSinceStart);
	return inTime && updateScreenAppears(situation);
}

/** Spec §6.8: with the download already done, the update screen restarts the app at once; otherwise it shows the progress. */
export function updateScreenOnShow(download: Download): 'restart' | 'progress' {
	return downloadComplete(download) ? 'restart' : 'progress';
}

/** How the update screen ends: when, and whether the app restarts or enters with the installed version. */
export interface UpdateScreenOutcome {
	leftAt: number;
	result: 'restart' | 'continue';
}

/**
 * Spec §6.8, How long it lasts: no cap; it is left at the first of the end of the download
 * (restart in the new version) and the tap of «Continuar sin actualizar». A moment that never
 * comes is `Infinity`. The page realizes it by events: the last progress restarts, the tap closes.
 */
export function updateScreenOutcome(completesAt: number, tappedAt: number): UpdateScreenOutcome {
	if (completesAt <= tappedAt) return { leftAt: completesAt, result: 'restart' };
	return { leftAt: tappedAt, result: 'continue' };
}

/**
 * Spec §6.8, «Continuar sin actualizar» on an opening: the app is entered after the tap, when
 * §6.6 says the opening has enough (same 0.5 s minimum and same 10 s cap from the start). The page
 * composes it: the loading screen leaves by `loadingScreenLeaves` behind the update screen.
 */
export function appEntersAfterContinuing(tapped: boolean, status: WaitStatus): boolean {
	return tapped && loadingScreenLeaves(status);
}

/** What the update screen shows of the download (§6.8, What the update screen shows). */
export interface UpdateScreenContent {
	status: string;
	progress: string;
	percent: number;
	size: string;
	button: 'Continuar sin actualizar';
	buttonEnabled: true;
}

/**
 * Spec §6.8: the status line, the bar with its percentage, the size of the download and the
 * button, enabled also when the download failed (it stays at the percentage reached).
 */
export function updateScreenContent(download: Download): UpdateScreenContent {
	return {
		status: statusText({ kind: 'newVersion', download }),
		progress: progressInText(download),
		percent: progressPercent(download),
		size: sizeInText(download.total),
		button: 'Continuar sin actualizar',
		buttonEnabled: true
	};
}

/** Spec §6.8: the text of the notice and its only button. */
export const VERSION_NOTICE = { text: 'Hay una versión nueva', button: 'Actualizar' } as const;

/**
 * Spec §6.8, The notice «Hay una versión nueva»: with the download in the background (after
 * «Continuar sin actualizar», found with something open or after the cap) and only when it is
 * complete. It does not depend on the connection.
 */
export function versionNoticeShown(downloadInBackground: boolean, download: Download): boolean {
	return downloadInBackground && downloadComplete(download);
}
