<script lang="ts">
	import { VERSION_NOTICE } from '#lib/core/update-screen.ts';
	import { applyUpdate } from './update.svelte.ts';

	// Spec §6.8: «Hay una versión nueva» with its only button. It sits where the undo notice does, above it
	// when that one is shown (the undo notice publishes its height and gap), and it has no other way to close.
	let el: HTMLElement | undefined = $state();

	// Expose the real height so the content (and the panel) reserves space for it, like the undo notice does.
	$effect(() => {
		if (!el) return;
		const root = document.documentElement.style;
		const publish = () => root.setProperty('--version-reserve', `calc(${el!.offsetHeight}px + 1.5rem)`);
		const observer = new ResizeObserver(publish);
		observer.observe(el);
		publish();
		return () => {
			observer.disconnect();
			root.removeProperty('--version-reserve');
		};
	});
</script>

<div class="notice" role="status" bind:this={el}>
	<span>{VERSION_NOTICE.text}</span>
	<button type="button" onclick={applyUpdate}>{VERSION_NOTICE.button}</button>
</div>

<style>
	.notice {
		position: fixed;
		left: 1rem;
		right: calc(56px + 2.5rem);
		bottom: calc(var(--notice-base, 1.25rem) + var(--notice-height, 0px) + var(--notice-gap, 0px));
		z-index: 20;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		max-width: 28rem;
		padding: 0.5rem 0.5rem 0.5rem 1rem;
		border-radius: 8px;
		background: var(--text);
		color: var(--page-background);
	}

	button {
		min-height: 44px;
		padding: 0 0.75rem;
		border: 0;
		background: transparent;
		color: inherit;
		font-weight: 600;
		cursor: pointer;
	}
</style>
