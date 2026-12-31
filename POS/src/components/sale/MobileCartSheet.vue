<template>
	<div :class="isDesktop ? 'flex min-w-0 flex-1' : ''">
		<button
			v-if="!isDesktop && showStickyBar"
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

		<Teleport to="body" :disabled="isDesktop">
			<div v-show="isDesktop || isOpen" :class="isDesktop ? 'h-full min-h-0 min-w-0 overflow-hidden' : 'fixed inset-0 z-[200]'" :role="isDesktop ? undefined : 'presentation'">
				<template v-if="!isDesktop">
					<button class="absolute inset-0 h-full w-full bg-black/40" :aria-label="__('Close cart')" @click="close" />
				</template>
				<section data-mobile-cart-sheet :class="isDesktop ? 'flex h-full min-h-0 min-w-0 flex-col overflow-hidden' : 'absolute inset-x-0 bottom-[var(--pos-footer-h,24px)] flex h-[calc(100dvh_-_var(--pos-footer-h,24px))] max-h-[calc(100dvh_-_var(--pos-footer-h,24px))] min-h-0 flex-col overflow-hidden rounded-t-2xl bg-gray-50 shadow-2xl transition-transform duration-200 pb-[env(safe-area-inset-bottom)]'" :role="isDesktop || !isOpen ? undefined : 'dialog'" :aria-modal="isDesktop || !isOpen ? undefined : 'true'" :aria-label="isDesktop || !isOpen ? undefined : __('Cart')" :aria-expanded="isDesktop ? undefined : String(isOpen)">
					<header v-if="!isDesktop" class="flex min-h-14 shrink-0 items-center justify-between border-b border-gray-200 bg-white px-4">
						<h2 class="font-semibold">{{ __('Cart') }}</h2>
						<button type="button" class="min-h-11 min-w-11 rounded-lg text-gray-700 hover:bg-gray-100" :aria-label="__('Close cart')" @click="close">×</button>
					</header>
					<ToastSlot v-if="!isDesktop && isOpen" :priority="1" />
					<div :class="isDesktop ? 'flex min-h-0 min-w-0 flex-1 overflow-hidden' : 'min-h-0 flex-1 overflow-y-auto overscroll-contain'"><slot /></div>
				</section>
			</div>
		</Teleport>
	</div>
</template>

<script setup>
import ToastSlot from "@/components/common/ToastSlot.vue";
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { formatCurrency } from '@/utils/currency';
import { acquireBodyScrollLock, releaseBodyScrollLock } from './bodyScrollLock';

const props = defineProps({
	isDesktop: { type: Boolean, default: false },
	itemCount: { type: Number, default: 0 },
	total: { type: Number, default: 0 },
	currency: { type: String, default: 'USD' },
	showStickyBar: { type: Boolean, default: true },
});

const emit = defineEmits(["open-change"]);
const isOpen = ref(false);
watch(isOpen, (open) => emit("open-change", open), { flush: "sync" });
const formattedTotal = computed(() => formatCurrency(props.total, props.currency));
const ownerToken = `mobileCartSheet:${Math.random().toString(36).slice(2)}`;
let activeToken = null;
let ownsHistoryEntry = false;
let ownsScrollLock = false;
const retiringTokens = new Set();
function acquireScrollLock() {
	if (ownsScrollLock) return;
	acquireBodyScrollLock(ownerToken);
	ownsScrollLock = true;
}

function releaseScrollLock() {
	if (!ownsScrollLock) return;
	releaseBodyScrollLock(ownerToken);
	ownsScrollLock = false;
}

function retireHistoryEntry() {
	if (!ownsHistoryEntry || !activeToken) return;
	const token = activeToken;
	activeToken = null;
	if (window.history.state?.mobileCartSheet === token) {
		retiringTokens.add(token);
		window.history.back();
	} else {
		window.removeEventListener('popstate', onPopstate);
	}
	ownsHistoryEntry = false;
}

function close() {
	if (!isOpen.value) return;
	isOpen.value = false;
	releaseScrollLock();
	window.removeEventListener('keydown', onKeydown);
	retireHistoryEntry();
}

function onKeydown(event) {
	if (event.key === 'Escape') close();
}

function onPopstate(event) {
	const currentToken = window.history.state?.mobileCartSheet;
	const retiredToken = event.state?.mobileCartSheet;
	if (retiredToken && retiringTokens.has(retiredToken)) {
		retiringTokens.delete(retiredToken);
		if (activeToken) return;
	}
	if (retiringTokens.size && activeToken && currentToken === activeToken) {
		retiringTokens.delete(retiringTokens.values().next().value);
		return;
	}
	if (retiringTokens.size && !event.state?.mobileCartSheet) {
		retiringTokens.delete(retiringTokens.values().next().value);
		if (activeToken) return;
	}
	// The browser already retired our entry by navigating back.
	ownsHistoryEntry = false;
	activeToken = null;
	close();
	window.removeEventListener('popstate', onPopstate);
}

function open() {
	if (isOpen.value || props.isDesktop) return;
	const previousState = window.history.state;
	activeToken = `${ownerToken}:${Math.random().toString(36).slice(2)}`;
	acquireScrollLock();
	isOpen.value = true;
	window.history.pushState({ ...(previousState || {}), mobileCartSheet: activeToken }, '');
	ownsHistoryEntry = true;
	window.addEventListener('keydown', onKeydown);
	window.addEventListener('popstate', onPopstate);
}

watch(() => props.isDesktop, (isDesktop) => {
	if (isDesktop && isOpen.value) close();
});

onBeforeUnmount(() => {
	if (isOpen.value) {
		releaseScrollLock();
		window.removeEventListener('keydown', onKeydown);
		retireHistoryEntry();
	} else {
		window.removeEventListener('popstate', onPopstate);
	}
});
defineExpose({ open, close });
</script>
