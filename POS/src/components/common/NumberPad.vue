<template>
	<div dir="ltr" data-testid="number-pad">
		<output v-if="showValue" class="mb-2 flex min-h-12 items-center justify-center rounded bg-gray-50 px-3 py-2 text-center text-xl font-bold leading-7 text-gray-900" data-testid="number-pad-value">{{ text }}</output>
		<div class="grid grid-cols-3 gap-2">
			<button v-for="key in digits" :key="key" type="button" :data-key="key" class="min-h-[48px] rounded-lg bg-gray-100 active:bg-gray-300 text-xl font-semibold text-gray-800 touch-manipulation select-none" @click="press(key)">{{ key }}</button>
			<button v-if="showDecimal" type="button" data-key="." class="min-h-[48px] rounded-lg bg-gray-100 active:bg-gray-300 text-xl font-semibold text-gray-800 touch-manipulation select-none" @click="press('.')">.</button>
			<button type="button" data-key="0" class="min-h-[48px] rounded-lg bg-gray-100 active:bg-gray-300 text-xl font-semibold text-gray-800 touch-manipulation select-none" @click="press('0')">0</button>
			<button type="button" data-key="backspace" class="min-h-[48px] rounded-lg bg-gray-100 active:bg-gray-300 text-xl font-semibold text-gray-800 touch-manipulation select-none" @click="backspace">⌫</button>
			<button v-if="showDone" type="button" data-key="done" class="col-span-3 min-h-[48px] rounded-lg bg-blue-600 active:bg-blue-700 text-lg font-bold text-white touch-manipulation select-none" @click="$emit('done')">تم</button>
		</div>
	</div>
</template>

<script setup>
import { ref, watch } from "vue";

const props = defineProps({
	modelValue: { type: [Number, String], default: 1 },
	showDecimal: { type: Boolean, default: true },
	showValue: { type: Boolean, default: true },
	showDone: { type: Boolean, default: true },
});
const emit = defineEmits(["update:modelValue", "done"]);
const digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
const text = ref(String(props.modelValue ?? ""));
let fresh = true;
let lastEmittedValue;

watch(() => props.modelValue, (value) => {
	const numeric = Number(value);
	if (lastEmittedValue !== undefined && numeric === lastEmittedValue) {
		lastEmittedValue = undefined;
		return;
	}
	text.value = String(value ?? "");
	fresh = true;
});

function publish() {
	const value = Number(text.value);
	lastEmittedValue = Number.isFinite(value) ? value : 0;
	emit("update:modelValue", lastEmittedValue);
}

function press(key) {
	key = String(key).replace(/[٠-٩۰-۹]/g, (digit) => {
		const code = digit.charCodeAt(0);
		return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
	});
	if (fresh) {
		text.value = "";
		fresh = false;
	}
	if (key === ".") {
		if (text.value.includes(".")) return;
		text.value = text.value ? `${text.value}.` : "0.";
	} else if (text.value.length < 10) {
		text.value = text.value === "0" ? key : `${text.value}${key}`;
	}
	publish();
}

function backspace() {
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
