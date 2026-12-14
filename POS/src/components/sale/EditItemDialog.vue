<template>
	<!-- Custom Modal matching frappe-ui Dialog styling -->
	<!-- Uses @click.self pattern to properly handle teleported SelectInput dropdowns -->
	<Teleport to="body">
		<Transition name="dialog">
			<div
				v-if="show"
				class="fixed inset-0 bg-black/20 dark:bg-black/70 dialog-overlay outline-none z-dialog-overlay flex items-center justify-center p-2 sm:p-4"
				@click.self="cancel"
			>
				<Transition name="dialog-content">
					<div
						v-if="show"
						class="w-full max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] flex flex-col transform overflow-hidden rounded-xl bg-white text-start shadow-xl dialog-content z-dialog-content"
					>
						<!-- Header -->
						<div
							class="shrink-0 flex items-center justify-between px-3.5 pt-3 pb-2 sm:px-6 sm:pt-5 sm:pb-3"
						>
							<h3
								class="text-base sm:text-xl font-semibold leading-6 text-gray-900"
							>
								{{ __("Edit Item Details") }}
							</h3>
							<button
								type="button"
								@click="cancel"
								:aria-label="__('Cancel')"
								class="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
							>
								<FeatherIcon name="x" class="h-4 w-4" />
							</button>
						</div>

						<!-- Body Content -->
						<div
							v-if="localItem"
							class="flex-1 min-h-0 overflow-y-auto px-3.5 pb-2.5 sm:px-6 sm:pb-4"
						>
							<div class="flex flex-col gap-2.5 sm:gap-3.5">
								<!-- Item Header (single compact row on phone, no item code) -->
								<div
									class="flex items-center gap-2.5 pb-2.5 sm:pb-3 border-b border-gray-200"
								>
									<!-- Item Image -->
									<div
										class="w-10 h-10 sm:w-14 sm:h-14 bg-gray-100 rounded-lg flex-shrink-0 flex items-center justify-center overflow-hidden"
									>
										<img
											v-if="localItem.image"
											:src="localItem.image"
											:alt="localItem.item_name"
											class="w-full h-full object-cover"
										/>
										<svg
											v-else
											class="h-5 w-5 sm:h-7 sm:w-7 text-gray-400"
											fill="none"
											stroke="currentColor"
											viewBox="0 0 24 24"
										>
											<path
												stroke-linecap="round"
												stroke-linejoin="round"
												stroke-width="2"
												d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
											/>
										</svg>
									</div>
									<!-- Item Info -->
									<div
										class="flex-1 min-w-0 flex items-baseline justify-between gap-2 sm:block"
									>
										<h3
											class="text-sm sm:text-base font-semibold text-gray-900 truncate"
										>
											{{ localItem.item_name }}
										</h3>
										<p
											class="text-xs sm:text-sm text-gray-500 shrink-0 whitespace-nowrap"
										>
											{{
												formatCurrency(
													localItem.price_list_rate ||
														localItem.rate
												)
											}}
											/
											{{
												localItem.stock_uom ||
												__("Nos", null, "UOM")
											}}
										</p>
									</div>
								</div>

								<!-- Row 1: Quantity and Rate -->
								<div class="grid grid-cols-2 gap-2.5 sm:gap-4">
									<!-- Quantity Control -->
									<div>
										<label
											class="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5 text-start"
										>
											{{ __("Quantity") }}
											<span
												v-if="localItem?.is_resolved_barcode"
												class="ms-1 text-xs text-amber-600"
												>({{ __("Locked") }})</span
											>
										</label>
										<!-- For serial items, quantity is read-only (controlled by serial list) -->
										<div
											v-if="
												localItem?.has_serial_no &&
												localSerials.length > 0
											"
											class="w-full h-8 sm:h-7 border border-gray-300 rounded-lg bg-gray-50 flex items-center justify-center"
										>
											<span class="text-sm font-semibold text-gray-600">{{
												localSerials.length
											}}</span>
										</div>
										<!-- For resolved barcode items, quantity is read-only -->
										<div
											v-else-if="localItem?.is_resolved_barcode"
											class="w-full h-8 sm:h-7 border border-amber-300 rounded-lg bg-amber-50 flex items-center justify-center"
										>
											<span class="text-sm font-semibold text-amber-700">{{
												localQuantity
											}}</span>
										</div>
										<!-- For non-serial items, show quantity controls -->
										<div
											v-else
											class="w-full h-8 sm:h-7 border border-gray-300 rounded-lg bg-white flex items-center overflow-hidden"
										>
											<button
												type="button"
												@click="decrementQuantity"
												class="w-8 sm:w-7 h-full min-w-8 sm:min-w-7 bg-gray-100 hover:bg-gray-200 active:bg-gray-300 text-gray-700 font-bold text-base transition-colors flex items-center justify-center border-e border-gray-300"
											>
												−
											</button>
											<div
												class="flex-1 h-full flex items-center justify-center px-1.5"
											>
												<input
													v-model.number="localQuantity"
													type="number"
													min="0.0001"
													step="any"
													inputmode="decimal"
													class="w-full text-center border-0 text-sm font-semibold focus:outline-none focus:ring-0 bg-transparent"
													@input="handleQuantityInput"
													@blur="handleQuantityBlur"
													@keydown.enter="$event.target.blur()"
												/>
											</div>
											<button
												type="button"
												@click="incrementQuantity"
												class="w-8 sm:w-7 h-full min-w-8 sm:min-w-7 bg-gray-100 hover:bg-gray-200 active:bg-gray-300 text-gray-700 font-bold text-base transition-colors flex items-center justify-center border-s border-gray-300"
											>
												+
											</button>
										</div>
									</div>

									<!-- Rate -->
									<div>
										<label
											class="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5 text-start"
											>{{ __("Rate") }}</label
										>
										<div class="relative h-8 sm:h-7">
											<span
												class="absolute inset-y-0 start-0 ps-2.5 flex items-center text-gray-500 text-xs sm:text-sm font-medium"
											>
												{{ currencySymbol }}
											</span>
											<input
												v-model.number="localRate"
												type="number"
												min="0"
												step="0.01"
												:readonly="!canEditRate"
												:class="
													canEditRate
														? 'bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent'
														: 'bg-gray-50 cursor-not-allowed'
												"
												class="w-full h-8 sm:h-7 border border-gray-300 rounded-lg ps-10 pe-2.5 text-sm font-semibold"
												:title="rateEditDisabledReason"
												@input="calculateTotals"
											/>
										</div>
										<!-- Compact warning when rate editing disabled due to pricing rules -->
										<p
											v-if="
												hasPricingRules &&
												settingsStore.allowUserToEditRate
											"
											class="mt-1 text-xs text-amber-600 flex items-center gap-1"
										>
											<FeatherIcon name="lock" class="w-3 h-3" />
											{{ __("Locked (offer applied)") }}
										</p>
									</div>
								</div>

								<!-- Row 2: UOM and (if >1 sellable place) Warehouse -->
								<div
									class="grid gap-2.5 sm:gap-4"
									:class="showWarehouseSelector ? 'grid-cols-2' : 'grid-cols-1'"
								>
									<!-- UOM Selector -->
									<div>
										<label
											class="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5 text-start"
										>
											{{ __("UOM") }}
											<span
												v-if="localItem?.is_resolved_barcode"
												class="ms-1 text-xs text-amber-600"
												>({{ __("Locked") }})</span
											>
										</label>
										<div
											v-if="localItem?.is_resolved_barcode"
											class="w-full h-8 sm:h-7 border border-amber-300 rounded-lg bg-amber-50 flex items-center justify-center"
										>
											<span class="text-sm font-semibold text-amber-700">{{
												localUom
											}}</span>
										</div>
										<SelectInput
											v-else
											v-model="localUom"
											:options="uomOptions"
										/>
									</div>

									<!-- Warehouse Selector (hidden when profile has only one sellable place) -->
									<div v-if="showWarehouseSelector">
										<label
											class="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5 text-start"
											>{{ __("Warehouse") }}</label
										>
										<SelectInput
											v-model="localWarehouse"
											:options="warehouseOptions"
											@change="handleWarehouseChange"
										/>
									</div>
								</div>

								<!-- Buying Price & Prices Last Changed (site opt-in: pos_next_product_buying_price) -->
								<div
									v-if="buyingInfo.enabled"
									class="grid grid-cols-2 gap-2.5 sm:gap-4"
								>
									<div>
										<label
											class="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5 text-start"
										>
											{{ __("Buying Price") }}
											<span
												v-if="
													buyingInfo.buying_price_source ===
													'valuation_rate'
												"
												class="ms-1 text-xs font-normal text-amber-600"
												>({{ __("Valuation Rate") }})</span
											>
										</label>
										<div class="relative h-8 sm:h-7">
											<span
												class="absolute inset-y-0 start-0 ps-2.5 flex items-center text-gray-500 text-xs sm:text-sm font-medium"
											>
												{{ currencySymbol }}
											</span>
											<input
												v-model.number="localBuyingPrice"
												type="number"
												min="0"
												step="0.01"
												:readonly="!buyingInfo.can_edit"
												:class="
													buyingInfo.can_edit
														? 'bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent'
														: 'bg-gray-50 cursor-not-allowed'
												"
												class="w-full h-8 sm:h-7 border border-gray-300 rounded-lg ps-10 pe-2.5 text-sm font-semibold"
											/>
										</div>
									</div>

									<div>
										<span
											class="block text-xs sm:text-sm font-medium text-gray-700 mb-1 sm:mb-1.5 text-start"
											>{{ __("Prices Last Changed") }}</span
										>
										<p
											class="h-8 sm:h-7 flex items-center px-2.5 rounded-lg border border-gray-200 bg-gray-50 text-xs sm:text-sm text-gray-700 truncate"
											dir="auto"
										>
											{{ priceUpdatedOnLabel }}
										</p>
									</div>
								</div>

								<!-- Serial Numbers Section (only for serial items) -->
								<div
									v-if="localItem?.has_serial_no && localSerials.length > 0"
									class="border-t border-gray-200 pt-2.5 sm:pt-3"
								>
									<div class="flex items-center justify-between mb-2">
										<label
											class="block text-xs sm:text-sm font-medium text-gray-700 text-start"
										>
											{{ __("Serial Numbers") }}
											<span
												class="ms-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800"
											>
												{{ localSerials.length }}
											</span>
										</label>
									</div>
									<div class="flex flex-col gap-1.5 max-h-28 overflow-y-auto">
										<div
											v-for="(serial, index) in localSerials"
											:key="serial"
											class="flex items-center justify-between gap-2 px-2 py-1.5 bg-gray-50 rounded-lg"
										>
											<div class="flex items-center gap-2">
												<span
													class="inline-flex items-center justify-center w-5 h-5 rounded-full bg-blue-600 text-white text-xs font-medium"
												>
													{{ index + 1 }}
												</span>
												<span class="text-sm font-medium text-gray-900">{{
													serial
												}}</span>
											</div>
											<button
												type="button"
												@click="removeSerial(serial)"
												:disabled="localSerials.length <= 1"
												class="p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
												:title="
													localSerials.length <= 1
														? __('Cannot remove last serial')
														: __('Remove serial')
												"
											>
												<svg
													class="w-4 h-4"
													fill="none"
													stroke="currentColor"
													viewBox="0 0 24 24"
												>
													<path
														stroke-linecap="round"
														stroke-linejoin="round"
														stroke-width="2"
														d="M6 18L18 6M6 6l12 12"
													/>
												</svg>
											</button>
										</div>
									</div>
								</div>

								<!-- Item Discount Section (collapsed behind «خصم» when not set) -->
								<div
									v-if="settingsStore.allowItemDiscount"
									class="border-t border-gray-200 pt-2 sm:pt-3"
								>
									<button
										type="button"
										@click="showDiscountSection = !showDiscountSection"
										class="w-full flex items-center justify-between text-xs sm:text-sm font-medium text-gray-700 py-0.5"
									>
										<span class="flex items-center gap-1.5">
											<span>{{ __("Discount") }}</span>
											<span
												v-if="
													calculatedDiscount > 0 && !showDiscountSection
												"
												class="text-xs font-semibold text-red-600"
											>
												(-{{ formatCurrency(calculatedDiscount) }})
											</span>
										</span>
										<FeatherIcon
											:name="
												showDiscountSection ? 'chevron-up' : 'chevron-down'
											"
											class="w-4 h-4 text-gray-400"
										/>
									</button>
									<div
										v-if="showDiscountSection"
										class="grid grid-cols-2 gap-2.5 sm:gap-3 mt-2"
									>
										<!-- Discount Type -->
										<div>
											<label
												class="block text-xs text-gray-600 mb-1 text-start"
												>{{ __("Discount Type") }}</label
											>
											<SelectInput
												v-model="discountType"
												:options="discountTypeOptions"
												@change="handleDiscountTypeChange"
											/>
										</div>
										<!-- Discount Value -->
										<div>
											<label
												class="block text-xs text-gray-600 mb-1 text-start"
												>{{
													discountType === "percentage"
														? __("Percentage")
														: __("Amount")
												}}</label
											>
											<div class="relative">
												<input
													v-model.number="discountValue"
													type="number"
													min="0"
													:max="
														discountType === 'percentage'
															? 100
															: undefined
													"
													step="0.01"
													class="w-full h-8 sm:h-7 border border-gray-300 rounded-lg px-2.5 pe-7 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
													@input="calculateDiscount"
												/>
												<span
													class="absolute inset-y-0 end-0 pe-2.5 flex items-center text-gray-500 text-sm"
												>
													{{ discountType === "percentage" ? "%" : "" }}
												</span>
											</div>
										</div>
									</div>
								</div>

								<!-- Totals -->
								<div
									class="bg-gray-50 rounded-lg px-3 py-2 sm:p-3 flex flex-col gap-1"
								>
									<div
										v-if="calculatedDiscount > 0"
										class="flex items-center justify-between text-xs sm:text-sm"
									>
										<span class="text-gray-600">{{ __("Subtotal:") }}</span>
										<span class="font-semibold text-gray-900">{{
											formatCurrency(calculatedSubtotal)
										}}</span>
									</div>
									<div
										v-if="calculatedDiscount > 0"
										class="flex items-center justify-between text-xs sm:text-sm text-red-600"
									>
										<span>{{ __("Discount:") }}</span>
										<span class="font-semibold"
											>-{{ formatCurrency(calculatedDiscount) }}</span
										>
									</div>
									<div
										class="flex items-center justify-between"
										:class="
											calculatedDiscount > 0
												? 'pt-1.5 border-t border-gray-200'
												: ''
										"
									>
										<span class="text-sm sm:text-base font-bold text-gray-900">{{
											__("Total:")
										}}</span>
										<span class="text-base sm:text-lg font-bold text-blue-600">{{
											formatCurrency(calculatedTotal)
										}}</span>
									</div>
								</div>
							</div>
						</div>

						<!-- Pinned Footer: one primary button on phone («تحديث»), short grey reason above when blocked -->
						<div
							class="shrink-0 border-t border-gray-100 bg-white px-3.5 py-2.5 sm:px-6 sm:pb-6 sm:pt-3"
						>
							<p
								v-if="isCheckingStock || stockBlockReason"
								class="text-xs text-gray-500 text-center mb-1.5"
							>
								{{
									isCheckingStock
										? __("Checking Stock...")
										: stockBlockReason
								}}
							</p>
							<div class="flex items-center justify-end gap-2">
								<Button
									variant="subtle"
									class="hidden sm:inline-flex"
									@click="cancel"
									>{{ __("Cancel") }}</Button
								>
								<Button
									variant="solid"
									class="w-full sm:w-auto justify-center"
									@click="updateItem"
									:disabled="!hasStock || isCheckingStock"
								>
									{{ __("Update") }}
								</Button>
							</div>
						</div>
					</div>
				</Transition>
			</div>
		</Transition>
	</Teleport>
