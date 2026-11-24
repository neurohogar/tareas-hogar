// Spec §6.8: what the page knows about versions. The number of the installed one is written by the
// build (vite.config.ts); the latest is read from the network, the file the build writes in `_app/version.json`.

/** The number of the version this page runs (the changes counted by the build). */
declare const __VERSION_NUMBER__: number;

export const installedNumber = (): number => __VERSION_NUMBER__;

/** The latest published version: the build timestamp (SvelteKit's `version`) and its number. */
export interface LatestVersion {
	version: string;
	number: number;
}

const VERSION_FILE = '/_app/version.json';

/** Without reloading and never from the HTTP cache. `undefined` when it cannot be read (the app could not ask). */
export async function readLatestVersion(): Promise<LatestVersion | undefined> {
	try {
		const response = await fetch(VERSION_FILE, { cache: 'no-store' });
		if (!response.ok) return undefined;
		const { version, number } = (await response.json()) as Partial<LatestVersion>;
		return typeof version === 'string' && typeof number === 'number' ? { version, number } : undefined;
	} catch {
		return undefined;
	}
}
