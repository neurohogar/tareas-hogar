import { describe, expect, it } from 'vitest';
import {
	versionLabel,
	downloadBytes,
	sizeInText,
	progressPercent,
	progressInText,
	downloadComplete,
	statusText,
	versionDialogLines,
	versionDialogButtons,
	readyToUpdate,
	versionDialogRows,
	type VersionCheck
} from './version-info';

describe('versionLabel', () => {
	it.each([
		['412', '2026-11-24T11:20:00', 'Versión 412 · 24 de noviembre de 2026 · 11:20'],
		['1', '2026-01-01T00:05:00', 'Versión 1 · 1 de enero de 2026 · 00:05'],
		['260', '2026-12-31T23:59:59', 'Versión 260 · 31 de diciembre de 2026 · 23:59'],
		['7', '2027-03-05T17:45:00', 'Versión 7 · 5 de marzo de 2027 · 17:45']
	])('version %s built at %s is shown as %s', (number, built, label) => {
		expect(versionLabel(Number(number), new Date(built))).toBe(label);
	});
});

describe('downloadBytes', () => {
	const files = [
		{ path: '/_app/a.js', size: 1400000 },
		{ path: '/fuentes/atkinson.woff2', size: 600000 },
		{ path: '/fuentes/noto.woff2', size: 5200000 }
	];

	it('sums the size of every file the device does not store yet', () => {
		expect(downloadBytes(files, new Set())).toBe(7200000);
	});

	it('leaves out the files the device already stores', () => {
		expect(downloadBytes(files, new Set(['/fuentes/noto.woff2']))).toBe(2000000);
		expect(downloadBytes(files, new Set(['/fuentes/atkinson.woff2', '/fuentes/noto.woff2']))).toBe(
			1400000
		);
	});

	it('is zero when everything is stored', () => {
		expect(downloadBytes(files, new Set(files.map((file) => file.path)))).toBe(0);
	});
});

describe('sizeInText', () => {
	it.each([
		['7200000', '7,2 MB'],
		['1449999', '1,4 MB'],
		['1000000', '1,0 MB'],
		['12345678', '12,3 MB'],
		['999999', '999 KB'],
		['999000', '999 KB'],
		['512000', '512 KB'],
		['1999', '1 KB'],
		['1000', '1 KB'],
		['0', '0 KB']
	])('%s bytes are shown as %s', (bytes, text) => {
		expect(sizeInText(Number(bytes))).toBe(text);
	});
});

describe('progressPercent and progressInText', () => {
	it.each([
		['7200000', '0', '0 %'],
		['7200000', '3240000', '45 %'],
		['10000', '4599', '45 %'],
		['10000', '9999', '99 %'],
		['10000', '10000', '100 %'],
		['3', '1', '33 %'],
		['3', '2', '66 %']
	])('of %s bytes, %s stored is %s (rounded down)', (total, stored, text) => {
		const download = { total: Number(total), stored: Number(stored) };
		expect(progressInText(download)).toBe(text);
		expect(`${progressPercent(download)} %`).toBe(text);
	});

	it('a download with nothing to store is complete', () => {
		expect(progressPercent({ total: 0, stored: 0 })).toBe(100);
	});
});

describe('downloadComplete', () => {
	it('only when every byte is stored', () => {
		expect(downloadComplete({ total: 10000, stored: 10000 })).toBe(true);
		expect(downloadComplete({ total: 10000, stored: 9999 })).toBe(false);
		expect(downloadComplete({ total: 0, stored: 0 })).toBe(true);
	});
});

const newVersion = (total: number, stored: number): VersionCheck => ({
	kind: 'newVersion',
	download: { total, stored }
});

describe('statusText', () => {
	it.each([
		['upToDate', { kind: 'upToDate' }, 'Al día'],
		['offline', { kind: 'offline' }, 'Sin conexión: no se pudo consultar'],
		['nothing stored', newVersion(7200000, 0), 'Descargando 0 %'],
		['45 % stored', newVersion(7200000, 3240000), 'Descargando 45 %'],
		['all but one byte', newVersion(10000, 9999), 'Descargando 99 %'],
		['everything stored', newVersion(10000, 10000), 'Lista: tocá Actualizar']
	] as const)('%s', (_name, check, text) => {
		expect(statusText(check)).toBe(text);
	});
});

describe('the Versión dialog', () => {
	it.each([
		['downloading', newVersion(10000, 4500), 'Actual, Última, Estado, Tamaño', 'Cerrar'],
		['downloaded', newVersion(10000, 10000), 'Actual, Última, Estado, Tamaño', 'Actualizar, Cerrar'],
		['up to date', { kind: 'upToDate' }, 'Actual, Última, Estado', 'Cerrar'],
		['offline', { kind: 'offline' }, 'Actual, Estado', 'Cerrar']
	] as const)('%s: lines %s and buttons %s', (_name, check, lines, buttons) => {
		expect(versionDialogLines(check).join(', ')).toBe(lines);
		expect(versionDialogButtons(check).join(', ')).toBe(buttons);
	});
});

describe('readyToUpdate', () => {
	it('only a new version completely downloaded', () => {
		expect(readyToUpdate(newVersion(10000, 10000))).toBe(true);
		expect(readyToUpdate(newVersion(10000, 9999))).toBe(false);
		expect(readyToUpdate({ kind: 'upToDate' })).toBe(false);
		expect(readyToUpdate({ kind: 'offline' })).toBe(false);
	});
});

describe('versionDialogRows', () => {
	it('gives each line its text: versions, status and size of the download', () => {
		const check = { kind: 'newVersion', download: { total: 7200000, stored: 3240000 } } as const;
		expect(versionDialogRows({ check, current: 'A', latest: 'B' })).toEqual([
			{ label: 'Actual', text: 'A' },
			{ label: 'Última', text: 'B' },
			{ label: 'Estado', text: 'Descargando 45 %' },
			{ label: 'Tamaño', text: '7,2 MB' }
		]);
	});

	it('offline shows only the current version and the status', () => {
		expect(versionDialogRows({ check: { kind: 'offline' }, current: 'A', latest: 'B' }).map((r) => r.label)).toEqual([
			'Actual',
			'Estado'
		]);
	});
});