</template>

<script setup>
import { useToast } from "@/composables/useToast";
import { usePOSSettingsStore } from "@/stores/posSettings";
import { useSerialNumberStore } from "@/stores/serialNumber";
import { getItemStock, shouldValidateItemStock } from "@/utils/stockValidator";
import {
	filterSellableWarehouses,
	shouldShowWarehouseSelector,
} from "@/utils/warehouseFilter";
import {
	formatCurrency as formatCurrencyUtil,
	getCurrencySymbol,
	roundCurrency,
} from "@/utils/currency";
import { Button, FeatherIcon, createResource } from "frappe-ui";
import { computed, ref, watch } from "vue";
import SelectInput from "@/components/common/SelectInput.vue";
import { useDialogSubmit } from "@/composables/useDialogSubmit";
import { call } from "@/utils/apiWrapper";
import { isOffline } from "@/utils/offline";

const { showSuccess, showError, showWarning } = useToast();
const settingsStore = usePOSSettingsStore();
const serialStore = useSerialNumberStore();

const props = defineProps({
	modelValue: Boolean,
	item: Object,
	warehouses: {
		type: Array,
		default: () => [],
	},
	currency: {
		type: String,
		default: "EGP",
	},
});

const emit = defineEmits(["update:modelValue", "update-item"]);

