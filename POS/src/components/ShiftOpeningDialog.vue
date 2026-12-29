<template>
	<Dialog v-model="open" :options="{ title: __('Open POS Shift'), size: 'xl' }">
		<template #body-content>
			<div class="flex flex-col gap-6">
				<!-- Step 0: Loading, or a failed load that can be retried -->
				<div v-if="step === 0" class="flex flex-col gap-4">
					<template v-if="loadError">
						<div class="rounded-md bg-red-50 p-4">
							<p class="text-sm text-red-800">{{ parseError(loadError).message }}</p>
						</div>
						<Button
							variant="subtle"
							class="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0"
							@click="initDialog(restartProfileName)"
						>
							{{ __("Retry") }}
						</Button>
					</template>
					<div v-else class="text-center py-4">
						<div
							class="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"
						></div>
					</div>
				</div>

				<!-- Step 1: Select POS Profile -->
				<div v-if="step === 1" class="flex flex-col gap-4">
					<div>
						<label class="block text-sm font-medium text-gray-700 mb-2 text-start">
							{{ __("Select POS Profile") }}
						</label>
						<div
							v-if="profilesResource.data && profilesResource.data.length > 0"
							class="grid grid-cols-1 gap-3"
						>
							<div
								v-for="profile in profilesResource.data"
								:key="profile.name"
								@click="selectPosProfile(profile)"
								:class="[
									'p-4 border rounded-lg cursor-pointer transition-all',
									selectedProfile?.name === profile.name
										? 'border-blue-500 bg-blue-50 ring-2 ring-blue-500'
										: 'border-gray-200 hover:border-blue-300 hover:bg-gray-50',
								]"
							>
								<div class="flex justify-between items-start">
									<div class="text-start">
										<h3 class="font-medium text-gray-900">
											{{ getProfileLabel(profile) }}
										</h3>
										<p class="text-sm text-gray-500 mt-1">
											{{ profile.company }}
										</p>
									</div>
									<span
										class="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded"
									>
										{{ profile.currency }}
									</span>
								</div>
							</div>
						</div>
						<div v-else class="text-center py-8 text-gray-500">
							<p>
								{{
									__(
										"No POS Profiles available. Please contact your administrator."
									)
								}}
							</p>
						</div>
					</div>

					<div v-if="dialogDataResource.error" class="rounded-md bg-red-50 p-4">
						<p class="text-sm text-red-800">
							{{ parseError(dialogDataResource.error).message }}
						</p>
					</div>
				</div>

				<!-- Step 2: Enter Opening Balances -->
				<div v-if="step === 2" class="flex flex-col gap-4">
					<div class="mb-4">
						<div class="flex items-center justify-between">
							<div class="text-start">
								<h3 class="font-medium text-gray-900">
									{{ getProfileLabel(selectedProfile) }}
								</h3>
								<p class="text-sm text-gray-500">{{ selectedProfile?.company }}</p>
							</div>
							<Button
								v-if="!hasSingleProfile"
								variant="subtle"
								class="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0"
								@click="step = 1"
							>{{
								__("Change Profile")
							}}</Button>
						</div>
					</div>

					<div
						v-if="selectedProfileOpenShift"
						class="rounded-lg border border-blue-200 bg-blue-50 p-4 text-start"
					>
						<p class="font-medium text-gray-900">
							{{ __("This drawer is already open") }}
						</p>
						<p class="mt-2 text-sm text-gray-600">
							{{ __("Opened by: {0}", [selectedProfileOpenShift.opened_by]) }}
						</p>
						<p class="mt-1 text-sm text-gray-600">
							{{
								__("Opened at: {0}", [
									formatDateTime(selectedProfileOpenShift.period_start_date),
								])
							}}
						</p>
					</div>

					<div v-else>
						<label class="block text-sm font-medium text-gray-700 mb-3 text-start">
							{{ __("Opening Balance (Optional)") }}
						</label>

						<div v-if="dialogDataResource.loading" class="text-center py-4">
							<div
								class="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"
							></div>
						</div>

						<div
							v-else-if="paymentMethods.length > 0"
							ref="amountFields"
							class="flex flex-col gap-3"
						>
							<div
								v-for="method in paymentMethods"
								:key="method.name"
								class="flex items-center gap-3 p-3 border rounded-lg"
							>
								<div class="flex-1 text-start">
									<label class="text-sm font-medium text-gray-700">
										{{ method.mode_of_payment }}
									</label>
								</div>
								<div class="w-32">
									<Input
										v-model="openingBalances[method.mode_of_payment]"
										@input="openingBalances[method.mode_of_payment] = $event"
										type="number"
										placeholder="0.00"
										step="0.01"
										min="0"
									/>
								</div>
							</div>
						</div>

						<div v-else class="text-center py-4 text-gray-500">
							<p class="text-sm">
								{{ __("No payment methods configured for this POS Profile") }}
							</p>
						</div>

						<Button
							v-if="canStartWithEmptyDrawer"
							data-testid="open-shift-empty-drawer"
							variant="subtle"
							class="min-h-[44px] w-full"
							:disabled="createShiftResource.loading || joiningExistingShift"
							@click="startWithEmptyDrawer"
						>
							{{ __("ابدأ والدرج فارغ") }}
						</Button>
					</div>

					<div v-if="dialogDataResource.error" class="rounded-md bg-red-50 p-4">
						<p class="text-sm text-red-800">{{ dialogDataResource.error }}</p>
					</div>

					<div v-if="createShiftResource.error" class="rounded-md bg-red-50 p-4">
						<p class="text-sm text-red-800">
							{{ parseError(createShiftResource.error).message }}
						</p>
					</div>
				</div>

				<!-- Step 3: Resume or Open New -->
				<div v-if="step === 3" class="flex flex-col gap-4">
					<div class="text-center">
						<div
							class="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-blue-100 mb-4"
						>
							<svg
								class="h-6 w-6 text-blue-600"
								fill="none"
								stroke="currentColor"
								viewBox="0 0 24 24"
							>
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									stroke-width="2"
									d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
								/>
							</svg>
						</div>
						<h3 class="text-lg font-medium text-gray-900 mb-2">
							{{ __("Existing Shift Found") }}
						</h3>
						<p class="text-sm text-gray-500 mb-6">
							{{
								__(
									"You have an open shift. Would you like to resume it or close it and open a new one?"
								)
							}}
						</p>

						<div v-if="existingShift" class="bg-gray-50 rounded-lg p-4 mb-6">
							<div class="text-sm text-gray-600">
								<TranslatedHTML
									:tag="'p'"
									:inner="
										__('&lt;strong&gt;POS Profile:&lt;/strong&gt; {0}', [
											getProfileLabel(existingShift.pos_profile),
										])
									"
								/>
								<div class="h-2"></div>
								<TranslatedHTML
									:tag="'p'"
									:inner="
										__('&lt;strong&gt;Opened:&lt;/strong&gt; {0}', [
											formatDateTime(
												existingShift.pos_opening_shift?.period_start_date
											),
										])
									"
								/>
							</div>
						</div>

						<div class="flex gap-3 justify-center">
							<Button
								variant="solid"
								theme="blue"
								class="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0"
								@click="resumeShift"
							>
								{{ __("Resume Shift") }}
							</Button>
							<Button
								variant="subtle"
								theme="gray"
								class="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0"
								@click="closeAndOpenNew"
								:disabled="closingExistingShift"
							>
								{{ __("Close & Open New") }}
							</Button>
						</div>
					</div>
				</div>
			</div>
		</template>

		<template #actions>
			<div class="flex justify-between w-full">
				<Button
					v-if="step === 2 && !hasSingleProfile"
					variant="subtle"
					class="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0"
					@click="step = 1"
				>
					{{ __("Back") }}
				</Button>
				<div v-else></div>

				<div class="flex gap-2">
					<Button
						variant="subtle"
						class="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0"
						@click="closeDialog('cancelled')"
						:disabled="createShiftResource.loading"
					>
						{{ __("Cancel") }}
					</Button>
					<Button
						v-if="step === 1"
						variant="solid"
						theme="blue"
						class="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0"
						@click="nextStep"
						:disabled="!selectedProfile"
					>
						{{ __("Next") }}
					</Button>
					<Button
						v-if="step === 2"
						variant="solid"
						theme="blue"
						class="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0"
						@click="openShift"
						:loading="createShiftResource.loading"
					>
						{{ selectedProfileOpenShift ? __("Join Shift") : __("Open Shift") }}
					</Button>
				</div>
			</div>
		</template>
	</Dialog>

	<ShiftClosingDialog
		v-if="existingShift"
		v-model="showClosingDialog"
		:opening-shift="existingShift?.pos_opening_shift?.name"
		@shift-closed="handleExistingShiftClosed"
	/>
