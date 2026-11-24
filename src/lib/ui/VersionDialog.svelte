<script lang="ts">
	import { onMount } from 'svelte';
	import { takeBack } from '#lib/adapters/back.ts';
	import {
		sizeInText,
		statusText,
		versionDialogButtons,
		versionDialogLines,
		versionLabel,
		type VersionDialogLine
	} from '#lib/core/version-info.ts';
	import { applyUpdate, currentStamp, downloadOf, latestStamp, registerOpen, versionCheck } from './update.svelte.ts';

	// Spec §6.8, The «Versión» dialog: what the app learned at the last opening or return, following the download.
	let { onClose }: { onClose: () => void } = $props();

	const check = $derived(versionCheck());
	const lines = $derived(versionDialogLines(check));
	const buttons = $derived(versionDialogButtons(check));

	const labelOf = ({ number, built }: { number: number; built: Date }) => versionLabel(number, built);

	function textOf(line: VersionDialogLine): string {
		if (line === 'Actual') return labelOf(currentStamp);
		if (line === 'Última') return labelOf(latestStamp());
		if (line === 'Estado') return statusText(check);
		return sizeInText(downloadOf()?.total ?? 0);
	}

	let box: HTMLDivElement;
	onMount(() => {
		box.querySelector('button')?.focus();
		const stopRegistering = registerOpen('versionDialog');
		const layer = takeBack(() => {
			onClose();
			return false;
		});
		return () => {
			layer.release();
			stopRegistering();
		};
	});
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && onClose()} />

<div class="panel">
	<div class="box" role="dialog" aria-modal="true" aria-labelledby="version-title" bind:this={box}>
		<h2 id="version-title">Versión</h2>
		<ul>
			{#each lines as line (line)}
				<li><span class="label">{line}:</span> {textOf(line)}</li>
			{/each}
		</ul>
		<div class="actions">
			{#each buttons as button (button)}
				{#if button === 'Actualizar'}
					<button type="button" class="primary" onclick={applyUpdate}>Actualizar</button>
				{:else}
					<button type="button" onclick={onClose}>Cerrar</button>
				{/if}
			{/each}
		</div>
	</div>
</div>

<style>
	.panel {
		position: fixed;
		inset: 0;
		top: var(--strip-height, 0px);
		z-index: 10;
		display: grid;
		place-items: center;
		background: color-mix(in srgb, black 35%, transparent);
	}

	.box {
		width: min(24rem, calc(100% - 2rem));
		max-height: calc(100% - 2rem);
		overflow-y: auto;
		box-sizing: border-box;
		padding: 1rem;
		border-radius: 0.75rem;
		background: var(--surface);
	}

	h2 {
		margin: 0 0 0.5rem;
		font-size: 1.2rem;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		padding: 0.35rem 0;
		overflow-wrap: anywhere;
	}

	.label {
		color: var(--text-muted);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 0.75rem;
	}

	button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		padding: 0 1rem;
		border: 1px solid var(--border);
		border-radius: 0.4rem;
		background: transparent;
		color: var(--text);
		cursor: pointer;
	}

	button.primary {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--surface);
	}
</style>