// Local state
const localItem = ref(null);
const localQuantity = ref(1);
const localUom = ref("");
const localRate = ref(0);
const localWarehouse = ref("");
const discountType = ref("percentage");
const discountValue = ref(0);
const calculatedSubtotal = ref(0);
const calculatedDiscount = ref(0);
const calculatedTotal = ref(0);
const hasStock = ref(true);
const stockBlockReason = ref("");
const warehouseAvailableStock = ref(null);
const isCheckingStock = ref(false);
const stockCheckRequestId = ref(0);
const showDiscountSection = ref(false);
const isInitializingItem = ref(false);
const uomRateRequestId = ref(0);
const localSerials = ref([]); // List of serial numbers for this item
const removedSerials = ref([]); // Track serials removed during this edit session
const originalSerials = ref([]); // Original serials when dialog opened
const originalPriceListRate = ref(0); // Original price_list_rate when dialog opened (for rate edit validation)
// Buying price + last price change, shown only on sites that opt in
const buyingInfo = ref({ enabled: false });
const localBuyingPrice = ref(0);
const buyingInfoRequestId = ref(0);

const getItemDetailsResource = createResource({
	url: "pos_next.api.items.get_item_details",
	auto: false,
});

const show = computed({
	get: () => props.modelValue,
	set: (val) => emit("update:modelValue", val),
});

