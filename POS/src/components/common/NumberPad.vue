<template>
	<div dir="ltr" data-testid="number-pad">
		<div class="mb-2 flex items-stretch gap-2">
			<output
				v-if="showValue && !collapsed"
				class="flex min-h-12 min-w-0 flex-1 items-center justify-center rounded bg-gray-50 px-3 py-2 text-center text-xl font-bold leading-7 text-gray-900"
				data-testid="number-pad-value"
			>{{ text }}</output>
			<button
				v-if="showKeyboard"
				type="button"
				data-testid="number-pad-keyboard"
				:class="[
					'flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-gray-100 text-sm font-semibold text-gray-700 active:bg-gray-300 touch-manipulation select-none',
					showValue && !collapsed ? 'w-11 shrink-0' : 'w-full',
				]"
				:aria-label="collapsed ? __('Close keyboard') : __('Open keyboard')"
				@pointerdown="holdFocus"
				@mousedown="holdFocus"
				@click="$emit('keyboard')"
			>
				<svg class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true">
					<rect x="2.5" y="5.5" width="19" height="13" rx="2.5" />
					<path stroke-linecap="round" d="M6 9.5h.01M9.5 9.5h.01M13 9.5h.01M16.5 9.5h.01M6 12.5h.01M9.5 12.5h.01M13 12.5h.01M16.5 12.5h.01M7.5 15.5h9" />
				</svg>
			</button>
		</div>
		<div v-if="showFractions && !collapsed" class="mb-2 grid grid-cols-3 gap-2" data-testid="number-pad-fractions">
			<button
				v-for="choice in fractions"
				:key="choice.value"
				type="button"
				:data-fraction="choice.value"
				class="min-h-[44px] rounded-lg bg-blue-50 text-sm font-bold text-blue-800 active:bg-blue-200 touch-manipulation select-none"
				@click="chooseFraction(choice.value)"
			>{{ __(choice.label) }}</button>
		</div>
		<div v-if="!collapsed" class="grid grid-cols-3 gap-2">
			<button v-for="key in digits" :key="key" type="button" :data-key="key" class="min-h-[48px] rounded-lg bg-gray-100 active:bg-gray-300 text-xl font-semibold text-gray-800 touch-manipulation select-none" @click="press(key)">{{ key }}</button>
			<button v-if="showDecimal" type="button" data-key="." class="min-h-[48px] rounded-lg bg-gray-100 active:bg-gray-300 text-xl font-semibold text-gray-800 touch-manipulation select-none" @click="press('.')">.</button>
			<button type="button" data-key="0" class="min-h-[48px] rounded-lg bg-gray-100 active:bg-gray-300 text-xl font-semibold text-gray-800 touch-manipulation select-none" @click="press('0')">0</button>
			<button type="button" data-key="backspace" class="min-h-[48px] rounded-lg bg-gray-100 active:bg-gray-300 text-xl font-semibold text-gray-800 touch-manipulation select-none" @click="backspace">⌫</button>
		</div>
		<button v-if="showDone" type="button" data-key="done" class="sticky bottom-0 z-10 mt-2 w-full min-h-[48px] rounded-lg bg-blue-600 active:bg-blue-700 text-lg font-bold text-white touch-manipulation select-none" @pointerdown="holdFocus" @mousedown="holdFocus" @click="confirm">تم</button>
	</div>
</template>

<script setup>
import { ref, watch } from "vue";
import { getPrecision } from "../../utils/currency";
import { applyFraction, limitQuantityText, normaliseQuantityText, parseQuantity } from "../../utils/quantity";

