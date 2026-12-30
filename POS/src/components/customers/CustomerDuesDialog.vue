<template>
	<div v-if="modelValue" class="fixed inset-0 z-[300] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" @click.self="close">
		<section class="w-full max-w-lg rounded-t-2xl bg-white p-4 shadow-xl dark:bg-gray-900 sm:rounded-2xl" role="dialog" aria-modal="true" :aria-label="__('Collect customer dues')">
			<header class="mb-4 flex items-center justify-between">
				<h2 class="text-lg font-semibold text-gray-900 dark:text-white">{{ __('Customer dues') }}</h2>
				<button class="min-h-11 min-w-11 rounded-lg text-gray-500" :aria-label="__('Close')" @click="close">×</button>
			</header>
			<div v-if="loading" class="py-8 text-center text-gray-500">{{ __('Loading balance…') }}</div>
			<template v-else-if="receipt">
				<p class="mb-2">{{ __('Payment received') }}: <bdi>{{ format(receipt.paid_amount) }}</bdi></p>
				<p>{{ __('Remaining balance') }}: <bdi>{{ format(receipt.remaining_balance) }}</bdi></p>
				<p class="mt-2 text-sm text-gray-500">{{ __('Receipt') }}: <bdi>{{ receipt.payment_entry }}</bdi></p>
				<ul class="mt-3 space-y-1 text-sm"><li v-for="row in receipt.allocated_invoices" :key="row.invoice"><bdi>{{ row.invoice }}</bdi> · <bdi>{{ format(row.amount) }}</bdi></li></ul>
			</template>
			<template v-else>
				<div v-if="error" class="mb-3 rounded-lg bg-red-50 p-3 text-red-700" role="alert">{{ error }}</div>
				<p class="mb-4 rounded-lg bg-blue-50 p-3 text-gray-800">{{ __('Outstanding balance') }}: <bdi class="font-semibold">{{ format(balance) }}</bdi></p>
				<label class="mb-3 block text-sm">{{ __('Payment method') }}
					<select v-model="method" class="mt-1 min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 dark:bg-gray-800">
						<option value="">{{ __('Select payment method') }}</option><option v-for="item in methods" :key="item" :value="item">{{ __(item) }}</option>
					</select>
				</label>
				<label class="block text-sm">{{ __('Amount') }}
					<input v-model="amount" type="number" min="0.01" step="0.01" inputmode="decimal" class="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 dark:bg-gray-800" />
				</label>
				<p v-if="validationError" class="mt-2 text-sm text-red-600" role="alert">{{ validationError }}</p>
			</template>
			<footer class="mt-5 flex gap-2">
				<button class="min-h-11 flex-1 rounded-lg border border-gray-300 px-4" @click="close">{{ __('Close') }}</button>
				<button v-if="!receipt" class="min-h-11 flex-1 rounded-lg bg-blue-600 px-4 font-medium text-white disabled:opacity-50" :disabled="loading || submitting || !valid" @click="submit">{{ submitting ? __('Processing…') : __('Collect payment') }}</button>
			</footer>
		</section>
	</div>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { createResource } from "frappe-ui";

const props = defineProps({ modelValue: Boolean, customer: [Object, String], posProfile: String, company: String, shift: String, currency: { type: String, default: "" } });
const emit = defineEmits(["update:modelValue"]);
const loading = ref(false), submitting = ref(false), error = ref(""), balance = ref(0), currency = ref(""), methods = ref([]), method = ref(""), amount = ref(""), receipt = ref(null), requestId = ref(""), requestPayload = ref("");
let generation = 0;
const customerName = computed(() => typeof props.customer === "object" ? props.customer?.name : props.customer);
const numericAmount = computed(() => Number(amount.value));
const validationError = computed(() => numericAmount.value > balance.value ? __("Amount cannot exceed the outstanding balance") : "");
const valid = computed(() => Number.isFinite(numericAmount.value) && numericAmount.value > 0 && numericAmount.value <= balance.value && !!method.value);
const format = (value) => `${Number(value || 0).toFixed(2)}${currency.value ? ` ${currency.value}` : ""}`;
function close() { emit("update:modelValue", false); }
async function load() {
	const token = ++generation;
	if (!props.modelValue || !customerName.value) return;
	loading.value = true; submitting.value = false; error.value = ""; receipt.value = null; balance.value = 0; currency.value = ""; amount.value = ""; method.value = ""; requestId.value = ""; requestPayload.value = "";
	try {
		const resource = createResource({ url: "pos_next.api.customer_dues.get_customer_due_summary", params: { customer: customerName.value, pos_profile: props.posProfile, company: props.company } });
		const result = await resource.fetch();
		if (token !== generation || !props.modelValue) return;
		balance.value = Number(result.total_outstanding || 0);
		currency.value = result.currency || "";
		methods.value = result.payment_methods || [];
		amount.value = balance.value ? balance.value.toFixed(2) : "";
	} catch (e) { if (token === generation) error.value = e?.messages?.[0] || e?.message || __("Could not load customer balance"); }
	finally { if (token === generation) loading.value = false; }
}
async function submit() {
	if (!valid.value || submitting.value) return;
	submitting.value = true; error.value = "";
	const token = generation, submittedCustomer = customerName.value;
	try {
		const payload = JSON.stringify([submittedCustomer, method.value, numericAmount.value, props.shift, props.posProfile]);
		if (!requestId.value || requestPayload.value !== payload) { requestId.value = crypto.randomUUID(); requestPayload.value = payload; }
		const resource = createResource({ url: "pos_next.api.customer_dues.pay_customer_due", params: { customer: customerName.value, pos_profile: props.posProfile, pos_opening_shift: props.shift, mode_of_payment: method.value, amount: numericAmount.value, request_id: requestId.value } });
		const result = await resource.submit();
		if (token === generation && submittedCustomer === customerName.value && props.modelValue) { receipt.value = result; currency.value = result.currency || currency.value; requestId.value = ""; requestPayload.value = ""; }
	} catch (e) { if (token === generation && submittedCustomer === customerName.value) error.value = e?.messages?.[0] || e?.message || __("Payment could not be completed"); }
	finally { if (token === generation) submitting.value = false; }
}
watch(() => [props.modelValue, customerName.value, props.posProfile, props.shift], load, { immediate: true });
watch(() => [amount.value, method.value, customerName.value, props.shift, props.posProfile], () => { requestId.value = ""; requestPayload.value = ""; });
</script>