const availableUoms = computed(() => {
	if (!localItem.value || !localItem.value.item_uoms) return [];
	return localItem.value.item_uoms.filter((u) => u.uom !== localItem.value.stock_uom);
});

const currencySymbol = computed(() => getCurrencySymbol(props.currency));

// Check if item has pricing rules applied (promotional offers)
const hasPricingRules = computed(() => {
	if (!localItem.value) return false;
	return Boolean(localItem.value.pricing_rules) && localItem.value.pricing_rules.length > 0;
});

// Rate editing is allowed only if:
// 1. POS Settings allows rate editing AND
// 2. Item does NOT have pricing rules (promotional offers) applied
const canEditRate = computed(() => {
	return settingsStore.allowUserToEditRate && !hasPricingRules.value;
});

const priceUpdatedOnLabel = computed(() => {
	const value = buyingInfo.value.price_updated_on;
	if (!value) return "—";
	const date = new Date(String(value).replace(" ", "T"));
	if (Number.isNaN(date.getTime())) return String(value);
	return date.toLocaleString(document.documentElement.lang || undefined, {
		dateStyle: "medium",
		timeStyle: "short",
	});
});

async function loadBuyingInfo(itemCode) {
	const requestId = ++buyingInfoRequestId.value;
	buyingInfo.value = { enabled: false };
	if (!itemCode) return;
	try {
		const data = await call("pos_next.api.product_management.get_item_buying_price", {
			item_code: itemCode,
			pos_profile: settingsStore.settings.pos_profile || null,
			warehouse: localWarehouse.value || null,
		});
		if (requestId !== buyingInfoRequestId.value || !data?.enabled) return;
		buyingInfo.value = data;
		localBuyingPrice.value = Number(data.buying_price || 0);
	} catch (error) {
		// Optional field: offline or no permission just hides it.
		console.warn("Failed to load buying price", error);
	}
}

