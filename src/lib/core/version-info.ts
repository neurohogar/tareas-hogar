// Spec §6.8: the version information shown on the update screen and in the «Versión»
// dialog: the label of a version, the size of the download, the progress and the status.
// The core receives what the app learned (build/_app/version.json, the bytes stored); it
// reads no network and no storage.
import { dayOfMonth, yearOf } from './days';
import { monthName, timeInText } from './dates-in-text';

/** Spec §6.8, A version: «Versión 412 · 24 de noviembre de 2026 · 11:20» (local time, 24 h). */
export function versionLabel(number: number, built: Date): string {
	const date = `${dayOfMonth(built)} de ${monthName(built)} de ${yearOf(built)}`;
	return `Versión ${number} · ${date} · ${timeInText(built)}`;
}

/** A file of a version, as `files` of build/_app/version.json lists it. */
export interface VersionFile {
	path: string;
	size: number;
}

/** Spec §6.8, Size of the download: the sum of the files of the latest version the device does not store yet. */
export function downloadBytes(files: readonly VersionFile[], storedPaths: ReadonlySet<string>): number {
	return files
		.filter((file) => !storedPaths.has(file.path))
		.reduce((sum, file) => sum + file.size, 0);
}

const BYTES_PER_MB = 1000000;
const BYTES_PER_TENTH_OF_MB = 100000;
const BYTES_PER_KB = 1000;

/** Spec §6.8, Size of the download: decimal «1,4 MB» with one decimal and a comma; below 1 MB, «512 KB». */
export function sizeInText(bytes: number): string {
	if (bytes < BYTES_PER_MB) return `${Math.floor(bytes / BYTES_PER_KB)} KB`;
	const tenths = Math.floor(bytes / BYTES_PER_TENTH_OF_MB);
	return `${Math.floor(tenths / 10)},${tenths % 10} MB`;
}

/** The download of a new version: its size in bytes and the bytes already stored. */
export interface Download {
	total: number;
	stored: number;
}

/** Spec §6.8, Progress: the download is complete only when every byte is stored. */
export function downloadComplete(download: Download): boolean {
	return download.stored >= download.total;
}

/** Spec §6.8, Progress: bytes stored over the size of the download, rounded down; 100 only when complete. */
export function progressPercent(download: Download): number {
	if (downloadComplete(download)) return 100;
	return Math.floor((download.stored * 100) / download.total);
}

/** Spec §6.8, Progress: shown as «45 %». */
export function progressInText(download: Download): string {
	return `${progressPercent(download)} %`;
}

/** What the app learned at the last opening or return from the background (§6.8, When it asks). */
export type VersionCheck =
	| { kind: 'upToDate' }
	| { kind: 'offline' }
	| { kind: 'newVersion'; download: Download };

/** Spec §6.8, Status: the same texts on the update screen and in the dialog. */
export function statusText(check: VersionCheck): string {
	switch (check.kind) {
		case 'upToDate':
			return 'Al día';
		case 'offline':
			return 'Sin conexión: no se pudo consultar';
		case 'newVersion':
			return downloadComplete(check.download)
				? 'Lista: tocá Actualizar'
				: `Descargando ${progressInText(check.download)}`;
	}
}

/** A line of the «Versión» dialog, by its label («Actual: », «Última: », «Estado: », «Tamaño: »). */
export type VersionDialogLine = 'Actual' | 'Última' | 'Estado' | 'Tamaño';

/**
 * Spec §6.8, The «Versión» dialog: the current version and the status always; the latest
 * version unless the app could not ask; the size only while there is a download pending or done.
 */
export function versionDialogLines(check: VersionCheck): VersionDialogLine[] {
	if (check.kind === 'offline') return ['Actual', 'Estado'];
	if (check.kind === 'upToDate') return ['Actual', 'Última', 'Estado'];
	return ['Actual', 'Última', 'Estado', 'Tamaño'];
}

/** Spec §6.8, The «Versión» dialog: «Actualizar» only with the download complete; «Cerrar» always. */
export function versionDialogButtons(check: VersionCheck): ('Actualizar' | 'Cerrar')[] {
	return readyToUpdate(check) ? ['Actualizar', 'Cerrar'] : ['Cerrar'];
}

/** Spec §6.8: the new version is completely downloaded and not applied yet («Lista: tocá Actualizar»). */
export function readyToUpdate(check: VersionCheck): boolean {
	return check.kind === 'newVersion' && downloadComplete(check.download);
}

/** The versions and the check a «Versión» dialog is built from. */
export interface VersionDialogFacts {
	check: VersionCheck;
	current: string;
	latest: string;
}

/** Spec §6.8, The «Versión» dialog: each line to show, with its label and its text. */
export function versionDialogRows(facts: VersionDialogFacts): { label: VersionDialogLine; text: string }[] {
	const { check, current, latest } = facts;
	const textOf = (line: VersionDialogLine): string => {
		if (line === 'Actual') return current;
		if (line === 'Última') return latest;
		if (line === 'Estado') return statusText(check);
		// «Tamaño» is a line only of a new version (versionDialogLines), so the download exists.
		return sizeInText((check as { download: Download }).download.total);
	};
	return versionDialogLines(check).map((label) => ({ label, text: textOf(label) }));
}
