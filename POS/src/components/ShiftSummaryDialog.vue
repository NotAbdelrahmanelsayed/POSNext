<template>
	<Dialog v-model="open" :options="{ title: __('Current Shift'), size: 'md' }">
		<template #body-content>
			<div class="flex flex-col gap-3" data-testid="shift-summary">
				<div v-if="isOffline" class="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800 text-start">
					{{ __("Connect to the internet to see the shift numbers.") }}
				</div>
				<div v-else-if="loading" class="text-center py-8" data-testid="shift-summary-loading">
					<div class="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
				</div>
				<div v-else-if="errorMessage" class="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700 text-start">
					{{ errorMessage }}
				</div>
				<template v-else-if="summary">
					<p class="text-sm text-gray-500 text-start">
						{{ formatProfileLabel(summary.profile, __("POS Branch")) }}
						<span v-if="summary.startedAt"> · {{ __("Started {0}", [formatStart(summary.startedAt)]) }}</span>
					</p>
					<!-- Blind count: the shop hides the expected cash, so no money figure shows here either;
					     opening + sales - expenses would give it away. Counts only, like the close screen. -->
					<div v-if="hideExpectedAmount" class="rounded-lg border border-gray-200 bg-white p-3 text-start" data-testid="shift-summary-blind">
						<div class="text-sm font-medium text-gray-800">{{ __("{0} invoices", [summary.salesCount]) }}</div>
						<div v-if="summary.returnsCount > 0" class="text-sm text-gray-600 mt-1">{{ __("{0} returns", [summary.returnsCount]) }}</div>
						<div v-if="summary.expensesCount > 0" class="text-sm text-gray-600 mt-1">{{ __("{0} expenses", [summary.expensesCount]) }}</div>
					</div>
					<div v-else class="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
						<div class="rounded-lg border border-blue-200 bg-blue-50 p-3 text-start">
							<div class="text-xs font-medium text-blue-700">{{ __("Sales") }}</div>
							<div class="text-base font-bold text-blue-900 tabular-nums break-words" data-testid="shift-summary-sales">{{ money(summary.sales) }}</div>
							<div class="text-xs text-blue-700">{{ __("{0} invoices", [summary.salesCount]) }}</div>
						</div>
						<div class="rounded-lg border border-green-200 bg-green-50 p-3 text-start">
							<div class="text-xs font-medium text-green-700">{{ __("Net Sales") }}</div>
							<div class="text-base font-bold text-green-900 tabular-nums break-words" data-testid="shift-summary-net">{{ money(summary.netSales) }}</div>
							<div class="text-xs text-green-700">{{ __("After returns") }}</div>
						</div>
						<div v-if="summary.returnsCount > 0" class="rounded-lg border border-red-200 bg-red-50 p-3 text-start">
							<div class="text-xs font-medium text-red-700">{{ __("Returns") }}</div>
							<div class="text-base font-bold text-red-800 tabular-nums break-words">{{ money(-summary.returns) }}</div>
							<div class="text-xs text-red-700">{{ __("{0} returns", [summary.returnsCount]) }}</div>
						</div>
						<div v-if="summary.expensesCount > 0" class="rounded-lg border border-orange-200 bg-orange-50 p-3 text-start">
							<div class="text-xs font-medium text-orange-700">{{ __("Expenses") }}</div>
							<div class="text-base font-bold text-orange-800 tabular-nums break-words">{{ money(-summary.expenses) }}</div>
							<div class="text-xs text-orange-700">{{ __("{0} expenses", [summary.expensesCount]) }}</div>
						</div>
					</div>
					<div
						v-if="summary.cashInDrawer !== null"
						class="flex items-center justify-between rounded-lg border border-gray-200 bg-white p-3"
						data-testid="shift-summary-cash"
					>
						<span class="text-sm font-medium text-gray-700">{{ __("Cash in drawer now") }}</span>
						<span class="text-base font-bold text-gray-900 tabular-nums">{{ money(summary.cashInDrawer) }}</span>
					</div>
				</template>
			</div>
		</template>
		<template #actions>
			<div class="flex w-full gap-2">
				<Button
					variant="subtle"
					class="flex-1 min-h-[44px] sm:min-h-0"
					data-testid="shift-summary-back"
					@click="open = false"
				>
					{{ __("Back") }}
				</Button>
				<Button
					variant="solid"
					theme="red"
					class="flex-1 min-h-[44px] sm:min-h-0"
					data-testid="shift-summary-close-shift"
					@click="closeShift"
				>
					{{ __("Close Shift") }}
				</Button>
			</div>
		</template>
	</Dialog>
</template>

<script setup>
// «عرض الوردية»: what the open shift holds so far. It only reads; closing
// stays in the close screen, reached from the button here.
import { Button, Dialog } from "frappe-ui";
import { storeToRefs } from "pinia";
import { computed, ref, watch } from "vue";
import { useFormatters } from "../composables/useFormatters";
import { useLocale } from "../composables/useLocale";
import { useOfflineStatus } from "../composables/useOfflineStatus";
import { useShift } from "../composables/useShift";
import { usePOSSettingsStore } from "../stores/posSettings";
import { formatProfileLabel } from "../utils/profileLabel";
import { summarizeShift } from "../utils/shiftSummary";

const props = defineProps({
	modelValue: { type: Boolean, default: false },
	openingShift: { type: String, default: "" },
});
const emit = defineEmits(["update:modelValue", "close-shift"]);

const open = computed({
	get: () => props.modelValue,
	set: (value) => emit("update:modelValue", value),
});

const { getClosingShiftData } = useShift();
const { formatCurrency: formatAmount } = useFormatters();
const { locale: posLocale } = useLocale();
const { isOffline } = useOfflineStatus();
const settingsStore = usePOSSettingsStore();
const { hideExpectedAmount } = storeToRefs(settingsStore);

const data = ref(null);
const loading = ref(false);
const errorMessage = ref("");
let request = 0;

const summary = computed(() => summarizeShift(data.value, { hideExpectedAmount: hideExpectedAmount.value }));

// Arabic POS: Arabic month names with Western digits and no seconds, like the
// customer account screen; other languages use the device format.
function formatStart(value) {
	const date = new Date(String(value).replace(" ", "T"));
	if (Number.isNaN(date.getTime())) return "";
	const locale = posLocale.value?.startsWith("ar") ? "ar-EG-u-nu-latn" : undefined;
	return date.toLocaleString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

// The number never breaks in the middle; only the space before the currency can wrap.
function money(amount) {
	return `${formatAmount(amount).replace(/ /g, "\u00a0")} ${__("EGP")}`;
}

async function load() {
	if (!props.openingShift || isOffline.value) return;
	const mine = ++request;
	loading.value = true;
	errorMessage.value = "";
	try {
		// Same as the close screen: read the newest blind-count setting first.
		await settingsStore.reloadSettings?.();
		const result = await getClosingShiftData.submit({ opening_shift: props.openingShift });
		if (mine === request) data.value = result;
	} catch {
		if (mine === request) errorMessage.value = __("Could not load the shift. Try again.");
	} finally {
		if (mine === request) loading.value = false;
	}
}

function closeShift() {
	open.value = false;
	emit("close-shift");
}

// Load as soon as the connection comes back while the dialog is open.
watch(isOffline, (offline) => {
	if (!offline && open.value && !data.value && !loading.value) load();
});

watch(open, (isOpen) => {
	if (isOpen) {
		data.value = null;
		load();
	} else {
		request++;
		if (mine === request) loading.value = false;
	}
}, { immediate: true });
</script>