async function saveBuyingPrice(itemCode, rate) {
	try {
		await call("pos_next.api.product_management.update_item_buying_price", {
			item_code: itemCode,
			buying_price: rate,
			pos_profile: settingsStore.settings.pos_profile || null,
		});
		showSuccess(__("Buying price updated"));
	} catch (error) {
		showError(error?.message || __("Failed to update buying price"));
	}
}

async function saveSellingPrice(itemCode, rate) {
	try {
		await call("pos_next.api.product_management.update_item_selling_price", {
			item_code: itemCode,
			selling_price: rate,
			pos_profile: settingsStore.settings.pos_profile || null,
		});
		showSuccess(__("New price saved"));
	} catch (error) {
		showError(error?.message || __("Failed to update selling price"));
	}
}

// Tooltip message for why rate editing is disabled
const rateEditDisabledReason = computed(() => {
	if (!settingsStore.allowUserToEditRate) {
		return __("Rate editing is disabled");
	}
	if (hasPricingRules.value) {
		return __("Locked (offer applied)");
	}
	return "";
});

// Options for SelectInput components
const uomOptions = computed(() => {
	if (!localItem.value) return [];
	const options = [{ value: localItem.value.stock_uom, label: localItem.value.stock_uom }];
	if (availableUoms.value.length > 0) {
		availableUoms.value.forEach((uomData) => {
			options.push({ value: uomData.uom, label: uomData.uom });
		});
	}
	return options;
});

const sellableWarehouses = computed(() => filterSellableWarehouses(props.warehouses));

const showWarehouseSelector = computed(() =>
	shouldShowWarehouseSelector(props.warehouses)
);

const warehouseOptions = computed(() => {
	if (sellableWarehouses.value.length > 0) {
		return sellableWarehouses.value.map((w) => ({
			value: w.name,
			label: w.warehouse || w.name,
		}));
	}
	return [{ value: localWarehouse.value, label: localWarehouse.value || __("Default") }];
});

const discountTypeOptions = computed(() => [
	{ value: "percentage", label: __("Percentage (%)") },
	{ value: "amount", label: __("Amount") },
]);

