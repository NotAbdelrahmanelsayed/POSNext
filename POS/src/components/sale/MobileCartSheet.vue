<template>
	<div :class="isDesktop ? 'flex min-w-0 flex-1' : ''">
		<div v-if="isDesktop" class="h-full min-h-0">
			<slot />
		</div>
		<template v-else>
			<button
				type="button"
				class="fixed inset-x-0 z-[110] flex min-h-11 items-center justify-between gap-3 border-t border-gray-200 bg-white px-4 py-2 shadow-[0_-4px_16px_rgba(0,0,0,0.12)] pb-[env(safe-area-inset-bottom)] text-gray-900"
				:style="{ bottom: 'var(--pos-footer-h, 24px)' }"
				:aria-expanded="isOpen"
				:aria-label="__('View cart')"
				@click="open"
			>
				<span class="flex min-w-0 items-center gap-2 text-sm font-semibold">
					<span class="rounded-full bg-blue-100 px-2 py-0.5 text-blue-800">{{ itemCount }}</span>
					<span>{{ __('View cart') }}</span>
				</span>
				<bdi class="shrink-0 text-sm font-bold">{{ formattedTotal }}</bdi>
			</button>

			<Teleport to="body">
				<div v-if="isOpen" class="fixed inset-0 z-[200]" role="presentation">
					<button
						class="absolute inset-0 h-full w-full bg-black/40"
						:aria-label="__('Close cart')"
						@click="close"
					/>
					<section
						class="absolute inset-x-0 bottom-[var(--pos-footer-h,24px)] flex max-h-[calc(100dvh_-_var(--pos-footer-h,24px))] min-h-0 flex-col overflow-hidden rounded-t-2xl bg-gray-50 shadow-2xl transition-transform duration-200 pb-[env(safe-area-inset-bottom)]"
						role="dialog"
						aria-modal="true"
						:aria-label="__('Cart')"
						aria-expanded="true"
					>
						<header class="flex min-h-14 shrink-0 items-center justify-between border-b border-gray-200 bg-white px-4">
							<h2 class="font-semibold">{{ __('Cart') }}</h2>
							<button type="button" class="min-h-11 min-w-11 rounded-lg text-gray-700 hover:bg-gray-100" :aria-label="__('Close cart')" @click="close">×</button>
						</header>
						<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain"><slot /></div>
					</section>
				</div>
			</Teleport>
		</template>
	</div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from 'vue';
import { formatCurrency } from '@/utils/currency';

const props = defineProps({
	isDesktop: { type: Boolean, default: false },
	itemCount: { type: Number, default: 0 },
	total: { type: Number, default: 0 },
	currency: { type: String, default: 'USD' },
});

const isOpen = ref(false);
const formattedTotal = computed(() => formatCurrency(props.total, props.currency));
let previousOverflow = '';
let historyEntryAdded = false;

function close() {
	if (!isOpen.value) return;
	isOpen.value = false;
	document.body.style.overflow = previousOverflow;
	window.removeEventListener('keydown', onKeydown);
	window.removeEventListener('popstate', onPopstate);
	if (historyEntryAdded && window.history.state?.mobileCartSheet) window.history.back();
	historyEntryAdded = false;
}

function onKeydown(event) {
	if (event.key === 'Escape') close();
}

function onPopstate() {
	historyEntryAdded = false;
	close();
}

function open() {
	if (isOpen.value) return;
	previousOverflow = document.body.style.overflow;
	document.body.style.overflow = 'hidden';
	isOpen.value = true;
	window.history.pushState({ ...(window.history.state || {}), mobileCartSheet: true }, '');
	historyEntryAdded = true;
	window.addEventListener('keydown', onKeydown);
	window.addEventListener('popstate', onPopstate);
}

onBeforeUnmount(() => {
	if (!isOpen.value) return;
	document.body.style.overflow = previousOverflow;
	window.removeEventListener('keydown', onKeydown);
	window.removeEventListener('popstate', onPopstate);
});
</script>
