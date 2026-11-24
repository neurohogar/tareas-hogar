// Spec §6.8, A version: what the build writes in `_app/version.json` and where the number comes from.
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Adapter } from '@sveltejs/kit';

interface VersionFile {
	path: string;
	size: number;
}

/** The number of a version: the changes (commits) of the history that is built. The build fails if it cannot be counted. */
export function versionNumber(): number {
	const text = execSync('git rev-list --count HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
	const number = Number(text);
	if (!Number.isInteger(number) || number < 1) throw new Error(`Could not compute the version number: «${text}»`);
	return number;
}

function filesUnder(dir: string, prefix: string): string[] {
	return (readdirSync(dir, { recursive: true }) as string[])
		.filter((name) => statSync(join(dir, name)).isFile())
		.map((name) => `${prefix}${name.split('\\').join('/')}`);
}

/** The files the service worker stores for a version: the app (`/`), the Vite files and those of `static/` (fonts and emoji set included). */
export function versionFiles(buildDir: string, staticDir: string): VersionFile[] {
	const paths = ['/', ...filesUnder(join(buildDir, '_app/immutable'), '/_app/immutable/'), ...filesUnder(staticDir, '/')];
	return paths.map((path) => ({ path, size: statSync(join(buildDir, path === '/' ? 'index.html' : path)).size }));
}

/** Rewrites `_app/version.json` (SvelteKit writes only `version`) with the number and the files with their sizes. */
export function writeVersionManifest(buildDir: string, staticDir: string, number: number): void {
	const file = join(buildDir, '_app/version.json');
	const { version } = JSON.parse(readFileSync(file, 'utf8')) as { version: string };
	writeFileSync(file, JSON.stringify({ version, number, files: versionFiles(buildDir, staticDir) }));
}

/** The adapter, followed by the version file written over what SvelteKit leaves in the build. */
export function withVersionManifest(adapter: Adapter, number: number, buildDir = 'build', staticDir = 'static'): Adapter {
	return {
		...adapter,
		async adapt(builder) {
			await adapter.adapt(builder);
			if (!existsSync(join(buildDir, '_app/version.json'))) throw new Error('The build has no _app/version.json');
			writeVersionManifest(buildDir, staticDir, number);
		}
	};
}
