<template>
	<div
		class="mobile-quick-sale-bar flex-shrink-0 flex flex-col gap-1.5 px-3 py-2 bg-white border-t border-gray-200"
		style="padding-bottom: max(0.5rem, env(safe-area-inset-bottom))"
	>
		<div class="flex items-center justify-between gap-2">
			<span class="text-xs font-medium text-gray-600">{{ __("Total") }}</span>
			<span class="text-base font-bold text-gray-900 tabular-nums whitespace-nowrap">
				{{ formatCurrency(grandTotal, currency) }}
			</span>
		</div>

		<div class="grid grid-cols-2 min-[400px]:flex items-center gap-2">
			<button
				type="button"
				class="col-span-2 flex-shrink-0 flex items-center justify-center gap-1.5 min-h-[48px] px-3 rounded-xl border border-gray-300 bg-white text-gray-800 text-sm font-semibold active:bg-gray-100 whitespace-nowrap touch-manipulation"
				:aria-label="__('View cart with {0} items', [totalQty])"
				@click="emit('open-cart')"
			>
				<span>{{ __("Cart") }}</span>
				<span
					:key="bumpKey"
					class="quick-sale-count min-w-[24px] h-6 px-1.5 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center"
				>
					{{ qtyLabel }}
				</span>
			</button>

			<button
				type="button"
				class="min-w-0 flex-shrink-0 min-h-[48px] px-3 rounded-xl border border-blue-600 bg-white text-blue-700 text-sm font-semibold active:bg-blue-50 disabled:opacity-60 whitespace-normal min-[400px]:whitespace-nowrap touch-manipulation"
				:disabled="busy"
				@click="emit('pay-other')"
			>
				{{ __("Other payment") }}
			</button>

			<button
				type="button"
				class="flex-1 min-w-0 min-h-[48px] px-3 rounded-xl bg-blue-600 text-white text-sm sm:text-base font-bold shadow-sm active:bg-blue-700 disabled:opacity-60 whitespace-normal min-[400px]:whitespace-nowrap touch-manipulation"
				:disabled="busy"
				:aria-busy="busy ? 'true' : 'false'"
				data-raff-quickcash-managed="1"
				@click="emit('pay-cash')"
			>
				{{ busy ? __("Processing...") : __("Pay cash") }}
			</button>
		</div>
	</div>
</template>

<script setup>
import { computed, ref, watch } from "vue"
import { formatCurrency } from "@/utils/currency"

const props = defineProps({
	items: { type: Array, default: () => [] },
	grandTotal: { type: Number, default: 0 },
	currency: { type: String, default: "" },
	busy: { type: Boolean, default: false },
})

const emit = defineEmits(["pay-cash", "pay-other", "open-cart"])

const totalQty = computed(() =>
	props.items.reduce(
		(sum, item) => sum + (Number(item.quantity ?? item.qty) || 0),
		0,
	),
)

// Whole pieces read as 3; weighed items keep up to two decimals.
const qtyLabel = computed(() => Number(totalQty.value.toFixed(2)))

// Each tap that adds an item replays the badge pulse and gives a short buzz.
const bumpKey = ref(0)
watch(
	totalQty,
	(now, before) => {
		if (!(now > (before ?? 0))) return
		bumpKey.value += 1
		if (
			typeof navigator !== "undefined" &&
			typeof navigator.vibrate === "function"
		) {
			try {
				navigator.vibrate(15)
			} catch {
				// Some browsers block vibration without a user gesture; the pulse is enough.
			}
		}
	},
	{ immediate: true },
)
</script>

<style scoped>
.quick-sale-count {
	animation: quick-sale-bump 0.3s ease-out;
}

@keyframes quick-sale-bump {
	0% {
		transform: scale(1);
	}
	40% {
		transform: scale(1.35);
	}
	100% {
		transform: scale(1);
	}
}

@media (prefers-reduced-motion: reduce) {
	.quick-sale-count {
		animation: none;
	}
}
</style>
