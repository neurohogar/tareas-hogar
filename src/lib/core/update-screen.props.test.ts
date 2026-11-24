import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
	interruptsUpdate,
	updateScreenAppears,
	updateScreenAppearsAt,
	updateScreenContent,
	updateScreenOnShow,
	updateScreenOutcome,
	versionNoticeShown,
	type OpenThing,
	type UpdateSituation
} from './update-screen';
import { SCREEN_LIMIT_IN_SECONDS } from './loading-screen';
import { downloadComplete } from './version-info';

const things = fc.constantFrom<OpenThing>(
	'menu',
	'undoNotice',
	'rescheduledNotice',
	'versionNotice',
	'editPanel',
	'editPanelWithChanges',
	'emojiPicker',
	'deleteTaskConfirmation',
	'unsavedChangesNotice',
	'reschedulePreview',
	'versionDialog',
	'historyDeleteConfirmation'
);
const situation = fc.record({
	hasInstalledVersion: fc.boolean(),
	online: fc.boolean(),
	newVersion: fc.boolean(),
	open: fc.array(things, { maxLength: 4 })
});
const download = fc.record({ total: fc.integer({ min: 1, max: 1e9 }), stored: fc.integer({ min: 0, max: 2e9 }) });

describe('updateScreenAppears', () => {
	it('never without an installed version, a connection, a new version, or with something open', () => {
		fc.assert(
			fc.property(situation, (s: UpdateSituation) => {
				if (updateScreenAppears(s)) {
					expect(s.hasInstalledVersion && s.online && s.newVersion).toBe(true);
					expect(s.open.some(interruptsUpdate)).toBe(false);
				}
			})
		);
	});

	it('adding something open never makes it appear', () => {
		fc.assert(
			fc.property(situation, things, (s, extra) => {
				if (!updateScreenAppears(s)) {
					expect(updateScreenAppears({ ...s, open: [...s.open, extra] })).toBe(false);
				}
			})
		);
	});

	it('does not depend on the order of what is open', () => {
		fc.assert(
			fc.property(situation, (s) => {
				expect(updateScreenAppears({ ...s, open: [...s.open].reverse() })).toBe(updateScreenAppears(s));
			})
		);
	});
});

describe('updateScreenAppearsAt', () => {
	it('on a return it does not depend on the time; on an opening a late answer never shows it', () => {
		fc.assert(
			fc.property(situation, fc.double({ min: 0, max: 1000, noNaN: true }), (s, t) => {
				expect(updateScreenAppearsAt('return', t, s)).toBe(updateScreenAppears(s));
				if (t >= SCREEN_LIMIT_IN_SECONDS) expect(updateScreenAppearsAt('opening', t, s)).toBe(false);
				else expect(updateScreenAppearsAt('opening', t, s)).toBe(updateScreenAppears(s));
			})
		);
	});
});

describe('the update screen and the notice', () => {
	it('restarts at once exactly when the download is complete', () => {
		fc.assert(
			fc.property(download, (d) => {
				expect(updateScreenOnShow(d) === 'restart').toBe(downloadComplete(d));
			})
		);
	});

	it('its button is always enabled and its percent matches its progress text', () => {
		fc.assert(
			fc.property(download, (d) => {
				const content = updateScreenContent(d);
				expect(content.buttonEnabled).toBe(true);
				expect(content.progress).toBe(`${content.percent} %`);
			})
		);
	});

	it('the notice needs the background and a complete download', () => {
		fc.assert(
			fc.property(fc.boolean(), download, (background, d) => {
				expect(versionNoticeShown(background, d)).toBe(background && downloadComplete(d));
			})
		);
	});
});

describe('updateScreenOutcome', () => {
	it('leaves at the first of the two moments, restarting on a tie', () => {
		fc.assert(
			fc.property(fc.double({ min: 0, max: 1e5, noNaN: true }), fc.double({ min: 0, max: 1e5, noNaN: true }), (c, t) => {
				const outcome = updateScreenOutcome(c, t);
				expect(outcome.leftAt).toBe(Math.min(c, t));
				expect(outcome.result).toBe(c <= t ? 'restart' : 'continue');
			})
		);
	});
});
