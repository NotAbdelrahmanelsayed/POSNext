<template>
	<Dialog v-model="isOpen" :options="{ title: dialogTitle, size: 'md' }">
		<template #body-content>
			<div
				class="pos-item-selection-dialog"
				:class="keypadOn || bodyScrolls ? 'flex min-h-0 flex-1 flex-col py-1' : 'py-4'"
			>
				<div v-if="item" :class="keypadOn ? 'mb-2' : 'mb-4'">
					<div class="flex items-center gap-3" :class="keypadOn ? 'mb-2' : 'mb-3'">
						<div
							class="w-12 h-12 bg-gray-100 rounded flex items-center justify-center overflow-hidden flex-shrink-0"
						>
							<img
								v-if="item.image"
								:src="item.image"
								loading="lazy"
								:alt="item.item_name"
								class="w-full h-full object-cover"
							/>
							<svg
								v-else
								class="h-6 w-6 text-gray-400"
								fill="none"
								stroke="currentColor"
								viewBox="0 0 24 24"
							>
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									stroke-width="2"
									d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
								/>
							</svg>
						</div>
						<div class="flex-1">
							<h3 class="text-sm font-semibold text-gray-900">
								{{ item.item_name }}
							</h3>
							<p class="text-xs text-gray-500">{{ item.item_code }}</p>
						</div>
					</div>
					<p class="text-xs text-gray-600 text-start" :class="keypadOn && mode !== 'variant' ? 'hidden' : 'mb-3'">{{ dialogDescription }}</p>
				</div>

				<!-- Loading State -->
				<div v-if="loading" class="flex items-center justify-center py-8" :class="bodyScrollClasses">
					<div
						class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"
					></div>
					<p class="ms-3 text-sm text-gray-500">{{ __("Loading options...") }}</p>
				</div>

				<!-- Variant Options with Attribute Selection -->
				<div
					v-else-if="mode === 'variant' && options.length > 0"
					class="flex flex-col gap-4"
					:class="bodyScrollClasses"
				>
					<!-- Display item image and info - show variant image when selected, otherwise template image -->
					<div class="flex items-center justify-center mb-4">
						<img
							v-if="matchedVariant?.data?.image || item?.image"
							:src="matchedVariant?.data?.image || item.image"
							loading="lazy"
							:alt="matchedVariant?.label || item.item_name"
							class="w-32 h-32 object-contain rounded-lg transition-opacity duration-300"
						/>
					</div>

					<!-- Group variants by attributes -->
					<div
						v-for="(values, attrName) in variantAttributesMap"
						:key="attrName"
						class="flex flex-col gap-2"
					>
						<label class="text-sm font-semibold text-gray-900 text-start block">{{
							attrName
						}}</label>
						<div class="flex flex-wrap gap-2">
							<button
								v-for="value in values"
								:key="value"
								@click="selectAttribute(attrName, value)"
								:class="[
									'px-4 py-2 rounded-lg border-2 text-sm font-medium transition-all',
									selectedAttributes[attrName] === value
										? 'border-blue-500 bg-blue-500 text-white'
										: 'border-gray-300 bg-white text-gray-700 hover:border-blue-300',
								]"
							>
								{{ value }}
							</button>
						</div>
					</div>

					<!-- Show selected variant info -->
					<div
						v-if="matchedVariant"
						class="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg"
					>
						<div class="flex items-center justify-between">
							<div>
								<p class="text-sm font-semibold text-gray-900">
									{{ matchedVariant.label }}
								</p>
								<p class="text-xs text-gray-500">
									{{ matchedVariant.description }}
								</p>
							</div>
							<div class="text-end">
								<p class="text-sm font-bold text-blue-600">
									{{ formatCurrency(matchedVariant.rate || 0) }}
								</p>
								<p
									class="text-xs"
									:class="
										(matchedVariant.stock ??
											matchedVariant.data?.actual_qty ??
											0) > 0
											? 'text-green-600'
											: 'text-red-600'
									"
								>
									{{
										__("Stock: {0}", [
											matchedVariant.stock ??
												matchedVariant.data?.actual_qty ??
												0,
										])
									}}
								</p>
							</div>
						</div>
					</div>

					<!-- Warning if combination not found -->
					<div
						v-else-if="allAttributesSelected"
						class="mt-4 p-3 bg-orange-50 border border-orange-200 rounded-lg"
					>
						<p class="text-xs text-orange-700">
							{{ __("This combination is not available") }}
						</p>
					</div>
				</div>

				<!-- UOM Options (Fast Cashier UI) -->
				<div v-else-if="mode === 'uom' && options.length > 0" class="flex flex-col" :class="keypadOn || bodyScrolls ? 'min-h-0 flex-1 gap-2' : 'gap-4'">
					<!-- UOM Selection Buttons: on a phone the units scroll even when the pad is off -->
					<div :class="keypadOn || bodyScrolls ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain' : ''">
						<label class="block text-sm font-medium text-gray-700 text-start" :class="keypadOn ? 'mb-1' : 'mb-2'">{{
							__("Unit of Measure")
						}}</label>
						<div
							class="grid gap-2"
							:class="options.length <= 2 ? 'grid-cols-2' : 'grid-cols-3'"
						>
							<button
								v-for="(option, index) in options"
								:key="index"
								@click="selectOption(option)"
								:class="[
									'px-4 py-3 rounded-xl font-bold text-base transition-all touch-manipulation flex flex-col items-center justify-center min-h-[60px]',
									selectedOption === option
										? 'bg-blue-600 text-white shadow-lg ring-2 ring-blue-300'
										: 'bg-gray-100 text-gray-700 hover:bg-gray-200 active:bg-gray-300',
								]"
							>
								<span>{{ option.label }}</span>
								<span
									:class="[
										'text-xs mt-0.5',
										selectedOption === option
											? 'text-blue-100'
											: 'text-gray-500',
									]"
								>
									{{ formatCurrency(option.rate || 0) }}
								</span>
							</button>
						</div>
					</div>

					<!-- Quantity Control -->
					<div>
						<label class="block text-sm font-medium text-gray-700 text-start" :class="keypadOn ? 'mb-1' : 'mb-2'">{{
							__("Quantity")
						}}</label>
						<div
							class="w-full h-11 border border-gray-300 rounded-lg bg-white flex items-center overflow-hidden"
						>
							<button
								type="button"
								@pointerdown="holdFocus" @mousedown="holdFocus" @click="decrementQuantity"
								class="w-11 h-11 min-w-11 bg-gray-100 hover:bg-gray-200 active:bg-gray-300 text-gray-700 font-bold text-lg transition-colors flex items-center justify-center border-e border-gray-300 touch-manipulation"
								style="flex: 0 0 44px"
							>
								−
							</button>
							<div class="flex-1 h-full flex items-center justify-center px-3">
								<input
									ref="quantityInput"
									data-testid="quantity-input"
									:value="quantity"
									type="text"
									:inputmode="keypadOn && !nativeKeyboard ? 'none' : (allowsFraction ? 'decimal' : 'numeric')"
									:readonly="keypadOn && !nativeKeyboard"
									class="w-full text-center border-0 text-sm font-semibold focus:outline-none focus:ring-0 bg-transparent"
									@input="onQuantityInput"
									@keydown="onQuantityKeydown"
									@blur="onQuantityBlur"
								/>
							</div>
							<button
								type="button"
								@pointerdown="holdFocus" @mousedown="holdFocus" @click="incrementQuantity"
								class="w-11 h-11 min-w-11 bg-gray-100 hover:bg-gray-200 active:bg-gray-300 text-gray-700 font-bold text-lg transition-colors flex items-center justify-center border-s border-gray-300 touch-manipulation"
								style="flex: 0 0 44px"
							>
								+
							</button>
						</div>

						<!-- Quick Quantity Buttons -->
						<p
							v-if="wholeNumberWarning"
							data-testid="whole-number-warning"
							class="mt-2 rounded-lg bg-orange-50 p-2 text-xs font-medium text-orange-700"
						>
							{{ wholeNumberWarning }}
						</p>
						<NumberPad v-if="keypadOn" v-model="quantity" :session="padSession" :selection="padSelection" :show-decimal="allowsFraction" :show-fractions="allowsFraction" :show-value="false" :show-done="false" show-keyboard :collapsed="nativeKeyboard" :class="keypadOn ? 'mt-2' : 'mt-3'" @keyboard="toggleNativeKeyboard" @done="onKeypadDone" />
						<div class="flex" :class="keypadOn ? 'mt-2 gap-1' : 'mt-3 gap-2'">
							<button
								v-for="qty in [1, 5, 10, 20]"
								:key="qty"
								@pointerdown="holdFocus" @mousedown="holdFocus" @click="selectQuickQuantity(qty)"
								:class="[
									'flex-1 min-h-[44px] rounded-xl text-sm font-bold transition-all touch-manipulation',
									quantity === qty
										? 'bg-blue-600 text-white shadow-md'
										: 'bg-gray-100 text-gray-600 hover:bg-gray-200 active:bg-gray-300',
								]"
							>
								{{ qty }}
							</button>
						</div>
					</div>

					<!-- Price Summary -->
					<div class="bg-blue-50 rounded-xl items-center justify-between" :class="keypadOn ? 'hidden sm:flex sm:p-4' : 'flex p-4'">
						<div>
							<p class="text-sm text-gray-600">{{ __("Total") }}</p>
							<p class="text-xs text-gray-500">
								{{ quantity }} ×
								{{ formatCurrency(selectedOption?.rate || options[0]?.rate || 0) }}
							</p>
						</div>
						<p class="text-2xl font-bold text-blue-600">
							{{
								formatCurrency(
									(selectedOption?.rate || options[0]?.rate || 0) * quantity
								)
							}}
						</p>
					</div>

					<!-- Stock Warning -->
					<p
						v-if="stockWarning"
						class="text-xs text-orange-600 flex items-center justify-center gap-1 bg-orange-50 rounded-lg p-2"
					>
						<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
							/>
						</svg>
						{{ stockWarning }}
					</p>
				</div>

				<!-- Simple Mode: quantity-only (scanner mode, no variants/UOM) -->
				<div v-else-if="mode === 'simple'" class="flex flex-col" :class="keypadOn ? 'min-h-0 flex-1 gap-2' : 'gap-4'">
					<!-- Quantity Control -->
					<div>
						<label class="block text-sm font-medium text-gray-700 text-start" :class="keypadOn ? 'mb-1' : 'mb-2'">{{ __('Quantity') }}</label>
						<div class="w-full h-11 border border-gray-300 rounded-lg bg-white flex items-center overflow-hidden">
							<button
								type="button"
								@pointerdown="holdFocus" @mousedown="holdFocus" @click="decrementQuantity"
								class="w-11 h-11 min-w-11 bg-gray-100 hover:bg-gray-200 active:bg-gray-300 text-gray-700 font-bold text-lg transition-colors flex items-center justify-center border-e border-gray-300 touch-manipulation"
								style="flex: 0 0 44px;"
							>−</button>
							<div class="flex-1 h-full flex items-center justify-center px-3">
								<input
									ref="quantityInput"
									data-testid="quantity-input"
									:value="quantity"
									type="text"
									:inputmode="keypadOn && !nativeKeyboard ? 'none' : (allowsFraction ? 'decimal' : 'numeric')"
									:readonly="keypadOn && !nativeKeyboard"
									class="w-full text-center border-0 text-sm font-semibold focus:outline-none focus:ring-0 bg-transparent"
									@input="onQuantityInput"
									@keydown="onQuantityKeydown"
									@blur="onQuantityBlur"
								/>
							</div>
							<button
								type="button"
								@pointerdown="holdFocus" @mousedown="holdFocus" @click="incrementQuantity"
								class="w-11 h-11 min-w-11 bg-gray-100 hover:bg-gray-200 active:bg-gray-300 text-gray-700 font-bold text-lg transition-colors flex items-center justify-center border-s border-gray-300 touch-manipulation"
								style="flex: 0 0 44px;"
							>+</button>
						</div>
						<p
							v-if="wholeNumberWarning"
							data-testid="whole-number-warning"
							class="mt-2 rounded-lg bg-orange-50 p-2 text-xs font-medium text-orange-700"
						>
							{{ wholeNumberWarning }}
						</p>
						<NumberPad v-if="keypadOn" v-model="quantity" :session="padSession" :selection="padSelection" :show-decimal="allowsFraction" :show-fractions="allowsFraction" :show-value="false" :show-done="false" show-keyboard :collapsed="nativeKeyboard" :class="keypadOn ? 'mt-2' : 'mt-3'" @keyboard="toggleNativeKeyboard" @done="onKeypadDone" />
						<div class="flex" :class="keypadOn ? 'mt-2 gap-1' : 'mt-3 gap-2'">
							<button
								v-for="qty in [1, 5, 10, 20]"
								:key="qty"
								@pointerdown="holdFocus" @mousedown="holdFocus" @click="selectQuickQuantity(qty)"
								:class="[
									'flex-1 min-h-[44px] rounded-xl text-sm font-bold transition-all touch-manipulation',
									quantity === qty ? 'bg-blue-600 text-white shadow-md' : 'bg-gray-100 text-gray-600 hover:bg-gray-200 active:bg-gray-300'
								]"
							>{{ qty }}</button>
						</div>
					</div>
					<div class="bg-blue-50 rounded-xl items-center justify-between" :class="keypadOn ? 'hidden sm:flex sm:p-4' : 'flex p-4'">
						<div>
							<p class="text-sm text-gray-600">{{ __('Total') }}</p>
							<p class="text-xs text-gray-500">{{ quantity }} × {{ formatCurrency(item?.rate || item?.price_list_rate || 0) }}</p>
						</div>
						<p class="text-2xl font-bold text-blue-600">{{ formatCurrency((item?.rate || item?.price_list_rate || 0) * quantity) }}</p>
					</div>
					<p v-if="stockWarning" class="text-xs text-orange-600 flex items-center justify-center gap-1 bg-orange-50 rounded-lg p-2">
						<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
						{{ stockWarning }}
					</p>
				</div>

				<!-- Cart-Edit Mode: quantity-only for existing cart items -->
				<div v-else-if="mode === 'cart-edit'" class="flex flex-col" :class="keypadOn ? 'min-h-0 flex-1 gap-2' : 'gap-4'">
					<!-- Quantity Control -->
					<div>
						<label class="block text-sm font-medium text-gray-700 text-start" :class="keypadOn ? 'mb-1' : 'mb-2'">{{ __('Quantity') }}</label>
						<div class="w-full h-11 border border-gray-300 rounded-lg bg-white flex items-center overflow-hidden">
							<button
								type="button"
								@pointerdown="holdFocus" @mousedown="holdFocus" @click="decrementQuantity"
								class="w-11 h-11 min-w-11 bg-gray-100 hover:bg-gray-200 active:bg-gray-300 text-gray-700 font-bold text-lg transition-colors flex items-center justify-center border-e border-gray-300 touch-manipulation"
								style="flex: 0 0 44px;"
							>−</button>
							<div class="flex-1 h-full flex items-center justify-center px-3">
								<input
									ref="quantityInput"
									data-testid="quantity-input"
									:value="quantity"
									type="text"
									:inputmode="keypadOn && !nativeKeyboard ? 'none' : (allowsFraction ? 'decimal' : 'numeric')"
									:readonly="keypadOn && !nativeKeyboard"
									class="w-full text-center border-0 text-sm font-semibold focus:outline-none focus:ring-0 bg-transparent"
									@input="onQuantityInput"
									@keydown="onQuantityKeydown"
									@blur="onQuantityBlur"
								/>
							</div>
							<button
								type="button"
								@pointerdown="holdFocus" @mousedown="holdFocus" @click="incrementQuantity"
								class="w-11 h-11 min-w-11 bg-gray-100 hover:bg-gray-200 active:bg-gray-300 text-gray-700 font-bold text-lg transition-colors flex items-center justify-center border-s border-gray-300 touch-manipulation"
								style="flex: 0 0 44px;"
							>+</button>
						</div>
						<p
							v-if="wholeNumberWarning"
							data-testid="whole-number-warning"
							class="mt-2 rounded-lg bg-orange-50 p-2 text-xs font-medium text-orange-700"
						>
							{{ wholeNumberWarning }}
						</p>
						<NumberPad v-if="keypadOn" v-model="quantity" :session="padSession" :selection="padSelection" :show-decimal="allowsFraction" :show-fractions="allowsFraction" :show-value="false" :show-done="false" show-keyboard :collapsed="nativeKeyboard" :class="keypadOn ? 'mt-2' : 'mt-3'" @keyboard="toggleNativeKeyboard" @done="onKeypadDone" />
						<div class="flex" :class="keypadOn ? 'mt-2 gap-1' : 'mt-3 gap-2'">
							<button
								v-for="qty in [1, 5, 10, 20]"
								:key="qty"
								@pointerdown="holdFocus" @mousedown="holdFocus" @click="selectQuickQuantity(qty)"
								:class="[
									'flex-1 min-h-[44px] rounded-xl text-sm font-bold transition-all touch-manipulation',
									quantity === qty ? 'bg-blue-600 text-white shadow-md' : 'bg-gray-100 text-gray-600 hover:bg-gray-200 active:bg-gray-300'
								]"
							>{{ qty }}</button>
						</div>
					</div>
					<div class="bg-blue-50 rounded-xl items-center justify-between" :class="keypadOn ? 'hidden sm:flex sm:p-4' : 'flex p-4'">
						<div>
							<p class="text-sm text-gray-600">{{ __('Total') }}</p>
							<p class="text-xs text-gray-500">{{ quantity }} × {{ formatCurrency(item?.rate || item?.price_list_rate || 0) }}</p>
						</div>
						<p class="text-2xl font-bold text-blue-600">{{ formatCurrency((item?.rate || item?.price_list_rate || 0) * quantity) }}</p>
					</div>
					<p v-if="stockWarning" class="text-xs text-orange-600 flex items-center justify-center gap-1 bg-orange-50 rounded-lg p-2">
						<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
						{{ stockWarning }}
					</p>
				</div>

				<!-- No Options -->
				<div v-else class="text-center py-8" :class="bodyScrollClasses">
					<div
						class="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-orange-100 mb-3"
					>
						<svg
							class="h-6 w-6 text-orange-600"
							fill="none"
							stroke="currentColor"
							viewBox="0 0 24 24"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
							/>
						</svg>
					</div>
					<p class="text-sm font-medium text-gray-900">
						{{
							mode === "variant"
								? __("No Variants Available")
								: __("No Options Available")
						}}
					</p>
					<p v-if="mode === 'variant'" class="text-xs text-gray-500 mt-2">
						<TranslatedHTML
							:inner="
								__(
									'This item template &lt;strong&gt;{0}&lt;strong&gt; has no variants created yet.',
									[item?.item_name]
								)
							"
						/>
					</p>
					<p v-else class="text-xs text-gray-500 mt-2">
						{{ __("No additional units of measurement configured for this item.") }}
					</p>
					<div v-if="mode === 'variant'" class="mt-4">
						<p class="text-xs text-gray-600 mb-2">{{ __("To create variants:") }}</p>
						<ol
							class="text-xs text-gray-600 text-start max-w-xs mx-auto flex flex-col gap-1"
						>
							<TranslatedHTML
								:tag="'li'"
								:inner="
									__(
										'1. Go to &lt;strong&gt;Item Master&lt;strong&gt; → &lt;strong&gt;{0}&lt;strong&gt;',
										[item?.item_code]
									)
								"
							/>
							<TranslatedHTML
								:tag="'li'"
								:inner="
									__(
										'2. Click &lt;strong&gt;&quot;Make Variants&quot;&lt;strong&gt; button'
									)
								"
							/>
							<li>{{ __("3. Select attribute combinations") }}</li>
							<TranslatedHTML
								:tag="'li'"
								:inner="
									__('4. Click &lt;strong&gt;&quot;Create&quot;&lt;strong&gt;')
								"
							/>
						</ol>
					</div>
				</div>
			</div>
		</template>

		<template #actions>
			<div class="flex gap-2 w-full">
				<Button class="flex-1 min-h-[44px]" :class="keypadOn ? 'hidden sm:flex' : ''" variant="subtle" @click="cancel">
					{{ __("Cancel") }}
				</Button>
				<Button
					class="flex-1 min-h-[44px]"
					variant="solid"
					theme="blue"
					@pointerdown="holdFocus" @mousedown="holdFocus" @click="confirmFromFooter"
					:disabled="!selectedOption"
				>
					{{ confirmButtonText }}<span v-if="keypadOn" class="ms-1 font-normal" data-testid="footer-total">· {{ formatCurrency(totalAmount) }}</span>
				</Button>
			</div>
		</template>
	</Dialog>
