// The update screen and the version information (spec §6.8) and what the loading screen
// waits for with the answer about a new version (§6.6). The steps declare, the Thens ask the core.
import { expect } from 'vitest';
import {
	downloadBytes,
	progressInText,
	sizeInText,
	statusText,
	versionDialogButtons,
	versionDialogLines,
	versionLabel,
	type Download,
	type VersionCheck,
	type VersionFile
} from '../../src/lib/core/version-info';
import {
	VERSION_NOTICE,
	answerReachesOpening,
	appEntersAfterContinuing,
	updateScreenAppears,
	updateScreenContent,
	updateScreenOnShow,
	updateScreenOutcome,
	versionNoticeShown,
	type OpenThing
} from '../../src/lib/core/update-screen';
import { opening, output, seconds, statusIn } from './loading-screen';
import { dateHour, numeric } from './values';
import type { StepDefinition, World } from './world';

interface Update {
	version?: { number: number; built: Date };
	files?: VersionFile[];
	stored: Set<string>;
	download?: Download;
	check?: VersionCheck;
	installed: boolean;
	online: boolean;
	newVersion: boolean;
	open: OpenThing[];
	appeared?: boolean;
	screenShown: boolean;
	failed: boolean;
	completes: number;
	background: number;
	answerSaysNew: boolean;
}

const states = new WeakMap<World, Update>();

function update(world: World): Update {
	let state = states.get(world);
	if (!state) {
		state = { stored: new Set(), installed: true, online: true, newVersion: false, open: [], screenShown: false, failed: false, completes: Infinity, background: Infinity, answerSaysNew: false };
		states.set(world, state);
	}
	return state;
}

const PLACEHOLDER = '<[A-Za-z0-9_]+>';
/** A value written in the step or as a `<placeholder>` of the Examples. */
const value = (...literals: string[]) => `(${[...literals, PLACEHOLDER].join('|')})`;
const QUOTED = '"([^"]*)"';

function oneOf<T>(table: Record<string, T>, text: string, what: string): T {
	if (!Object.hasOwn(table, text)) throw new Error(`Invalid ${what}: "${text}"`);
	return table[text];
}

const STORED: Record<string, string[]> = {
	nothing: [],
	'the fonts': ['fonts'],
	'the emoji set': ['set'],
	'the fonts and the emoji set': ['fonts', 'set']
};

const OPEN: Record<string, OpenThing[]> = {
	nothing: [],
	'the menu': ['menu'],
	'the undo notice': ['undoNotice'],
	'the Tareas reprogramadas notice': ['rescheduledNotice'],
	'the Hay una versión nueva notice': ['versionNotice'],
	'the edit panel': ['editPanel'],
	'the edit panel with unsaved changes': ['editPanelWithChanges'],
	'the emoji picker over the panel': ['emojiPicker'],
	'the Borrar tarea confirmation': ['deleteTaskConfirmation'],
	'the Unsaved changes notice': ['unsavedChangesNotice'],
	'the Reprogramar vencidas preview': ['reschedulePreview'],
	'the Versión dialog': ['versionDialog'],
	'the Historial Borrar confirmation': ['historyDeleteConfirmation']
};

const ASKED: Record<string, VersionCheck> = {
	'the latest version is the current one': { kind: 'upToDate' },
	'it could not ask because it is offline': { kind: 'offline' }
};

const OUTCOMES = {
	restart: 'restarts in the new version',
	continue: 'enters with the installed version and the download goes on in the background'
};

/** The download is what the app learned of; it must exist for the Thens that read it. */
function downloadOf(state: Update): Download {
	if (!state.download) throw new Error('The app has not learned of a new version');
	return state.download;
}

function checkOf(state: Update): VersionCheck {
	return state.check ?? { kind: 'newVersion', download: downloadOf(state) };
}