// Initialize local state when item changes
watch(
	() => props.item,
	(newItem) => {
		if (newItem) {
			isInitializingItem.value = true;
			localItem.value = { ...newItem };
			localQuantity.value = newItem.quantity || 1;
			localUom.value = newItem.uom || newItem.stock_uom || __("Nos");
			localRate.value = newItem.rate || 0;
			// Store original price_list_rate for rate edit validation
			originalPriceListRate.value = newItem.price_list_rate || newItem.rate || 0;
			localWarehouse.value =
				newItem.warehouse || sellableWarehouses.value[0]?.name || props.warehouses[0]?.name || "";
			loadBuyingInfo(newItem.item_code);

			// Initialize serial numbers
			if (newItem.has_serial_no && newItem.serial_no) {
				const serials = newItem.serial_no.split("\n").filter((s) => s.trim());
				localSerials.value = [...serials];
				originalSerials.value = [...serials]; // Keep original for cancel
				removedSerials.value = []; // Reset removed serials tracker
				// For serial items, quantity must match serial count
				localQuantity.value = serials.length;
			} else {
				localSerials.value = [];
				originalSerials.value = [];
				removedSerials.value = [];
			}

			// Initialize discount (collapsed on phone unless a discount is already set)
			if (newItem.discount_percentage && newItem.discount_percentage > 0) {
				discountType.value = "percentage";
				discountValue.value = newItem.discount_percentage;
				showDiscountSection.value = true;
			} else if (newItem.discount_amount && newItem.discount_amount > 0) {
				discountType.value = "amount";
				discountValue.value = newItem.discount_amount;
				showDiscountSection.value = true;
			} else {
				discountType.value = "percentage";
				discountValue.value = 0;
				showDiscountSection.value = false;
			}

			// Reset stock check state
			hasStock.value = true;
			stockBlockReason.value = "";
			warehouseAvailableStock.value = null;
			isCheckingStock.value = false;

			calculateTotals();
			isInitializingItem.value = false;
		}
	},
	{ immediate: true }
);

watch(localUom, (newUom, oldUom) => {
	if (!newUom || newUom === oldUom || isInitializingItem.value) return;
	handleUomChange(newUom);
});

/**
 * Intelligently determine the step size based on current quantity
 * - Whole numbers (1, 2, 3): step by 1
 * - Multiples of 0.5 (1.5, 2.5): step by 0.5
 * - Multiples of 0.25 (0.25, 0.75): step by 0.25
 * - Multiples of 0.1 (0.1, 0.3): step by 0.1
 * - Other decimals: step by 0.01
 */
function getSmartStep(quantity) {
	// Check if it's a whole number
	if (quantity === Math.floor(quantity)) {
		return 1;
	}

	// Round to 4 decimal places to avoid floating point errors
	const rounded = Math.round(quantity * 10000) / 10000;

	// Check if it's a multiple of 0.5
	if (Math.abs(rounded % 0.5) < 0.0001) {
		return 0.5;
	}

	// Check if it's a multiple of 0.25
	if (Math.abs(rounded % 0.25) < 0.0001) {
		return 0.25;
	}

	// Check if it's a multiple of 0.1
	if (Math.abs(rounded % 0.1) < 0.0001) {
		return 0.1;
	}

	// For other decimals, use 0.01 for fine control
	return 0.01;
}

function incrementQuantity() {
	const step = getSmartStep(localQuantity.value);
	localQuantity.value = Math.round((localQuantity.value + step) * 10000) / 10000;
	calculateTotals();
}

function decrementQuantity() {
	const step = getSmartStep(localQuantity.value);
	const newQty = Math.round((localQuantity.value - step) * 10000) / 10000;

	if (newQty > 0) {
		localQuantity.value = newQty;
		calculateTotals();
	}
}

function handleQuantityInput() {
	// Allow any value during typing, just recalculate totals
	// Don't validate or reset - let user type freely
	if (localQuantity.value > 0 && !isNaN(localQuantity.value)) {
		calculateTotals();
	}
}

function handleQuantityBlur() {
	// Validate and fix the quantity when user is done editing (leaves the field)
	if (!localQuantity.value || localQuantity.value <= 0 || isNaN(localQuantity.value)) {
		// If invalid, reset to 1
		localQuantity.value = 1;
	} else {
		// Round to 4 decimal places for consistency
		localQuantity.value = Math.round(localQuantity.value * 10000) / 10000;
	}
	calculateTotals();
}

function getConversionFactorForUom(uom) {
	if (!localItem.value) return 1;
	if (uom === localItem.value.stock_uom) return 1;
	const uomData = localItem.value.item_uoms?.find((itemUom) => itemUom.uom === uom);
	return uomData?.conversion_factor || 1;
}