</template>

<script setup>
import { DEFAULT_CURRENCY, formatCurrency as formatCurrencyUtil } from "@/utils/currency";
import { Button, Dialog } from "frappe-ui";
import { canAutoFocus } from "@/utils/phoneLayout";
import { createResource } from "frappe-ui";
import { computed, nextTick, ref, watch } from "vue";
import TranslatedHTML from "../common/TranslatedHTML.vue";
import NumberPad from "../common/NumberPad.vue";
import { offlineState } from "@/utils/offline/offlineState";
import { getCachedVariants, cacheItems } from "@/utils/offline/items";
import { useDialogSubmit } from "@/composables/useDialogSubmit";
import { limitQuantityText, parseQuantity, rememberUomRules, uomMustBeWhole } from "@/utils/quantity";
import { useKeyboardInset } from "@/utils/keyboardInset";
import { getPrecision } from "@/utils/currency";

const props = defineProps({
	modelValue: Boolean,
	item: Object,
	mode: {
		type: String, // 'uom' or 'variant'
		default: "uom",
	},
	posProfile: String,
	currency: {
		type: String,
		default: DEFAULT_CURRENCY,
	},
});

const emit = defineEmits(["update:modelValue", "option-selected"]);

const isOpen = computed({
	get: () => props.modelValue,
	set: (value) => emit("update:modelValue", value),
});

