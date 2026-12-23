<template>
	<!-- dir="ltr": digits keep phone-dial order (1 2 3 on top) even in RTL pages -->
	<div dir="ltr" class="grid grid-cols-3 gap-2" data-testid="number-pad">
		<button
			v-for="k in digits"
			:key="k"
			type="button"
			:data-key="k"
			class="min-h-[56px] rounded-lg bg-gray-100 active:bg-gray-300 text-xl font-semibold text-gray-800 touch-manipulation select-none"
			@click="press(k)"
		>
			{{ k }}
		</button>
		<button
			type="button"
			data-key="."
			class="min-h-[56px] rounded-lg bg-gray-100 active:bg-gray-300 text-xl font-semibold text-gray-800 touch-manipulation select-none"
			@click="press('.')"
		>
			.
		</button>
		<button
			type="button"
			data-key="0"
			class="min-h-[56px] rounded-lg bg-gray-100 active:bg-gray-300 text-xl font-semibold text-gray-800 touch-manipulation select-none"
			@click="press('0')"
		>
			0
		</button>
		<button
			type="button"
			data-key="backspace"
			class="min-h-[56px] rounded-lg bg-gray-100 active:bg-gray-300 text-xl font-semibold text-gray-800 touch-manipulation select-none"
			@click="backspace"
		>
			⌫
		</button>
		<button
			type="button"
			data-key="done"
			class="col-span-3 min-h-[56px] rounded-lg bg-blue-600 active:bg-blue-700 text-lg font-bold text-white touch-manipulation select-none"
			@click="$emit('done')"
		>
			تم
		</button>
	</div>
</template>

<script setup>
import { ref } from "vue";

/**
 * Reusable on-screen number keypad. Emits update:modelValue (Number) as the
 * user types; the first key press starts a fresh number. No sound/haptics.
 */
defineProps({ modelValue: { type: [Number, String], default: 0 } });
const emit = defineEmits(["update:modelValue", "done"]);

const digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
const text = ref("");

function publish() {
	const n = Number.parseFloat(text.value);
	emit("update:modelValue", Number.isNaN(n) ? 0 : n);
}

function press(ch) {
	if (ch === "." && text.value.includes(".")) return;
	if (text.value.length >= 10) return;
	if (ch === "." && text.value === "") text.value = "0";
	text.value += ch;
	publish();
}

function backspace() {
	text.value = text.value.slice(0, -1);
	publish();
}
</script>