/** When the app is opened or comes back from the background the situation is asked once. */
function asks(state: Update, open: OpenThing[]): void {
	state.appeared = updateScreenAppears({ hasInstalledVersion: state.installed, online: state.online, newVersion: state.newVersion, open });
}

function whole(text: string): number {
	const n = numeric(text);
	if (!Number.isInteger(n) || n < 0) throw new Error(`Invalid whole number: "${text}"`);
	return n;
}

/** The size of the whole download or, from the files of the latest version, what the device lacks. */
function sizeOf(state: Update): string {
	return sizeInText(state.files ? downloadBytes(state.files, state.stored) : downloadOf(state).total);
}

const shownAs = (text: string, actual: string) => expect(actual).toBe(text);

/** The first moment, among the declared ones, at which the notice is shown. */
function noticeAppears(state: Update): number {
	const events = [state.background, state.completes].filter(Number.isFinite).sort((x, y) => x - y);
	const moment = events.find((instant) => noticeAt(state, instant));
	if (moment === undefined) throw new Error('The notice never appears');
	return moment;
}

function noticeAt(state: Update, moment: number): boolean {
	const done = moment >= state.completes ? { total: 1, stored: 1 } : { total: 1, stored: 0 };
	return versionNoticeShown(moment >= state.background, done);
}