const loading = ref(false);
const options = ref([]);
const selectedOption = ref(null);
// The chosen unit decides whether the pad may offer fractions.
const currentUom = computed(
	() => selectedOption.value?.uom || props.item?.uom || props.item?.stock_uom,
);
const allowsFraction = computed(
	() => !uomMustBeWhole({ ...(props.item || {}), uom: currentUom.value }),
);
const quantity = ref(1);
const padSelection = ref(0);

function selectQuickQuantity(value) {
	quantity.value = value;
	padSelection.value += 1;
}
// Bumped on every open and every item change: a new pad session starts
// untouched, so a fraction there stands alone.
const padSession = ref(0);
const selectedAttributes = ref({}); // For variant attribute selection
const quantityInput = ref(null);

// The pad layout belongs to the current mode, not to the moment the dialog
// opened: a cashier can enter unit mode by picking a variant and the screen has
// to match a direct open in unit mode.
const keypadOn = computed(() => {
	if (!props.modelValue) return false;
	const usesPad =
		props.mode === "uom" || props.mode === "simple" || props.mode === "cart-edit";
	return usesPad && !canAutoFocus();
});

// Phone sheet detection kept apart from the pad so the unit list also scrolls
// when the pad is off: a coarse pointer or a narrow viewport is a phone even if
// the soft keyboard is allowed.
const phoneSheet = computed(() => {
	if (!canAutoFocus()) return true;
	if (typeof window === "undefined") return false;
	try {
		if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) return true;
	} catch {
		// matchMedia can be missing in tests or old webviews.
	}
	return Boolean(window.innerWidth) && window.innerWidth < 1024;
});

