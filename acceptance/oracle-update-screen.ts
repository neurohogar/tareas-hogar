// Oracle for the update screen and the version information (spec §6.8), written from the spec. It does NOT
// import the core or the step handlers. It reads the givens in order, as the scenario states them, and for each Then
// it deduces what the spec says. A step or a value it does not recognize, or a detail the spec does not state
// (how the megabytes are rounded, a tie between the end of the download and the tap), gives undefined: not filtered.
import { numeric, withValues } from './oracle-loading-screen';
import type { RowOracle, StepOracle } from './oracle';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** §6.8: «Versión 412 · 24 de noviembre de 2026 · 11:20»: month in words, 24 h time, local time of the build. */
function labelOf(number: string, built: string): string | undefined {
	const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/.exec(built);
	if (!parts || !/^\d+$/.test(number)) return undefined;
	const [year, month, day, hour, minute, second] = parts.slice(1).map(Number);
	const real = new Date(year, month - 1, day, hour, minute, second);
	if (real.getMonth() !== month - 1 || real.getDate() !== day || real.getHours() !== hour) return undefined;
	const two = (n: number) => String(n).padStart(2, '0');
	return `Versión ${Number(number)} · ${day} de ${MONTHS[month - 1]} de ${year} · ${two(hour)}:${two(minute)}`;
}

/** §6.8: decimal megabytes with one decimal and a comma; below 1 MB, kilobytes without decimals. Rounding is not stated. */
function sizeText(bytes: number): string | undefined {
	if (bytes >= 1_000_000) {
		if (bytes % 100_000 >= 50_000) return undefined;
		return `${(Math.floor(bytes / 100_000) / 10).toFixed(1).replace('.', ',')} MB`;
	}
	if (bytes % 1000 >= 500) return undefined;
	return `${Math.floor(bytes / 1000)} KB`;
}

const INTEGER = /^\d+$/;

/** What the givens say, in the order the scenario gives them. */
interface Model {
	number?: string;
	built?: string;
	files?: { precache: number; fonts: number; set: number };
	stored?: ('fonts' | 'set')[];
	total?: number;
	storedBytes?: number;
	asked?: 'upToDate' | 'offline';
	installed: boolean;
	online: boolean;
	newVersion: boolean;
	open: string[];
	appeared?: boolean;
	completes: number;
	background: number;
	tap: number;
}

type Reader = [RegExp, (m: Model, ...captures: string[]) => void];

/** §6.8: the things that count as open; the menu and the notices do not. */
const INTERRUPTS: Record<string, boolean> = {
	nothing: false,
	'the menu': false,
	'the undo notice': false,
	'the Tareas reprogramadas notice': false,
	'the Hay una versión nueva notice': false,
	'the edit panel': true,
	'the edit panel with unsaved changes': true,
	'the emoji picker over the panel': true,
	'the Borrar tarea confirmation': true,
	'the Unsaved changes notice': true,
	'the Reprogramar vencidas preview': true,
	'the Versión dialog': true,
	'the Historial Borrar confirmation': true
};

const STORED: Record<string, ('fonts' | 'set')[]> = {
	nothing: [],
	'the fonts': ['fonts'],
	'the emoji set': ['set'],
	'the fonts and the emoji set': ['fonts', 'set']
};

function known<T>(table: Record<string, T>, key: string): T {
	if (!Object.hasOwn(table, key)) throw new RangeError(key);
	return table[key];
}

function whole(text: string): number {
	if (!INTEGER.test(text)) throw new RangeError(text);
	return Number(text);
}

/** §6.8: it asks only with a connection and an installed version (on opening nothing can be open, §6.2). */
function comesBack(m: Model, open: string[]): void {
	m.appeared = m.installed && m.online && m.newVersion && !open.some((thing) => known(INTERRUPTS, thing));
}