const props = defineProps({
	modelValue: { type: [Number, String], default: 1 },
	showDecimal: { type: Boolean, default: true },
	showValue: { type: Boolean, default: true },
	showDone: { type: Boolean, default: true },
	showFractions: { type: Boolean, default: false },
	showKeyboard: { type: Boolean, default: false },
	collapsed: { type: Boolean, default: false },
	// Increment for an external choice even when its numeric value is unchanged.
	selection: { type: Number, default: 0 },
	// Changes whenever the pad starts for a new item or a new dialog open.
	session: { type: [String, Number], default: "" },
});
const emit = defineEmits(["update:modelValue", "done", "keyboard"]);
const digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
const fractions = [
	{ label: "Quarter", value: 0.25 },
	{ label: "Half", value: 0.5 },
	{ label: "Three quarters", value: 0.75 },
];
const text = ref(normaliseQuantityText(props.modelValue ?? ""));
// fresh: the next digit replaces the shown number. untouched: nobody has
// chosen a quantity in this pad session, so a fraction stands alone.
let fresh = true;
let untouched = true;
let lastEmittedValue;
let lastSession = props.session;
let lastSelection = props.selection;
let lastCollapsed = props.collapsed;

// One watcher for both, so a dialog that resets the quantity and starts a new
// session in the same tick ends up fresh and untouched.
watch(
	() => [props.modelValue, props.session, props.selection, props.collapsed],
	([value, session, selection, collapsed]) => {
		const externalChoice = selection !== lastSelection || collapsed !== lastCollapsed;
		lastSelection = selection;
		lastCollapsed = collapsed;
		if (session !== lastSession) {
			lastSession = session;
			text.value = normaliseQuantityText(value ?? "");
			fresh = true;
			untouched = true;
			lastEmittedValue = undefined;
			return;
		}
		const numeric = parseQuantity(value, getPrecision().float);
		if (!externalChoice && lastEmittedValue !== undefined && numeric === lastEmittedValue) {
			lastEmittedValue = undefined;
			return;
		}
		lastEmittedValue = undefined;
		// A value chosen outside the keys (phone keyboard, quick amount, plus,
		// minus) is the seller's own choice: a fraction keeps its whole part.
		text.value = normaliseQuantityText(value ?? "");
		fresh = true;
		untouched = false;
	},
);

function publish() {
	const value = parseQuantity(text.value, getPrecision().float);
	lastEmittedValue = Number.isFinite(value) ? value : 0;
	emit("update:modelValue", lastEmittedValue);
}

/**
 * Keep the seller's own keyboard open while the press lands: the browser
 * would blur the input on mousedown, which closes keyboard mode in the
 * parent and moves the button out from under the finger. Only keyboard mode
 * needs the guard; with the pad showing nothing is focused.
 */
function holdFocus(event) {
	if (props.collapsed) event.preventDefault();
}

function confirm() {
	// Always hand the press to the parent: it validates the number and shows
	// its own warning. Swallowing "0." here made the button feel dead.
	emit("done");
}

function press(rawKey) {
	untouched = false;
	const key = normaliseQuantityText(rawKey);
	const precision = getPrecision().float;
	if (fresh) {
		text.value = "";
		fresh = false;
	}
	if (key === ".") {
		if (!props.showDecimal || text.value.includes(".")) return;
		text.value = text.value ? `${text.value}.` : "0.";
	} else if (text.value.length < 10) {
		const candidate = text.value === "0" ? key : `${text.value}${key}`;
		// A digit past the allowed decimal places is ignored, never rounded:
		// the shown value must be the value that is sold.
		if (limitQuantityText(candidate, precision) !== candidate) return;
		text.value = candidate;
	}
	publish();
}

function chooseFraction(fraction) {
	const value = applyFraction(text.value, fraction, getPrecision().float, untouched);
	text.value = String(value);
	fresh = false;
	untouched = false;
	lastEmittedValue = value;
	emit("update:modelValue", value);
}

function backspace() {
	untouched = false;
	if (fresh) {
		text.value = "";
		fresh = false;
	} else {
		text.value = text.value.slice(0, -1);
	}
	publish();
}
</script>

<style scoped>
button[data-key] {
	min-height: 48px !important;
}
</style>