// Phone sheet: the dialog already fills the viewport (100dvh), so every body
// that is not the pad-driven quantity body has to scroll between the title and
// the footer. Otherwise a short phone clips the lower choices.
const bodyScrolls = computed(() => !keypadOn.value && phoneSheet.value);
const bodyScrollClasses = computed(() =>
	bodyScrolls.value ? "min-h-0 flex-1 overflow-y-auto overscroll-contain" : ""
);

function onKeypadDone() {
	submitQuantity();
}

function confirmFromFooter() {
	submitQuantity();
}

// Every confirm path (footer, pad «تم», Enter) stops on an invalid quantity.
function submitQuantity() {
	if (!validateQuantity()) {
		// An empty or zero field is a slip, not a silent no-op: say why.
		const value = parseQuantity(quantity.value, getPrecision().float);
		if (!Number.isFinite(value) || value <= 0) {
			wholeNumberWarning.value = __("Enter a quantity greater than zero");
		}
		return;
	}
	confirm();
}

// The phone's own keyboard is an extra option next to the pad, never the
// default. Tap handler focuses the input synchronously so Android opens it.
const nativeKeyboard = ref(false);
useKeyboardInset(nativeKeyboard);

// Every open starts with the pad's own keys, never the phone keyboard.
watch(
	() => [props.modelValue, props.item?.item_code],
	([open]) => {
		if (open) {
			nativeKeyboard.value = false;
			padSession.value += 1;
		}
	},
);

