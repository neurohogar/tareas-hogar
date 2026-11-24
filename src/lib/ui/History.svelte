<script lang="ts">
	import { history, type HistoryEntry } from '#lib/core/history.ts';
	import { taskName } from '#lib/core/task-name.ts';
	import { goto } from '$app/navigation';
	import { hasEntryBehind, useSession } from './session';
	import { registerOpen } from './update.svelte.ts';

	const session = useSession();
	const groups = $derived(history(session.tasks, session.completions, session.now));

	/** The entry whose Borrar awaits confirmation, with its day's header, when tapped. */
	let toDelete = $state.raw<{ entry: HistoryEntry; header: string } | undefined>(undefined);

	/** Like Back: returns to the entry of Pendientes, or replaces this one if opened directly. */
	function back() {
		if (hasEntryBehind()) window.history.back();
		else void goto('/', { replaceState: true });
	}

	// Spec §6.8: the Borrar confirmation counts as something open.
	$effect(() => {
		if (toDelete) return registerOpen('historyDeleteConfirmation');
	});

	function deleteCompletion(entry: HistoryEntry) {
		toDelete = undefined;
		session.deleteCompletion(entry.completion);
	}
</script>

<section>
	<header class="header">
		<button type="button" class="back" aria-label="Volver" onclick={back}>
			<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
				<path d="M19 12H5M12 19l-7-7 7-7" />
			</svg>
		</button>
		<h1>Historial</h1>
	</header>
	{#each groups as { header, entries } (header)}
		<h2>{header}</h2>
		<ul class="list">
			{#each entries as entry (entry.completion.id)}
				<li class="entry">
					<!-- The button covers the entry outside Borrar: tapping it opens the task edit. -->
					<button type="button" class="title" onclick={() => session.openTask(entry.task)}>{taskName(entry.task)}</button>
					<span class="hour">{entry.timeText}</span>
					<button type="button" class="delete" onclick={() => (toDelete = { entry, header })}>Borrar</button>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="empty">Todavía no completaste nada</p>
	{/each}
</section>

{#if toDelete}
	{@const { entry, header } = toDelete}
	<div class="backdrop" role="alertdialog" aria-modal="true" aria-labelledby="title-delete-completion">
		<div class="box">
			<p id="title-delete-completion">¿Borrar «{taskName(entry.task)}» de {header}, {entry.timeText}?</p>
			<div class="actions">
				<button type="button" onclick={() => (toDelete = undefined)}>Cancelar</button>
				<button type="button" class="primary" onclick={() => deleteCompletion(entry)}>Borrar</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.header {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		margin: 0.5rem 0 1rem;
	}

	h1 {
		font-size: 1.4rem;
		margin: 0;
	}

	.back {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 44px;
		min-height: 44px;
		padding: 0;
		border: 1px solid transparent;
		border-radius: 0.4rem;
		background: transparent;
		color: var(--text);
		cursor: pointer;
	}

	h2 {
		font-size: 1rem;
		margin: 1.25rem 0 0.25rem;
		color: var(--text-muted);
	}

	.list {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.entry {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 48px;
		border-bottom: 1px solid var(--border);
	}

	.title {
		flex: 1;
		padding: 0;
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	.title::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	.hour {
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}

	.delete {
		position: relative;
		min-height: 44px;
		padding: 0 0.75rem;
		border: 0;
		background: transparent;
		color: var(--error);
		cursor: pointer;
	}

	.empty {
		color: var(--text-muted);
	}

	.backdrop {
		position: fixed;
		inset: 0;
		/* Above the menu and the rows (z-index 1), whatever the DOM order. */
		z-index: 2;
		display: grid;
		place-items: center;
		background: color-mix(in srgb, black 35%, transparent);
	}

	.box {
		width: min(24rem, calc(100% - 2rem));
		box-sizing: border-box;
		padding: 1rem;
		border-radius: 0.75rem;
		background: var(--surface);
	}

	.box p {
		margin: 0;
	}

	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 0.75rem;
	}

	.actions button {
		min-height: 44px;
		padding: 0 1rem;
		border: 1px solid var(--border);
		border-radius: 0.4rem;
		background: transparent;
		color: var(--text);
		cursor: pointer;
	}

	.actions .primary {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--surface);
	}
</style>
