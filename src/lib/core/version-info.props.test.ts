import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
	downloadBytes,
	downloadComplete,
	progressPercent,
	sizeInText,
	statusText,
	versionDialogButtons,
	versionDialogLines,
	versionDialogRows,
	type Download,
	type VersionCheck
} from './version-info';

const download = fc
	.record({ total: fc.integer({ min: 1, max: 1e9 }), stored: fc.integer({ min: 0, max: 2e9 }) })
	.map((d): Download => d);

const check: fc.Arbitrary<VersionCheck> = fc.oneof(
	fc.constant<VersionCheck>({ kind: 'upToDate' }),
	fc.constant<VersionCheck>({ kind: 'offline' }),
	download.map((d): VersionCheck => ({ kind: 'newVersion', download: d }))
);

describe('progressPercent', () => {
	it('stays within 0 and 100 and is 100 only when complete', () => {
		fc.assert(
			fc.property(download, (d) => {
				const percent = progressPercent(d);
				expect(percent).toBeGreaterThanOrEqual(0);
				expect(percent).toBeLessThanOrEqual(100);
				if (downloadComplete(d)) expect(percent).toBe(100);
				if (!downloadComplete(d)) expect(percent).toBeLessThan(100);
			})
		);
	});

	it('does not decrease as more bytes are stored', () => {
		fc.assert(
			fc.property(download, fc.integer({ min: 0, max: 1e6 }), (d, more) => {
				expect(progressPercent({ ...d, stored: d.stored + more })).toBeGreaterThanOrEqual(progressPercent(d));
			})
		);
	});
});

describe('downloadBytes', () => {
	const files = fc.uniqueArray(fc.record({ path: fc.string({ minLength: 1 }), size: fc.nat(1e7) }), {
		selector: (f) => f.path
	});

	it('is zero with everything stored and the whole sum with nothing stored', () => {
		fc.assert(
			fc.property(files, (list) => {
				expect(downloadBytes(list, new Set(list.map((f) => f.path)))).toBe(0);
				expect(downloadBytes(list, new Set())).toBe(list.reduce((sum, f) => sum + f.size, 0));
			})
		);
	});

	it('storing more files never increases the download', () => {
		fc.assert(
			fc.property(files, fc.nat(20), (list, n) => {
				const some = new Set(list.slice(0, n).map((f) => f.path));
				const more = new Set(list.slice(0, n + 1).map((f) => f.path));
				expect(downloadBytes(list, more)).toBeLessThanOrEqual(downloadBytes(list, some));
			})
		);
	});
});

describe('sizeInText', () => {
	it('always ends in KB or MB and uses a comma, never a point', () => {
		fc.assert(
			fc.property(fc.nat(5e9), (bytes) => {
				const text = sizeInText(bytes);
				expect(text).toMatch(/^\d+(,\d)? (KB|MB)$/);
				expect(text.endsWith('MB')).toBe(bytes >= 1e6);
			})
		);
	});
});

describe('the «Versión» dialog', () => {
	it('always shows Actual and Estado, and the buttons end with Cerrar', () => {
		fc.assert(
			fc.property(check, (c) => {
				const lines = versionDialogLines(c);
				expect(lines).toContain('Actual');
				expect(lines).toContain('Estado');
				expect(versionDialogButtons(c).at(-1)).toBe('Cerrar');
			})
		);
	});

	it('the rows follow the lines and the status row is the status text', () => {
		fc.assert(
			fc.property(check, (c) => {
				const rows = versionDialogRows({ check: c, current: 'a', latest: 'b' });
				expect(rows.map((r) => r.label)).toEqual(versionDialogLines(c));
				expect(rows.find((r) => r.label === 'Estado')?.text).toBe(statusText(c));
			})
		);
	});

	it('Actualizar is offered exactly when the status says it is ready', () => {
		fc.assert(
			fc.property(check, (c) => {
				expect(versionDialogButtons(c).includes('Actualizar')).toBe(statusText(c).startsWith('Lista'));
			})
		);
	});
});