function toggleNativeKeyboard() {
	nativeKeyboard.value = !nativeKeyboard.value;
	const input = quantityInput.value;
	if (nativeKeyboard.value) {
		if (input) {
			input.readOnly = false;
			input.focus();
			try {
				input.select();
			} catch (error) {
				// select() can be missing in old webviews.
			}
		}
	} else if (input) {
		input.blur();
	}
}

/**
 * Keep the seller's own keyboard open while the press lands: a mousedown
 * would blur the input, which puts the pad back under the finger and the tap
 * never reaches the button. Only keyboard mode needs the guard.
 */
function holdFocus(event) {
	if (nativeKeyboard.value) event.preventDefault();
}

function onQuantityInput(event) {
	// Typed text is cut at the site precision, never rounded, so the field
	// shows exactly the quantity the confirm will send.
	const limited = limitQuantityText(event.target.value, getPrecision().float);
	if (limited !== event.target.value) event.target.value = limited;
	quantity.value = limited;
}

function onQuantityBlur() {
	nativeKeyboard.value = false;
	validateQuantity();
}

// The field is plain text, so the arrows drive the same step functions as the
// counter buttons instead of the browser's native number stepper.
function onQuantityKeydown(event) {
	if (event.key === "Enter") {
		event.preventDefault();
		onKeypadDone();
	} else if (event.key === "ArrowUp") {
		event.preventDefault();
		incrementQuantity();
	} else if (event.key === "ArrowDown") {
		event.preventDefault();
		decrementQuantity();
	}
}