export const updateScreenSteps: StepDefinition[] = [
	{
		pattern: new RegExp(`^a version with number (\\S+) built at (\\S+)$`),
		run: (world, number, built) => {
			update(world).version = { number: whole(number), built: dateHour(built) };
		}
	},
	{
		pattern: new RegExp(`^the version is shown as ${QUOTED}$`),
		run: (world, label) => {
			const { version } = update(world);
			if (!version) throw new Error('No version was given');
			shownAs(label, versionLabel(version.number, version.built));
		}
	},
	{
		pattern: /^the latest version has a precache of (\S+) bytes, fonts of (\S+) bytes and an emoji set of (\S+) bytes$/,
		run: (world, precache, fonts, set) => {
			update(world).files = [
				{ path: 'precache', size: whole(precache) },
				{ path: 'fonts', size: whole(fonts) },
				{ path: 'set', size: whole(set) }
			];
		}
	},
	{
		pattern: /^the device already stores (.+)$/,
		run: (world, stored) => {
			update(world).stored = new Set(oneOf(STORED, stored, 'stored files'));
		}
	},
	{
		pattern: new RegExp(`^the size of the download is shown as ${QUOTED}$`),
		run: (world, size) => shownAs(size, sizeOf(update(world)))
	},
	{
		pattern: /^the app learned of a new version whose download has (\S+) bytes$/,
		run: (world, total) => {
			const state = update(world);
			state.download = { total: whole(total), stored: 0 };
			state.newVersion = true;
		}
	},
	{
		pattern: /^(\S+) bytes of it are stored$/,
		run: (world, stored) => {
			const download = downloadOf(update(world));
			download.stored = whole(stored);
			expect(download.stored).toBeLessThanOrEqual(download.total);
		}
	},
	{
		pattern: new RegExp(`^the progress is shown as ${QUOTED}$`),
		run: (world, progress) => shownAs(progress, progressInText(downloadOf(update(world))))
	},
	{
		pattern: /^the app asked whether there is a new version and (.+)$/,
		run: (world, answer) => {
			update(world).check = oneOf(ASKED, answer, 'answer');
		}
	},
	{
		pattern: new RegExp(`^the status is shown as ${QUOTED}$`),
		run: (world, status) => {
			const state = update(world);
			const shown = state.screenShown && !state.check ? updateScreenContent(downloadOf(state)).status : statusText(checkOf(state));
			shownAs(status, shown);
		}
	},
	{
		pattern: new RegExp(`^the Versión dialog shows the lines (.+)$`),
		run: (world, lines) => expect(versionDialogLines(checkOf(update(world))).join(', ')).toBe(lines)
	},
	{
		pattern: new RegExp(`^the Versión dialog has the buttons (.+)$`),
		run: (world, buttons) => expect(versionDialogButtons(checkOf(update(world))).join(', ')).toBe(buttons)
	},
	{
		pattern: new RegExp(`^the device has ${value('an', 'no')} installed version$`),
		run: (world, installed) => {
			update(world).installed = oneOf({ an: true, no: false }, installed, 'installed version');
		}
	},
	{
		pattern: new RegExp(`^the device is ${value('online', 'offline')}$`),
		run: (world, connection) => {
			update(world).online = oneOf({ online: true, offline: false }, connection, 'connection');
			opening(world).withoutConnection = connection === 'offline';
		}
	},
	{
		pattern: new RegExp(`^the answer says ${value('there is a new version', 'there is no new version')}$`),
		run: (world, answer) => {
			update(world).newVersion = oneOf({ 'there is a new version': true, 'there is no new version': false }, answer, 'answer');
		}
	},
	{
		pattern: new RegExp(`^(${PLACEHOLDER}) is open$`),
		run: (world, open) => {
			const state = update(world);
			state.open = [...state.open, ...oneOf(OPEN, open, 'open thing')];
		}
	},
	{
		pattern: /^nothing is open$/,
		run: (world) => {
			update(world).open = [];
		}
	},
	{
		pattern: new RegExp(`^(${PLACEHOLDER}) is closed$`),
		run: (world, open) => {
			const state = update(world);
			const closes = oneOf(OPEN, open, 'open thing');
			state.open = state.open.filter((thing) => !closes.includes(thing));
		}
	},
	{
		// On opening nothing can be open (on reload the panel is not reopened, §6.2).
		pattern: new RegExp(`^(<moment>|the app is opened|the app comes back from the background)$`),
		run: (world, moment) => {
			const state = update(world);
			const opened = oneOf({ 'the app is opened': true, 'the app comes back from the background': false }, moment, 'moment');
			asks(state, opened ? [] : state.open);
		}
	},
	{
		pattern: new RegExp(`^the update screen ${value('appears', 'does not appear', 'restarts the app at once', 'shows the progress')}$`),
		run: (world, result) => {
			const state = update(world);
			const appeared = state.appeared;
			if (appeared === undefined) throw new Error('The app was never opened nor came back');
			const shown = (what: 'restart' | 'progress') => () => appeared && updateScreenOnShow(downloadOf(state)) === what;
			const observed = { appears: () => appeared, 'does not appear': () => !appeared, 'restarts the app at once': shown('restart'), 'shows the progress': shown('progress') };
			expect(oneOf(observed, result, 'result')()).toBe(true);
		}
	},
	{
		pattern: /^the answer about a new version arrives at (\S+) seconds$/,
		run: (world, answer) => {
			opening(world).versionAnswer = seconds(answer);
		}
	},
	{
		pattern: /^the answer about a new version arrives at (\S+) seconds and says there is a new version$/,
		run: (world, answer) => {
			const state = update(world);
			opening(world).versionAnswer = seconds(answer);
			state.answerSaysNew = true;
		}
	},
	{
		pattern: new RegExp(`^the opening ${value('shows the update screen', 'enters the app without the update screen')}$`),
		run: (world, result) => {
			const state = update(world);
			const a = opening(world);
			const answer = a.versionAnswer ?? Infinity;
			const appears = updateScreenAppears({ hasInstalledVersion: true, online: !a.withoutConnection, newVersion: state.answerSaysNew && answerReachesOpening(answer), open: [] });
			expect(oneOf({ 'shows the update screen': appears, 'enters the app without the update screen': !appears }, result, 'result')).toBe(true);
		}
	},
	{
		pattern: /^"Continuar sin actualizar" is tapped at (\S+) seconds$/,
		run: (world, tap) => {
			opening(world).continueTap = seconds(tap);
		}
	},
	{
		pattern: /^the app is entered at (\S+) seconds$/,
		run: (world, expected) => {
			const a = opening(world);
			const tap = a.continueTap ?? Infinity;
			const entered = (instant: number) => appEntersAfterContinuing(instant >= tap, statusIn(a, instant));
			// Never before the tap and then at the moment §6.6 says it has enough.
			const moment = Math.max(tap, output(a));
			expect(entered(moment)).toBe(true);
			expect(moment).toBe(seconds(expected));
		}
	},
	{
		pattern: /^the update screen is shown$/,
		run: (world) => {
			update(world).screenShown = true;
		}
	},
	{
		pattern: /^the download completes at (\S+) seconds$/,
		run: (world, completes) => {
			update(world).completes = seconds(completes);
		}
	},
	{
		pattern: /^the update screen is left at (\S+) seconds$/,
		run: (world, left) => {
			const { leftAt } = updateScreenOutcome(update(world).completes, opening(world).continueTap ?? Infinity);
			expect(leftAt).toBe(seconds(left));
		}
	},
	{
		pattern: new RegExp(`^the app ${value(OUTCOMES.restart, OUTCOMES.continue)}$`),
		run: (world, result) => {
			const { result: outcome } = updateScreenOutcome(update(world).completes, opening(world).continueTap ?? Infinity);
			expect(OUTCOMES[outcome]).toBe(oneOf({ [OUTCOMES.restart]: OUTCOMES.restart, [OUTCOMES.continue]: OUTCOMES.continue }, result, 'result'));
		}
	},
	{
		pattern: /^the download fails$/,
		run: (world) => {
			update(world).failed = true;
		}
	},
	{
		pattern: new RegExp(`^"Continuar sin actualizar" is enabled$`),
		run: (world) => {
			const content = updateScreenContent(downloadOf(update(world)));
			expect(content.button).toBe('Continuar sin actualizar');
			expect(content.buttonEnabled).toBe(true);
		}
	},
	{
		pattern: /^the connection returns and the download resumes until (\S+) bytes are stored$/,
		run: (world, resumed) => {
			const state = update(world);
			const download = downloadOf(state);
			expect(state.failed).toBe(true);
			state.failed = false;
			const until = whole(resumed);
			// It resumes from what was already stored.
			expect(until).toBeGreaterThanOrEqual(download.stored);
			expect(until).toBeLessThanOrEqual(download.total);
			download.stored = until;
		}
	},
	{
		// The remembered cap is forgotten once Noto is stored, whichever screen stores it (§6.6).
		pattern: new RegExp(`^the emoji set is stored ${value('on the update screen', 'in the background')}$`),
		run: (world, where) => {
			oneOf({ 'on the update screen': 0, 'in the background': 0 }, where, 'place');
			const a = opening(world);
			a.noto.saved = true;
			a.noto.arrives = 0;
			a.session = true;
			if (a.auth === Infinity) a.auth = 0;
		}
	},
	{
		pattern: /^the download of the new version goes to the background at (\S+) seconds$/,
		run: (world, background) => {
			update(world).background = seconds(background);
		}
	},
	{
		pattern: new RegExp(`^the notice "${VERSION_NOTICE.text}" appears at (\\S+) seconds$`),
		run: (world, notice) => expect(noticeAppears(update(world))).toBe(seconds(notice))
	},
	{
		pattern: new RegExp(`^the notice "${VERSION_NOTICE.text}" is not shown at (\\S+) seconds$`),
		run: (world, moment) => expect(noticeAt(update(world), seconds(moment))).toBe(false)
	},
	{
		pattern: new RegExp(`^the notice "${VERSION_NOTICE.text}" has the button "([^"]*)" at (\\S+) seconds$`),
		run: (world, button, moment) => {
			expect(noticeAt(update(world), seconds(moment))).toBe(true);
			expect(VERSION_NOTICE.button).toBe(button);
		}
	}
];
