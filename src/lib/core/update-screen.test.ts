import { describe, expect, it } from 'vitest';
import {
	asksForNewVersion,
	interruptsUpdate,
	updateScreenAppears,
	updateScreenAppearsAt,
	answerReachesOpening,
	updateScreenOnShow,
	updateScreenOutcome,
	appEntersAfterContinuing,
	updateScreenContent,
	versionNoticeShown,
	VERSION_NOTICE,
	type OpenThing,
	type UpdateSituation
} from './update-screen';
import type { WaitStatus } from './loading-screen';

describe('asksForNewVersion', () => {
	it('asks only with an installed version and a connection', () => {
		expect(asksForNewVersion(true, true)).toBe(true);
		expect(asksForNewVersion(false, true)).toBe(false);
		expect(asksForNewVersion(true, false)).toBe(false);
		expect(asksForNewVersion(false, false)).toBe(false);
	});
});

describe('interruptsUpdate: something open', () => {
	it.each([
		'editPanel',
		'editPanelWithChanges',
		'emojiPicker',
		'deleteTaskConfirmation',
		'unsavedChangesNotice',
		'reschedulePreview',
		'versionDialog',
		'historyDeleteConfirmation'
	] as const)('%s counts as open', (open) => {
		expect(interruptsUpdate(open)).toBe(true);
	});

	it.each(['menu', 'undoNotice', 'rescheduledNotice', 'versionNotice'] as const)(
		'%s does not count: the update screen covers it',
		(open) => {
			expect(interruptsUpdate(open)).toBe(false);
		}
	);
});

/** Coming back online, with an installed version and a new version, nothing open: it appears. */
function situation(changes: Partial<UpdateSituation> = {}): UpdateSituation {
	return { hasInstalledVersion: true, online: true, newVersion: true, open: [], ...changes };
}

describe('updateScreenAppears', () => {
	it('with a new version and nothing open', () => {
		expect(updateScreenAppears(situation())).toBe(true);
	});

	it('not without a new version', () => {
		expect(updateScreenAppears(situation({ newVersion: false }))).toBe(false);
	});

	it('not the first time on a device, nor offline: it does not ask', () => {
		expect(updateScreenAppears(situation({ hasInstalledVersion: false }))).toBe(false);
		expect(updateScreenAppears(situation({ online: false }))).toBe(false);
	});

	it('the menu and the notices do not stop it', () => {
		const open: OpenThing[] = ['menu', 'undoNotice', 'rescheduledNotice', 'versionNotice'];
		expect(updateScreenAppears(situation({ open }))).toBe(true);
	});

	it('anything open that counts stops it, also among things that do not', () => {
		expect(updateScreenAppears(situation({ open: ['editPanel'] }))).toBe(false);
		expect(updateScreenAppears(situation({ open: ['menu', 'versionDialog'] }))).toBe(false);
	});
});

describe('answerReachesOpening', () => {
	it('an answer before the limit of 10 s turns the loading screen into the update screen', () => {
		expect(answerReachesOpening(0.2)).toBe(true);
		expect(answerReachesOpening(9.9)).toBe(true);
	});

	it('an answer at or after the limit arrives with the app already entered', () => {
		expect(answerReachesOpening(10)).toBe(false);
		expect(answerReachesOpening(12)).toBe(false);
	});
});

describe('updateScreenOnShow', () => {
	it('with the download already complete it restarts the app at once', () => {
		expect(updateScreenOnShow({ total: 10000, stored: 10000 })).toBe('restart');
	});

	it('otherwise it shows the progress', () => {
		expect(updateScreenOnShow({ total: 10000, stored: 9999 })).toBe('progress');
		expect(updateScreenOnShow({ total: 10000, stored: 0 })).toBe('progress');
	});
});