// Total shown on the phone confirm button (the body total box is hidden there).
const totalAmount = computed(() => {
	const rate =
		props.mode === "uom"
			? selectedOption.value?.rate || options.value[0]?.rate || 0
			: props.item?.rate || props.item?.price_list_rate || 0;
	const typed = parseQuantity(quantity.value, getPrecision().float);
	return Number(rate) * (Number.isFinite(typed) ? typed : 0);
});

// Computed properties for dialog customization
const dialogTitle = computed(() => {
	if (props.mode === "variant") return __("Select Item Variant");
	if (props.mode === "simple") return __("Add to Cart");
	if (props.mode === "cart-edit") return __("Edit Quantity");
	return __("Select Unit of Measure");
});

const dialogDescription = computed(() => {
	if (props.mode === "variant") return __("Choose a variant of this item:");
	if (props.mode === "simple") return __("Enter quantity:");
	if (props.mode === "cart-edit") return __("Update quantity:");
	return __("Select the unit of measure for this item:");
});

const confirmButtonText = computed(() => {
	return props.mode === "variant" ? __("Add to Cart") : __("Add to Cart");
});

// The field keeps the seller's typed text, so anything that needs a number
// reads it through the same parser the confirm uses.
const numericQuantity = computed(() => {
	const value = parseQuantity(quantity.value, getPrecision().float);
	return Number.isFinite(value) ? value : 0;
});

// Computed: Stock warning when quantity exceeds available stock
const stockWarning = computed(() => {
	if (props.mode === "simple" || props.mode === "cart-edit") {
		const availableStock = props.item?.actual_qty ?? props.item?.stock_qty ?? null;
		if (availableStock !== null && numericQuantity.value > availableStock) {
			return __("Requested quantity ({0}) exceeds available stock ({1})", [
				numericQuantity.value,
				Math.floor(availableStock),
			]);
		}
		return null;
	}

	if (props.mode !== "uom" || !selectedOption.value) return null;

	const availableStock =
		selectedOption.value.stock_qty ?? selectedOption.value.actual_qty ?? null;
	if (availableStock === null) return null;

	if (numericQuantity.value > availableStock) {
		return __("Requested quantity ({0}) exceeds available stock ({1})", [
			numericQuantity.value,
			Math.floor(availableStock),
		]);
	}
	return null;
});

/**
 * Validates quantity input ensuring it's a valid positive integer
 */
const wholeNumberWarning = ref("");

function isValidQuantity(value) {
	return Number.isFinite(value) && value > 0 && (allowsFraction.value || Number.isInteger(value));
}

/**
 * True when the current quantity may be confirmed. A fraction on a whole unit
 * keeps the seller's typed value on screen and only raises the warning.
 */
function validateQuantity() {
	const value = parseQuantity(quantity.value, getPrecision().float);
	if (!Number.isFinite(value) || value <= 0) return false;
	if (!allowsFraction.value && !Number.isInteger(value)) {
		wholeNumberWarning.value = __("This item is sold in whole numbers only");
		return false;
	}
	wholeNumberWarning.value = "";
	quantity.value = value;
	return true;
}

// The warning disappears as soon as the value is usable again.
watch(quantity, (typed) => {
	const value = parseQuantity(typed, getPrecision().float);
	if (wholeNumberWarning.value && isValidQuantity(value)) wholeNumberWarning.value = "";
});

// A unit that allows fractions has no whole-number warning to show.
watch(allowsFraction, (allow) => {
	if (allow) wholeNumberWarning.value = "";
});

// A freshly opened dialog starts without a warning from the previous item.
watch(
	() => props.modelValue,
	(open) => {
		if (open) wholeNumberWarning.value = "";
	},
);

// Quantity counter functions. The field holds typed text, so the step reads the
// number first; an empty or invalid field counts as zero.
function incrementQuantity() {
	const value = parseQuantity(quantity.value, getPrecision().float);
	const current = Number.isFinite(value) ? value : 0;
	// A fraction on a whole unit steps up to the next whole number, never below 1.
	const next =
		!allowsFraction.value && !Number.isInteger(current)
			? Math.floor(current) + 1
			: current + 1;
	quantity.value = Math.max(1, next);
}

function decrementQuantity() {
	const value = parseQuantity(quantity.value, getPrecision().float);
	const current = Number.isFinite(value) ? value : 0;
	if (!allowsFraction.value) {
		// Whole units step down to the next whole number, never below 1.
		const floor = Math.floor(current);
		quantity.value = Math.max(1, floor < current ? floor : current - 1);
		return;
	}
	// Fractions keep the quarter step and stop at the smallest quarter.
	const next = Math.round((current - 0.25) * 10000) / 10000;
	if (next >= 0.25) {
		quantity.value = next;
	}
}