const READERS: Reader[] = [
	[/^a version with number (.+) built at (.+)$/, (m, n, b) => void ((m.number = n), (m.built = b))],
	[
		/^the latest version has a precache of (.+) bytes, fonts of (.+) bytes and an emoji set of (.+) bytes$/,
		(m, p, f, s) => void (m.files = { precache: whole(p), fonts: whole(f), set: whole(s) })
	],
	[/^the device already stores (.+)$/, (m, s) => void (m.stored = known(STORED, s))],
	[/^the app learned of a new version whose download has (.+) bytes$/, (m, t) => void ((m.total = whole(t)), (m.newVersion = true))],
	[/^(.+) bytes of it are stored$/, (m, s) => void (m.storedBytes = whole(s))],
	[
		/^the app asked whether there is a new version and (the latest version is the current one|it could not ask because it is offline)$/,
		(m, a) => void (m.asked = a === 'it could not ask because it is offline' ? 'offline' : 'upToDate')
	],
	[/^the device has (an|no) installed version$/, (m, i) => void (m.installed = i === 'an')],
	[/^the device is (online|offline)$/, (m, c) => void (m.online = c === 'online')],
	[/^the answer says (there is a new version|there is no new version)$/, (m, a) => void (m.newVersion = a === 'there is a new version')],
	[/^(.+) is open$/, (m, o) => void (known(INTERRUPTS, o), o === 'nothing' ? (m.open = []) : m.open.push(o))],
	[/^(.+) is closed$/, (m, o) => void ((known(INTERRUPTS, o)), (m.open = m.open.filter((thing) => thing !== o)))],
	[/^the app is opened$/, (m) => comesBack(m, [])],
	[/^the app comes back from the background$/, (m) => comesBack(m, m.open)],
	[/^the update screen is shown$/, () => undefined],
	[/^the download fails$/, () => undefined],
	[/^the connection returns and the download resumes until (.+) bytes are stored$/, (m, s) => void (m.storedBytes = whole(s))],
	[/^the download completes at (.+) seconds$/, (m, s) => void (m.completes = numeric(s))],
	[/^the download of the new version goes to the background at (.+) seconds$/, (m, s) => void (m.background = numeric(s))],
	[/^"Continuar sin actualizar" is tapped at (.+) seconds$/, (m, s) => void (m.tap = numeric(s))],
	[/^the connection is lost at (.+) seconds$/, (m, s) => void numeric(s)]
];

function readModel(entries: StepOracle[], row: RowOracle): Model | undefined {
	const model: Model = { installed: true, online: true, newVersion: false, open: [], completes: Infinity, background: Infinity, tap: Infinity };
	for (const step of entries) {
		const text = withValues(step.text, row);
		const reader = READERS.find(([pattern]) => pattern.test(text));
		if (!reader) return undefined;
		try {
			reader[1](model, ...(reader[0].exec(text) as RegExpExecArray).slice(1));
		} catch (error) {
			if (error instanceof RangeError) return undefined;
			throw error;
		}
	}
	return model;
}

/** §6.8, Progress: bytes stored over the size, rounded down; 100 % only when everything is stored. */
function percent(m: Model): number | undefined {
	if (m.total === undefined || m.storedBytes === undefined || m.total <= 0 || m.storedBytes > m.total) return undefined;
	return Math.floor((m.storedBytes * 100) / m.total);
}

const complete = (m: Model) => m.total !== undefined && m.storedBytes !== undefined && m.storedBytes === m.total;

/** §6.8, Status: the same texts on the screen and in the dialog. */
function statusOf(m: Model): string | undefined {
	if (m.asked === 'upToDate') return 'Al día';
	if (m.asked === 'offline') return 'Sin conexión: no se pudo consultar';
	const p = percent(m);
	if (p === undefined) return undefined;
	return complete(m) ? 'Lista: tocá Actualizar' : `Descargando ${p} %`;
}

/** The size the download has: what the device lacks of the latest version, or the whole download the app learned of. */
function downloadSize(m: Model): number | undefined {
	if (m.files) {
		const stored = m.stored ?? [];
		return m.files.precache + (stored.includes('fonts') ? 0 : m.files.fonts) + (stored.includes('set') ? 0 : m.files.set);
	}
	return m.total;
}

/** §6.8, The «Versión» dialog: Última only if the app could ask; Tamaño only while a download is pending or done. */
function dialogLines(m: Model): string | undefined {
	if (m.asked === 'offline') return 'Actual, Estado';
	if (m.asked === 'upToDate') return 'Actual, Última, Estado';
	return m.total === undefined ? undefined : 'Actual, Última, Estado, Tamaño';
}

function dialogButtons(m: Model): string | undefined {
	if (m.asked) return 'Cerrar';
	return m.total === undefined ? undefined : complete(m) ? 'Actualizar, Cerrar' : 'Cerrar';
}

/** §6.8, the notice: only with the download complete and in the background, at the later of the two moments. */
const noticeFrom = (m: Model) => Math.max(m.background, m.completes);

const RESULTS = ['appears', 'does not appear', 'restarts the app at once', 'shows the progress'];
const OUTCOMES = ['restarts in the new version', 'enters with the installed version and the download goes on in the background'];