async function getRateForUom(uom) {
	if (!localItem.value) return 0;

	// Primary source: fetch exact price_list_rate for selected UOM from backend.
	const posProfile = settingsStore.settings?.pos_profile || localItem.value.pos_profile;
	if (localItem.value.item_code && posProfile) {
		try {
			const itemDetails = await getItemDetailsResource.submit({
				item_code: localItem.value.item_code,
				pos_profile: posProfile,
				qty: localQuantity.value || 1,
				uom,
			});
			const serverRate = Number(itemDetails?.price_list_rate ?? itemDetails?.rate);
			if (!isNaN(serverRate) && serverRate > 0) {
				return serverRate;
			}
		} catch (error) {
			console.error("Error fetching UOM item price rate:", error);
		}
	}

	// Secondary source: preloaded UOM prices on item payload.
	if (localItem.value.uom_prices?.[uom] !== undefined) {
		return Number(localItem.value.uom_prices[uom]) || 0;
	}

	// Final fallback: keep current known item rate (no conversion-based pricing).
	return Number(localItem.value.price_list_rate || localItem.value.rate || localRate.value || 0);
}

async function handleUomChange(newUom) {
	const selectedUom = newUom || localUom.value;
	if (!localItem.value || !selectedUom) {
		calculateTotals();
		return;
	}

	const requestId = ++uomRateRequestId.value;
	const fetchedRate = await getRateForUom(selectedUom);
	// Ignore stale responses if user changes UOM repeatedly.
	if (requestId !== uomRateRequestId.value) return;

	const newRate = roundCurrency(fetchedRate);
	const newConversionFactor = getConversionFactorForUom(selectedUom);

	// Keep local state consistent so update payload has correct UOM pricing metadata.
	localRate.value = newRate;
	originalPriceListRate.value = newRate;
	localItem.value.uom = selectedUom;
	localItem.value.conversion_factor = newConversionFactor;
	localItem.value.rate = newRate;
	localItem.value.price_list_rate = newRate;

	calculateTotals();
}

function evaluateStockAvailability() {
	if (warehouseAvailableStock.value === null || !localItem.value) {
		hasStock.value = true;
		stockBlockReason.value = "";
		return;
	}

	const item = localItem.value;
	const isNonStock = item.is_stock_item === 0 || item.is_stock_item === false;
	const allowsNegative = item.allow_negative_stock === 1 || item.allow_negative_stock === true;
	const enforceStock =
		settingsStore.shouldEnforceStockValidation() &&
		!isNonStock &&
		!allowsNegative &&
		(shouldValidateItemStock(item) || Boolean(item.has_serial_no || item.has_batch_no));

	if (!enforceStock) {
		hasStock.value = true;
		stockBlockReason.value = "";
		return;
	}

	if (warehouseAvailableStock.value <= 0) {
		hasStock.value = false;
		stockBlockReason.value = __("No Stock Available");
	} else if (warehouseAvailableStock.value < localQuantity.value) {
		hasStock.value = false;
		stockBlockReason.value = __("Insufficient Stock");
	} else {
		hasStock.value = true;
		stockBlockReason.value = "";
	}
}

async function handleWarehouseChange() {
	if (!localItem.value || !localWarehouse.value) return;

	const requestId = ++stockCheckRequestId.value;
	isCheckingStock.value = true;
	stockBlockReason.value = "";
	try {
		// Check stock availability in the new warehouse
		const availableStock = await getItemStock(localItem.value.item_code, localWarehouse.value);
		if (requestId !== stockCheckRequestId.value) return;
		warehouseAvailableStock.value = availableStock;
		evaluateStockAvailability();

		if (hasStock.value && availableStock > 0) {
			showSuccess(
				__('{0} units available in "{1}"', [availableStock, localWarehouse.value])
			);
		}
	} catch (error) {
		if (requestId !== stockCheckRequestId.value) return;
		console.error("Error checking warehouse stock:", error);
		warehouseAvailableStock.value = null;
		hasStock.value = true; // Allow update if stock check fails
		stockBlockReason.value = "";
	} finally {
		if (requestId === stockCheckRequestId.value) {
			isCheckingStock.value = false;
		}
	}
}

function handleDiscountTypeChange() {
	// Reset discount value when type changes
	discountValue.value = 0;
	calculateTotals();
}

function calculateDiscount() {
	// Round to currency precision to prevent floating point precision issues (e.g., 10.000000000000002)
	if (
		discountValue.value !== null &&
		discountValue.value !== undefined &&
		!isNaN(discountValue.value)
	) {
		discountValue.value = roundCurrency(discountValue.value);
	}

	if (discountType.value === "percentage") {
		// Ensure percentage doesn't exceed 100
		if (discountValue.value > 100) {
			discountValue.value = 100;
		}
		calculatedDiscount.value = roundCurrency(
			(calculatedSubtotal.value * discountValue.value) / 100
		);
	} else {
		// Ensure amount doesn't exceed subtotal
		if (discountValue.value > calculatedSubtotal.value) {
			discountValue.value = roundCurrency(calculatedSubtotal.value);
		}
		calculatedDiscount.value = roundCurrency(discountValue.value);
	}
	calculatedTotal.value = roundCurrency(calculatedSubtotal.value - calculatedDiscount.value);
}