// Computed: Build a map of all available attribute values
const variantAttributesMap = computed(() => {
	if (props.mode !== "variant" || options.value.length === 0) return {};

	const attrMap = {};
	options.value.forEach((option) => {
		Object.entries(option.attributes || {}).forEach(([key, value]) => {
			if (!attrMap[key]) {
				attrMap[key] = new Set();
			}
			attrMap[key].add(value);
		});
	});

	// Convert Sets to sorted Arrays
	const result = {};
	Object.keys(attrMap).forEach((key) => {
		result[key] = Array.from(attrMap[key]).sort();
	});

	return result;
});

// Computed: Check if all attributes are selected
const allAttributesSelected = computed(() => {
	const attrKeys = Object.keys(variantAttributesMap.value);
	return attrKeys.length > 0 && attrKeys.every((key) => selectedAttributes.value[key]);
});

// Computed: Find variant that matches selected attributes
const matchedVariant = computed(() => {
	if (!allAttributesSelected.value) return null;

	return options.value.find((option) => {
		return Object.entries(selectedAttributes.value).every(([key, value]) => {
			return option.attributes[key] === value;
		});
	});
});

/**
 * Transform raw variant data into option format for the UI
 */
function mapVariantsToOptions(variants) {
	return variants.map((v) => ({
		type: "variant",
		item_code: v.item_code,
		label: v.item_name,
		description: v.item_code,
		attributes: v.attributes || {},
		rate: v.rate || v.price_list_rate || 0,
		priceLabel: __("per {0}", [v.stock_uom]),
		stock: v.actual_qty ?? 0,
		data: v,
	}));
}

/**
 * Load variants from IndexedDB cache (for offline mode or API fallback)
 */
async function loadVariantsFromCache() {
	try {
		const cachedVariants = await getCachedVariants(props.item?.item_code);
		options.value = cachedVariants?.length > 0 ? mapVariantsToOptions(cachedVariants) : [];
	} catch (error) {
		console.error("Error loading variants from cache:", error);
		options.value = [];
	} finally {
		loading.value = false;
	}
}

// Resource for fetching variants from API
const variantsResource = createResource({
	url: "pos_next.api.items.get_item_variants",
	makeParams() {
		return {
			template_item: props.item?.item_code,
			pos_profile: props.posProfile,
		};
	},
	auto: false,
	async onSuccess(data) {
		const variants = data?.message || data || [];
		// Fresh server data teaches the whole-number rule; cached data must not.
		variants.forEach((variant) => rememberUomRules(variant?.uom_whole_map));
		options.value = mapVariantsToOptions(variants);
		loading.value = false;

		// Cache variants for offline use
		if (variants.length > 0) {
			cacheItems(variants).catch((err) => console.error("Error caching variants:", err));
		}
	},
	async onError(error) {
		console.error("Error loading variants:", error);
		// Try cache as fallback (user might have just gone offline)
		await loadVariantsFromCache();
	},
});

// Load options when dialog opens
watch(
	() => props.modelValue,
	(isOpen) => {
		if (isOpen && props.item) {
			loadOptions();
		}
		if (isOpen && (props.mode === "uom" || props.mode === "simple" || props.mode === "cart-edit")) {
			nextTick(() => {
				setTimeout(() => {
					if (!canAutoFocus()) return;
					quantityInput.value?.focus();
					quantityInput.value?.select();
				}, 100);
			});
		}
	}
);

// Watch mode and item changes to reload options
watch([() => props.mode, () => props.item], ([, newItem]) => {
	if (props.modelValue && newItem) {
		loadOptions();
	}
});

/**
 * Load options based on mode (variant, uom, or simple)
 */
async function loadOptions() {
	if (props.mode === "simple" || props.mode === "cart-edit") {
		selectedOption.value = { type: props.mode };
		quantity.value = props.item?.resolved_qty || 1;
		loading.value = false;
		return;
	}

	selectedOption.value = null;
	quantity.value = props.item.resolved_qty || 1;
	selectedAttributes.value = {}; // Reset attribute selection

	if (props.mode === "variant") {
		loading.value = true;

		if (offlineState.isOffline) {
			await loadVariantsFromCache();
		} else {
			variantsResource.reload();
		}
	} else {
		// Load UOM options
		options.value = buildUomOptions();
		if (options.value.length > 0) {
			// Prefer an explicitly resolved UOM. A scanned barcode carries its own
			// UOM: search_by_barcode sets item.uom from `Item Barcode.uom` (e.g. a
			// barcode keyed to "Nos" on a gram-stocked item). Honour that over the
			// stock UOM. Order: resolved_uom (weighted/priced) -> scanned barcode UOM
			// -> a sole barcode UOM -> first option (stock UOM).
			const barcodeUoms = props.item?.barcode_uoms
				? props.item.barcode_uoms.split(",").filter(Boolean)
				: [];
			const scannedUom =
				props.item?.uom && props.item.uom !== props.item.stock_uom
					? props.item.uom
					: null;
			const salesUom =
				props.item?.sales_uom && props.item.sales_uom !== props.item.stock_uom
					? props.item.sales_uom
					: null;
			const preferredUom =
				props.item?.resolved_uom ||
				scannedUom ||
				(barcodeUoms.length === 1 ? barcodeUoms[0] : null) ||
				salesUom;

			const matchingOption = preferredUom
				? options.value.find((opt) => opt.uom === preferredUom)
				: null;
			// Default to first option (stock UOM) when nothing more specific matches.
			selectedOption.value = matchingOption || options.value[0];
		}
		loading.value = false;
	}
}

