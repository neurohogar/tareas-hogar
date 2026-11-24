<script lang="ts">
	import { updateScreenContent } from '#lib/core/update-screen.ts';
	import { versionLabel } from '#lib/core/version-info.ts';
	import NoConnectionStrip from './NoConnectionStrip.svelte';
	import { continueWithoutUpdating, currentStamp, downloadOf, latestStamp } from './update.svelte.ts';

	// Spec §6.8, What the update screen shows: icon, status, bar with its percentage, size, current and latest
	// version and the button, which is always in view (it is the footer; what is above scrolls if the screen is short).
	const download = $derived(downloadOf());
	const content = $derived(download ? updateScreenContent(download) : undefined);
	const labelOf = ({ number, built }: { number: number; built: Date }) => versionLabel(number, built);
</script>

<div class="update-screen">
	<NoConnectionStrip onScreen />
	<div class="info">
		<svg class="icon" role="img" aria-label="Actualizando" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="96" fill="#3f6f5a" /><path d="M150 262l70 70 142-152" fill="none" stroke="#f7f5f0" stroke-width="44" stroke-linecap="round" stroke-linejoin="round" /></svg>
		{#if content}
			<p class="status">{content.status}</p>
			<div class="bar-line">
				<div class="bar" role="progressbar" aria-label="Progreso de la descarga" aria-valuemin="0" aria-valuemax="100" aria-valuenow={content.percent}>
					<div class="fill" style:width="{content.percent}%"></div>
				</div>
				<span class="percent">{content.progress}</span>
			</div>
			<p class="size">{content.size}</p>
		{/if}
		<p class="version">Actual: {labelOf(currentStamp)}</p>
		<p class="version">Última: {labelOf(latestStamp())}</p>
	</div>
	<div class="footer">
		<button type="button" onclick={continueWithoutUpdating}>Continuar sin actualizar</button>
	</div>
</div>

<style>
	.update-screen {
		position: fixed;
		inset: 0;
		z-index: 2147483647;
		display: grid;
		grid-template-rows: minmax(0, 1fr) auto;
		background: var(--page-background);
		color: var(--text);
	}

	.info {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: safe center;
		gap: 0.5rem;
		overflow-y: auto;
		padding: 2.5rem 1.5rem 1rem;
		text-align: center;
	}

	.icon {
		width: 96px;
		height: 96px;
		flex: none;
		margin-bottom: 0.5rem;
	}

	@media (prefers-reduced-motion: no-preference) {
		.icon {
			animation: update-pulse 2s ease-in-out infinite alternate;
		}
	}

	@media (max-height: 480px) {
		.icon {
			width: 48px;
			height: 48px;
		}
	}

	@keyframes update-pulse {
		from {
			opacity: 0.6;
			transform: scale(0.96);
		}
		to {
			opacity: 1;
			transform: scale(1);
		}
	}

	p {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.status {
		font-weight: 600;
	}

	.bar-line {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		width: min(24rem, 100%);
	}

	.bar {
		flex: 1;
		height: 0.75rem;
		overflow: hidden;
		border-radius: 0.375rem;
		background: var(--border);
	}

	.fill {
		height: 100%;
		background: var(--accent);
	}

	.percent {
		min-width: 3.5rem;
		font-variant-numeric: tabular-nums;
		text-align: right;
	}

	.size,
	.version {
		color: var(--text-muted);
		font-size: 0.9rem;
	}

	.footer {
		display: flex;
		justify-content: center;
		padding: 0.75rem 1.5rem max(1rem, env(safe-area-inset-bottom));
	}

	button {
		width: min(24rem, 100%);
		min-height: 48px;
		padding: 0 1.5rem;
		border: 1px solid var(--accent);
		border-radius: 0.5rem;
		background: var(--accent);
		color: var(--surface);
		font-weight: 600;
		cursor: pointer;
	}
</style>