</template>

<script setup>
import { Button, Dialog, Input } from "frappe-ui";
import { createResource } from "frappe-ui";
import { computed, ref, shallowRef, watch } from "vue";
import { useShift } from "../composables/useShift";
import { useFormatters } from "../composables/useFormatters";
import ShiftClosingDialog from "./ShiftClosingDialog.vue";
import TranslatedHTML from "./common/TranslatedHTML.vue";
import { useDialogSubmit } from "../composables/useDialogSubmit";
import { parseError } from "../utils/errorHandler";
import { formatProfileLabel } from "../utils/profileLabel";
import { useToast } from "../composables/useToast";

function getProfileLabel(profile) {
	return formatProfileLabel(profile, __("POS Branch"));
}

const props = defineProps({
	modelValue: Boolean,
});

const emit = defineEmits(["update:modelValue", "shift-opened", "dialog-closed"]);

const open = computed({
	get: () => props.modelValue,
	set: (value) => emit("update:modelValue", value),
});

const { checkOpeningShift } = useShift();
const { formatDateTime } = useFormatters();
const { showInfo } = useToast();

const step = ref(0);
const loadError = ref(null);
const selectedProfile = ref(null);
const openingBalances = ref({});
const amountFields = ref(null);
const existingShift = ref(null);
const showClosingDialog = ref(false);
const closingExistingShift = ref(false);
const restartProfileName = ref(null);