// Watch matched variant and auto-select it
watch(matchedVariant, (variant) => {
	if (variant) {
		selectedOption.value = variant;
	} else {
		selectedOption.value = null;
	}
});

function buildUomOptions() {
	if (!props.item) return [];

	const uomOptions = [];

	// Stock UOM option
	uomOptions.push({
		type: "uom",
		uom: props.item.stock_uom,
		conversion_factor: 1,
		label: props.item.stock_uom,
		description: __("Stock unit"),
		rate: getUomPrice(props.item.stock_uom, 1),
		priceLabel: __("per {0}", [props.item.stock_uom]),
	});

	// Additional UOMs
	if (props.item.item_uoms && props.item.item_uoms.length > 0) {
		props.item.item_uoms.forEach((uomData) => {
			uomOptions.push({
				type: "uom",
				uom: uomData.uom,
				conversion_factor: uomData.conversion_factor,
				label: uomData.uom,
				description: __("1 {0} = {1} {2}", [
					uomData.uom,
					uomData.conversion_factor,
					props.item.stock_uom,
				]),
				rate: getUomPrice(uomData.uom, uomData.conversion_factor),
				priceLabel: __("per {0}", [uomData.uom]),
			});
		});
	}

	return uomOptions;
}

function getUomPrice(uom, conversionFactor) {
	if (!props.item) return 0;

	// Check if we have UOM-specific prices
	if (props.item.uom_prices && props.item.uom_prices[uom]) {
		return props.item.uom_prices[uom];
	}

	// Calculate price based on conversion factor
	// If 1 Gram = 0.001 Kg, then price per Gram = price per Kg * 0.001
	const baseRate = props.item.rate || 0;
	return baseRate * conversionFactor;
}

function selectAttribute(attributeName, value) {
	selectedAttributes.value[attributeName] = value;
	// Force reactivity
	selectedAttributes.value = { ...selectedAttributes.value };
}

function selectOption(option) {
	selectedOption.value = option;
}

function confirm() {
	if (selectedOption.value) {
		// Emit first, let parent decide if dialog should close
		// Parent can keep dialog open by switching mode (variant → UOM)
		const option = { ...selectedOption.value };
		if (props.mode === "uom" || props.mode === "simple" || props.mode === "cart-edit") {
			option.quantity = quantity.value;
		}
		emit("option-selected", option);
	}
}

function cancel() {
	selectedOption.value = null;
	selectedAttributes.value = {};
	isOpen.value = false;
}

function formatCurrency(amount) {
	return formatCurrencyUtil(Number.parseFloat(amount || 0), props.currency);
}

useDialogSubmit({
	isOpen,
	onSubmit: submitQuantity,
	canSubmit: () => !!selectedOption.value,
});
</script>

<style scoped>
/* Phone layout: the quantity dialog is a full-height sheet that fits the
   viewport. Only the options list scrolls; pad, total and confirm stay put. */
@media (max-width: 639px) {
	:global(.dialog-overlay:has(.pos-item-selection-dialog)) > div {
		align-items: stretch;
		min-height: 100dvh;
		padding: 0;
	}

	:global(.dialog-content:has(.pos-item-selection-dialog)) {
		display: flex;
		flex-direction: column;
		height: calc(100dvh - var(--pos-keyboard-inset, 0px));
		max-height: calc(100dvh - var(--pos-keyboard-inset, 0px));
		margin: 0 !important;
		border-radius: 0;
	}

	:global(.dialog-content:has(.pos-item-selection-dialog) > .bg-surface-modal) {
		display: flex;
		flex-direction: column;
		flex: 1 1 auto;
		min-height: 0;
		max-height: calc(100dvh - var(--pos-keyboard-inset, 0px));
		padding: 0.5rem 0.75rem 0;
	}

	:global(.dialog-content:has(.pos-item-selection-dialog) > .bg-surface-modal > .flex) {
		display: flex;
		flex-direction: column;
		min-height: 0;
		flex: 1 1 auto;
	}

	:global(.dialog-content:has(.pos-item-selection-dialog) > .bg-surface-modal > .flex > .w-full) {
		display: flex;
		flex-direction: column;
		min-height: 0;
		flex: 1 1 auto;
	}

	:global(.dialog-content:has(.pos-item-selection-dialog) header h3) {
		font-size: 1rem;
		line-height: 1.25rem;
	}

	:global(.dialog-content:has(.pos-item-selection-dialog) .mb-6) {
		margin-bottom: 0 !important;
	}

	:global(.dialog-content:has(.pos-item-selection-dialog) > div:not(.bg-surface-modal)) {
		flex: 0 0 auto;
		padding: 0.5rem 0.75rem calc(0.5rem + env(safe-area-inset-bottom, 0px));
	}
}
</style>