function calculateTotals() {
	calculatedSubtotal.value = localRate.value * localQuantity.value;
	calculateDiscount();
	evaluateStockAvailability();
}

function removeSerial(serialNo) {
	// Remove from local list
	const index = localSerials.value.indexOf(serialNo);
	if (index > -1) {
		localSerials.value.splice(index, 1);
		// Track removed serial (will be returned to cache on confirm)
		removedSerials.value.push(serialNo);
		// Update quantity to match serial count
		localQuantity.value = localSerials.value.length;
		calculateTotals();
	}
}

function formatCurrency(amount) {
	return formatCurrencyUtil(Number.parseFloat(amount || 0), props.currency);
}

function updateItem() {
	if (!hasStock.value || isCheckingStock.value) return;

	// Check if rate was manually edited
	const isRateManuallyEdited = localRate.value !== originalPriceListRate.value;

	// ========================================================================
	// RATE EDIT VALIDATION
	// ========================================================================
	if (settingsStore.allowUserToEditRate && isRateManuallyEdited) {
		// Validate rate is positive
		if (localRate.value <= 0) {
			showError(__("Rate must be greater than zero"));
			return;
		}

		// Validate against max discount if rate was reduced
		const maxDiscount = settingsStore.maxDiscountAllowed;
		if (maxDiscount > 0 && localRate.value < originalPriceListRate.value) {
			const discountPercent =
				((originalPriceListRate.value - localRate.value) / originalPriceListRate.value) *
				100;
			const roundedDiscount = Math.round(discountPercent * 100) / 100;

			if (roundedDiscount > maxDiscount) {
				showError(
					__("Rate reduction of {0}% exceeds maximum allowed discount of {1}%", [
						roundedDiscount.toFixed(2),
						maxDiscount,
					])
				);
				return;
			}
		}
	}

	// A manually edited rate is saved to the item's selling price list right
	// away, no checkout needed. Online only — offline keeps today's behaviour
	// (the edited rate stays on the cart line, like every other field).
	if (settingsStore.allowUserToEditRate && isRateManuallyEdited && !isOffline()) {
		saveSellingPrice(localItem.value.item_code, localRate.value);
	}

	const buyingPriceChanged =
		buyingInfo.value.enabled &&
		buyingInfo.value.can_edit &&
		Number(localBuyingPrice.value || 0) !== Number(buyingInfo.value.buying_price || 0);
	if (buyingPriceChanged) {
		if (Number.isNaN(Number(localBuyingPrice.value)) || localBuyingPrice.value < 0) {
			showError(__("Buying price must be zero or greater"));
			return;
		}
		// Saved straight to the buying price list; the cart line is unaffected.
		saveBuyingPrice(localItem.value.item_code, Number(localBuyingPrice.value || 0));
	}

	const updatedItem = {
		...localItem.value,
		quantity: localQuantity.value,
		uom: localUom.value,
		rate: localRate.value,
		// Preserve price_list_rate for reference (original price before any manual edits)
		price_list_rate: originalPriceListRate.value,
		warehouse: localWarehouse.value,
		discount_percentage: discountType.value === "percentage" ? discountValue.value : 0,
		discount_amount: discountType.value === "amount" ? discountValue.value : 0,
		// Track manual rate edits for audit logging
		is_rate_manually_edited: isRateManuallyEdited ? 1 : 0,
		original_rate: isRateManuallyEdited ? originalPriceListRate.value : null,
	};

	// Update serial numbers if item has serials
	if (localItem.value.has_serial_no) {
		updatedItem.serial_no = localSerials.value.join("\n");
		updatedItem.quantity = localSerials.value.length;

		// Return removed serials to cache now that update is confirmed
		if (removedSerials.value.length > 0) {
			serialStore.returnSerials(localItem.value.item_code, removedSerials.value);
		}
	}

	emit("update-item", updatedItem);
	show.value = false;
}

function cancel() {
	show.value = false;
}

useDialogSubmit({
	isOpen: show,
	onSubmit: updateItem,
	canSubmit: () => hasStock.value && !isCheckingStock.value,
	onEscape: cancel,
});
</script>

<style scoped>
/* Hide number input spinners */
input[type="number"]::-webkit-inner-spin-button,
input[type="number"]::-webkit-outer-spin-button {
	appearance: none;
	-webkit-appearance: none;
	margin: 0;
}

input[type="number"] {
	appearance: textfield;
	-moz-appearance: textfield;
}

/* Use CSS custom properties from index.css for consistent z-index layering */
.z-dialog-overlay {
	z-index: var(--z-dialog-overlay, 400);
}

.z-dialog-content {
	z-index: var(--z-dialog-content, 500);
}
</style>