// Bumped whenever the dialog restarts or closes, so late responses can be ignored
let session = 0;

// Resources are replaced on every reset: a request still running then writes its
// data, error and loading state to the old object, not to the new dialog state.

// Get POS Profiles
const createProfilesResource = () =>
	createResource({
		url: "pos_next.api.pos_profile.get_pos_profiles",
		auto: false,
	});
const profilesResource = shallowRef(createProfilesResource());

// Get dialog data (payment methods)
const createDialogDataResource = () =>
	createResource({
		url: "pos_next.api.shifts.get_opening_dialog_data",
		auto: false,
	});
const dialogDataResource = shallowRef(createDialogDataResource());

// Create shift resource
const createShiftResource = shallowRef(useShift().createOpeningShift);

const hasSingleProfile = computed(() => profilesResource.value.data?.length === 1);

// Computed payment methods for selected profile
const paymentMethods = computed(() => {
	if (!dialogDataResource.value.data || !selectedProfile.value) return [];

	return (dialogDataResource.value.data.payments_method || []).filter(
		(method) => method.parent === selectedProfile.value.name
	);
});

const selectedProfileOpenShift = computed(() => {
	if (!selectedProfile.value) return null;
	const profiles = dialogDataResource.value.data?.pos_profiles_data;
	if (!Array.isArray(profiles)) return null;
	return (
		profiles.find((profile) => profile.name === selectedProfile.value.name)?.open_shift || null
	);
});

const joiningExistingShift = computed(() => !!selectedProfileOpenShift.value);
const canStartWithEmptyDrawer = computed(
	() =>
		step.value === 2 &&
		!dialogDataResource.value.loading &&
		!joiningExistingShift.value &&
		paymentMethods.value.length === 1 &&
		paymentMethods.value[0].mode_of_payment === "Cash"
);

// Watch dialog open state
// Use { immediate: true } to ensure initDialog runs even when
// the component mounts with open already true (e.g., after logout with dialog open)
watch(
	open,
	(isOpen) => {
		if (isOpen) {
			initDialog();
		} else {
			resetDialog();
		}
	},
	{ immediate: true }
);

watch(showClosingDialog, (isOpen) => {
	closingExistingShift.value = isOpen;
	if (!isOpen && existingShift.value) {
		restartProfileName.value = null;
	}
});

async function initDialog(profileToRestore = null) {
	resetDialog();
	const currentSession = session;

	try {
		const profiles = (await profilesResource.value.fetch()) || [];
		if (currentSession !== session) return;

		// Check if user already has an open shift
		const checkResult = await checkOpeningShift.fetch();
		if (currentSession !== session) return;
		if (checkResult) {
			existingShift.value = checkResult;
			step.value = 3;
			return;
		}

		// With a single profile there is nothing to choose
		selectedProfile.value =
			profiles.length === 1
				? profiles[0]
				: profiles.find((profile) => profile.name === profileToRestore) || null;
		if (!selectedProfile.value) {
			step.value = 1;
			return;
		}

		await dialogDataResource.value.fetch();
		if (currentSession !== session) return;
		step.value = 2;
	} catch (error) {
		if (currentSession !== session) return;
		console.error("Error initializing shift dialog:", error);
		loadError.value = error;
		restartProfileName.value = profileToRestore; // kept for "Retry"
	}
}