interface Then {
	pattern: RegExp;
	observe: (m: Model, ...captures: string[]) => string | undefined;
	/** What the step asserts, from its text. */
	asserts: (...captures: string[]) => string;
}

const asText = (capture: string) => capture;
const asNumber = (capture: string) => String(Number(capture));
const asTrue = () => 'true';

const THENS: Then[] = [
	{ pattern: /^the version is shown as "(.*)"$/, observe: (m) => (m.number === undefined || m.built === undefined ? undefined : labelOf(m.number, m.built)), asserts: asText },
	{
		pattern: /^the size of the download is shown as "(.*)"$/,
		observe: (m) => {
			const size = downloadSize(m);
			return size === undefined ? undefined : sizeText(size);
		},
		asserts: asText
	},
	{
		pattern: /^the progress is shown as "(.*)"$/,
		observe: (m) => {
			const p = percent(m);
			return p === undefined ? undefined : `${p} %`;
		},
		asserts: asText
	},
	{ pattern: /^the status is shown as "(.*)"$/, observe: statusOf, asserts: asText },
	{ pattern: /^the Versión dialog shows the lines (.+)$/, observe: dialogLines, asserts: asText },
	{ pattern: /^the Versión dialog has the buttons (.+)$/, observe: dialogButtons, asserts: asText },
	{
		pattern: /^the update screen (appears|does not appear|restarts the app at once|shows the progress|<[A-Za-z0-9_]+>)$/,
		observe: (m, result) => {
			if (m.appeared === undefined || !RESULTS.includes(result)) return undefined;
			if (result === 'appears' || result === 'does not appear') return m.appeared ? 'appears' : 'does not appear';
			if (!m.appeared) return 'does not appear';
			return complete(m) ? 'restarts the app at once' : 'shows the progress';
		},
		asserts: asText
	},
	{
		// §6.8, How long it lasts: no cap, the first of the end of the download and the tap; a tie is not stated.
		pattern: /^the update screen is left at (.+) seconds$/,
		observe: (m) => (m.completes === m.tap ? undefined : String(Math.min(m.completes, m.tap))),
		asserts: asNumber
	},
	{
		pattern: /^the app (restarts in the new version|enters with the installed version and the download goes on in the background|<[A-Za-z0-9_]+>)$/,
		observe: (m, result) => (m.completes === m.tap || !OUTCOMES.includes(result) ? undefined : OUTCOMES[m.completes < m.tap ? 0 : 1]),
		asserts: asText
	},
	{ pattern: /^"Continuar sin actualizar" is enabled$/, observe: (m) => (m.total === undefined ? undefined : 'true'), asserts: asTrue },
	{ pattern: /^the notice "Hay una versión nueva" appears at (.+) seconds$/, observe: (m) => String(noticeFrom(m)), asserts: asNumber },
	{
		pattern: /^the notice "Hay una versión nueva" is not shown at (.+) seconds$/,
		observe: (m, moment) => String(Number(moment) >= noticeFrom(m)),
		asserts: () => 'false'
	},
	{
		pattern: /^the notice "Hay una versión nueva" has the button "(.*)" at (.+) seconds$/,
		observe: (m, _button, moment) => (Number(moment) >= noticeFrom(m) ? 'Actualizar' : 'no notice'),
		asserts: asText
	}
];

const thenOf = (text: string) => THENS.map((then) => ({ then, match: then.pattern.exec(text) })).find(({ match }) => match);

export const isScenarioOfUpdateScreen = (texts: string[]) => texts.some((text) => thenOf(text) !== undefined);

/** What each Then observes and what it asserts: undefined if the oracle does not recognize the scenario. */
export function observeUpdateScreen(entries: StepOracle[], thens: StepOracle[], row: RowOracle): { observed: string[]; asserted: string[] } | undefined {
	const model = readModel(entries, row);
	if (!model) return undefined;
	const observed: string[] = [];
	const asserted: string[] = [];
	for (const step of thens) {
		const text = withValues(step.text, row);
		const found = thenOf(text);
		if (!found?.match) return undefined;
		const captures = found.match.slice(1);
		let seen: string | undefined;
		try {
			seen = found.then.observe(model, ...captures);
		} catch (error) {
			if (error instanceof RangeError) return undefined;
			throw error;
		}
		if (seen === undefined) return undefined;
		observed.push(seen);
		// The button step asserts its text, the numbers assert as numbers.
		asserted.push(found.then.asserts(...(captures.length > 1 ? captures.slice(0, 1) : captures)));
	}
	return { observed, asserted };
}