describe('updateScreenOutcome', () => {
	it.each([
		['20', '3600', '20', 'restart'],
		['900', '7200', '900', 'restart'],
		['0.5', '600', '0.5', 'restart'],
		['100', '15', '15', 'continue'],
		['2000', '12', '12', 'continue']
	])('download at %s and tap at %s: left at %s with %s', (completes, tap, left, result) => {
		expect(updateScreenOutcome(Number(completes), Number(tap))).toEqual({
			leftAt: Number(left),
			result
		});
	});

	it('without a cap: a download that never completes waits for the tap', () => {
		expect(updateScreenOutcome(Infinity, 86400)).toEqual({ leftAt: 86400, result: 'continue' });
	});

	it('with both at the same moment the download is complete, so it restarts', () => {
		expect(updateScreenOutcome(30, 30)).toEqual({ leftAt: 30, result: 'restart' });
	});
});

/** An opening with a session, online, everything ready and the answer arrived, at 2 s. */
function wait(changes: Partial<WaitStatus> = {}): WaitStatus {
	return {
		secondsSinceStart: 2,
		auth: 'signedIn',
		tasksResponded: true,
		completionsResponded: true,
		atkinson: 'ready',
		noto: 'ready',
		online: true,
		remembersNotoLimit: false,
		versionAnswered: true,
		...changes
	};
}

describe('appEntersAfterContinuing', () => {
	it('never before the button is tapped', () => {
		expect(appEntersAfterContinuing(false, wait({ secondsSinceStart: 600 }))).toBe(false);
	});

	it('after the tap, when the opening has enough', () => {
		expect(appEntersAfterContinuing(true, wait())).toBe(true);
	});

	it('after the tap it keeps waiting for the data of the opening, until the cap', () => {
		expect(appEntersAfterContinuing(true, wait({ tasksResponded: false }))).toBe(false);
		const atCap = wait({ tasksResponded: false, secondsSinceStart: 10 });
		expect(appEntersAfterContinuing(true, atCap)).toBe(true);
	});

	it('after the tap the 0.5 s minimum still applies', () => {
		expect(appEntersAfterContinuing(true, wait({ secondsSinceStart: 0.3 }))).toBe(false);
	});
});

describe('updateScreenContent', () => {
	it('shows the status, the progress, the size and the button, always enabled', () => {
		expect(updateScreenContent({ total: 7200000, stored: 3240000 })).toEqual({
			status: 'Descargando 45 %',
			progress: '45 %',
			percent: 45,
			size: '7,2 MB',
			button: 'Continuar sin actualizar',
			buttonEnabled: true
		});
	});

	it('with nothing stored it is at 0 %', () => {
		const content = updateScreenContent({ total: 10000, stored: 0 });
		expect(content.status).toBe('Descargando 0 %');
		expect(content.size).toBe('10 KB');
	});
});

describe('versionNoticeShown', () => {
	it('only with the download complete and in the background', () => {
		expect(versionNoticeShown(true, { total: 10000, stored: 10000 })).toBe(true);
	});

	it('never while downloading', () => {
		expect(versionNoticeShown(true, { total: 10000, stored: 9999 })).toBe(false);
	});

	it('not while the update screen is shown (the download is not in the background)', () => {
		expect(versionNoticeShown(false, { total: 10000, stored: 10000 })).toBe(false);
	});

	it('its text and its only button', () => {
		expect(VERSION_NOTICE).toEqual({ text: 'Hay una versión nueva', button: 'Actualizar' });
	});
});

describe('updateScreenAppearsAt', () => {
	const situation: UpdateSituation = { hasInstalledVersion: true, online: true, newVersion: true, open: [] };

	it('on an opening, an answer before the cap shows it and a later one does not', () => {
		expect(updateScreenAppearsAt('opening', 9.9, situation)).toBe(true);
		expect(updateScreenAppearsAt('opening', 10, situation)).toBe(false);
	});

	it('on a return it has no cap, but something open still prevents it', () => {
		expect(updateScreenAppearsAt('return', 600, situation)).toBe(true);
		expect(updateScreenAppearsAt('return', 600, { ...situation, open: ['editPanel'] })).toBe(false);
	});
});