function resetDialog() {
	session++;
	step.value = 0;
	loadError.value = null;
	selectedProfile.value = null;
	openingBalances.value = {};
	existingShift.value = null;
	showClosingDialog.value = false;
	profilesResource.value = createProfilesResource();
	dialogDataResource.value = createDialogDataResource();
	createShiftResource.value = useShift().createOpeningShift;
}

function selectPosProfile(profile) {
	selectedProfile.value = profile;
}

async function nextStep() {
	if (step.value !== 1 || !selectedProfile.value || dialogDataResource.value.loading) return;

	const currentSession = session;
	try {
		await dialogDataResource.value.fetch();
		if (currentSession === session) step.value = 2;
	} catch (error) {
		// Shown via dialogDataResource.error; "Next" retries
		console.error("Error loading shift dialog data:", error);
	}
}

// Detect when the server returned an already-open shift for the same user with different amounts
function openingAmountsDiffer(sentRows, storedRows) {
	if (!Array.isArray(storedRows)) return false;

	const storedByMode = new Map(
		storedRows.map((row) => [row?.mode_of_payment, Number(row?.amount) || 0])
	);
	return sentRows.some((row) => {
		const sentAmount = Number(row.opening_amount) || 0;
		const storedAmount = storedByMode.get(row.mode_of_payment) || 0;
		return Math.abs(sentAmount - storedAmount) > 0.005;
	});
}

async function openShift() {
	if (!selectedProfile.value) return;

	// The browser reads a half-typed number such as "25e" as empty: it must not be sent as 0
	const unreadable = Array.from(amountFields.value?.querySelectorAll("input") || []).find(
		(input) => input.validity.badInput
	);
	if (unreadable) {
		unreadable.reportValidity();
		return;
	}

	const currentSession = session;
	const joinShiftName = selectedProfileOpenShift.value?.name;

	// Prepare balance details
	const balance_details = joinShiftName
		? []
		: paymentMethods.value.map((method) => ({
				mode_of_payment: method.mode_of_payment,
				opening_amount: Number.parseFloat(
					openingBalances.value[method.mode_of_payment] || 0
				),
			}));

	try {
		const result = await createShiftResource.value.submit({
			pos_profile: selectedProfile.value.name,
			company: selectedProfile.value.company,
			balance_details,
			...(joinShiftName ? { join_shift: joinShiftName } : {}),
		});
		if (result?.joined && !selectedProfileOpenShift.value) {
			showInfo(
				__("This drawer was already open. You joined it, and the amounts you entered were not used.")
			);
		} else if (
			!joinShiftName &&
			openingAmountsDiffer(balance_details, result?.pos_opening_shift?.balance_details)
		) {
			showInfo(__("This drawer was already open, and the amounts you entered were not used."));
		}

		emit("shift-opened");
		if (currentSession === session) closeDialog("shift-opened");
	} catch (error) {
		console.error("Error opening shift:", error);
		if (joinShiftName && currentSession === session) {
			try {
				await dialogDataResource.value.fetch();
			} catch (refreshError) {
				console.error("Error refreshing shift dialog data:", refreshError);
			}
		}
	}
}

function startWithEmptyDrawer() {
	if (!canStartWithEmptyDrawer.value || createShiftResource.value.loading) return;
	openingBalances.value.Cash = 0;
	openShift();
}

useDialogSubmit({
	isOpen: open,
	onBack: () => closeDialog("cancelled"),
	onSubmit: () => {
		if (step.value === 1) {
			nextStep();
		} else if (step.value === 2) {
			openShift();
		}
	},
	canSubmit: () => {
		if (step.value === 1) return !!selectedProfile.value;
		// The dialog can open by itself: a stray Enter or a barcode scan must not open
		// a shift, so the keyboard only submits from an amount field.
		if (step.value === 2) {
			return (
				!createShiftResource.value.loading &&
				!!amountFields.value?.contains(document.activeElement)
			);
		}
		return false;
	},
});

function resumeShift() {
	emit("shift-opened");
	closeDialog("resumed");
}

function closeAndOpenNew() {
	if (!existingShift.value?.pos_opening_shift?.name) {
		return;
	}

	restartProfileName.value = existingShift.value.pos_profile?.name || null;
	showClosingDialog.value = true;
}

function closeDialog(reason) {
	open.value = false;
	emit("dialog-closed", { reason });
}

async function handleExistingShiftClosed() {
	const profileToRestore = restartProfileName.value;
	restartProfileName.value = null;
	await initDialog(profileToRestore);
}
</script>
