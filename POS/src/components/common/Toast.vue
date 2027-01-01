<template>
	<Teleport :to="toastSlot || 'body'">
		<Transition :name="isRTL ? 'toast-slide-rtl' : 'toast-slide-ltr'">
			<div
				v-if="showToast && toastNotification"
				class="pointer-events-none fixed inset-x-3 top-[calc(env(safe-area-inset-top,0px)+64px)] z-[9999] sm:inset-x-auto sm:top-auto sm:bottom-4 sm:start-4 sm:end-auto sm:max-w-md"
			>
				<div
					role="status"
					aria-live="polite"
					:style="swipeStyle"
					@pointerdown="handlePointerDown"
					@pointermove="onPointerMove"
					@pointerup="handlePointerUp"
					@pointercancel="handlePointerCancel"
					:class="[
					'pointer-events-auto rounded-lg shadow-xl flex touch-none select-none',
						isCompactSuccess
							? 'px-3 py-2 min-h-[44px] items-center gap-2 sm:p-4 sm:min-h-0 sm:items-start sm:gap-3'
							: 'p-4 items-start gap-3',
						toastStyles.container,
					]"
				>
					<div class="flex-shrink-0">
						<FeatherIcon
							:name="toastStyles.icon"
							:class="['w-5 h-5', toastStyles.iconColor]"
						/>
					</div>
					<div class="flex-1 min-w-0">
						<p
							:class="[
								'text-sm font-semibold',
								hideTitleOnPhone ? 'hidden sm:block' : '',
								toastStyles.titleColor,
							]"
						>
							{{ toastNotification.title }}
						</p>
						<p
							v-if="toastNotification.message"
							data-toast-message
							:class="[
								'text-sm break-words',
								isCompactSuccess
									? 'line-clamp-2 sm:line-clamp-none sm:mt-1'
									: 'mt-1 max-h-[40vh] overflow-y-auto overscroll-contain touch-pan-y sm:max-h-none sm:overflow-visible',
								toastStyles.messageColor,
							]"
						>
							{{ toastNotification.message }}
						</p>
						<p
							v-if="toastNotification.note"
							:class="['text-sm mt-1 break-words', toastStyles.messageColor]"
						>
							{{ toastNotification.note }}
						</p>
						<div v-if="toastNotification.action" class="mt-2">
							<button
								type="button"
								@click="handleActionClick"
								:class="[
								'pointer-events-auto inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 rounded-md text-xs font-semibold transition-colors touch-manipulation',
									toastStyles.actionClass,
								]"
							>
								{{ toastNotification.action.label }}
							</button>
						</div>
					</div>
					<button
						type="button"
						@click="handleCloseClick"
						:aria-label="__('إغلاق')"
						:class="[
						'pointer-events-auto flex-shrink-0 flex items-center justify-center',
							isCompactSuccess
								? 'w-11 h-11 -my-2 -me-2 sm:w-auto sm:h-auto sm:m-0'
								: 'w-11 h-11 sm:w-auto sm:h-auto -m-2.5 sm:m-0',
						]"
					>
						<FeatherIcon name="x" :class="['w-4 h-4', toastStyles.closeColor]" />
					</button>
				</div>
			</div>
		</Transition>
	</Teleport>
</template>

<script setup>
import { toastSlot } from "@/composables/useToastSlot";
import { computed, onBeforeUnmount, onMounted } from "vue";
import { startNoteListener, stopNoteListener, useToast } from "@/composables/useToast";
import { useLocale } from "@/composables/useLocale";
import { useSwipeAway } from "@/composables/useSwipeAway";
import { isCompactPhoneToast, shouldHideToastTitle } from "@/utils/phoneToast";
import { FeatherIcon } from "frappe-ui";

const { toastNotification, showToast, hideToast, pauseToast, resumeToast } = useToast();
onMounted(startNoteListener);
onBeforeUnmount(stopNoteListener);
const { isRTL } = useLocale();
const {
	style: swipeStyle,
	onPointerDown: swipePointerDown,
	onPointerMove,
	onPointerUp,
	onPointerCancel: swipePointerCancel,
} = useSwipeAway({
	onDismiss: hideToast,
	onStart: pauseToast,
	onEnd: resumeToast,
});

// Toast type to style mapping
const TOAST_TYPE_STYLES = {
	success: {
		container: "bg-green-50 border-s-4 border-green-500",
		icon: "check-circle",
		iconColor: "text-green-600",
		titleColor: "text-green-900",
		messageColor: "text-green-700",
		closeColor: "text-green-600 hover:text-green-900",
		actionClass: "bg-green-600 text-white hover:bg-green-700 active:bg-green-800",
	},
	error: {
		container: "bg-red-50 border-s-4 border-red-500",
		icon: "x-circle",
		iconColor: "text-red-600",
		titleColor: "text-red-900",
		messageColor: "text-red-700",
		closeColor: "text-red-600 hover:text-red-900",
		actionClass: "bg-red-600 text-white hover:bg-red-700 active:bg-red-800",
	},
	warning: {
		container: "bg-orange-50 border-s-4 border-orange-500",
		icon: "alert-circle",
		iconColor: "text-orange-600",
		titleColor: "text-orange-900",
		messageColor: "text-orange-700",
		closeColor: "text-orange-600 hover:text-orange-900",
		actionClass: "bg-orange-600 text-white hover:bg-orange-700 active:bg-orange-800",
	},
	info: {
		container: "bg-blue-50 border-s-4 border-blue-500",
		icon: "info",
		iconColor: "text-blue-600",
		titleColor: "text-blue-900",
		messageColor: "text-blue-700",
		closeColor: "text-blue-600 hover:text-blue-900",
		actionClass: "bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800",
	},
};

// Default styles fallback
const DEFAULT_STYLES = TOAST_TYPE_STYLES.info;

const toastStyles = computed(() => {
	if (!toastNotification.value) return DEFAULT_STYLES;
	return TOAST_TYPE_STYLES[toastNotification.value.type] || DEFAULT_STYLES;
});

const isCompactSuccess = computed(() => isCompactPhoneToast(toastNotification.value, true));
const hideTitleOnPhone = computed(() => shouldHideToastTitle(toastNotification.value, true));

let pressedMessageId = null;
let pressStart = null;

function currentMessageId() {
	return toastNotification.value?.id ?? null;
}

function handlePointerDown(event) {
	pressedMessageId = currentMessageId();
	pressStart = { x: event.clientX ?? 0, y: event.clientY ?? 0, id: event.pointerId ?? 1 };
	swipePointerDown(event);
}

function handlePointerUp(event) {
	const start = pressStart;
	const swiped =
		start !== null &&
		start.id === (event.pointerId ?? 1) &&
		Math.hypot((event.clientX ?? start.x) - start.x, (event.clientY ?? start.y) - start.y) > 6;
	onPointerUp(event);
	pressStart = null;
	// A gesture that ends as a swipe no longer owns a click.
	if (swiped) pressedMessageId = null;
}

// A press belongs to the message that was on screen at pointerdown. A click
// without a pointerdown (keyboard, screen reader) acts on the current message.
function pressMatches() {
	return pressedMessageId === null || pressedMessageId === currentMessageId();
}

function handlePointerCancel(event) {
	pressedMessageId = null;
	pressStart = null;
	swipePointerCancel(event);
}

function handleActionClick(event) {
	const allowed = event?.detail === 0 || pressMatches();
	pressedMessageId = null;
	if (!allowed) return;
	const action = toastNotification.value?.action;
	if (!action) return;
	// Take the action out before running it so a fast second tap finds nothing.
	toastNotification.value.action = null;
	hideToast();
	if (typeof action.onClick === "function") {
		action.onClick();
	}
}

function handleCloseClick(event) {
	const allowed = event?.detail === 0 || pressMatches();
	pressedMessageId = null;
	if (!allowed) return;
	hideToast();
}
</script>

<style scoped>
/* Common transition timing */
.toast-slide-ltr-enter-active,
.toast-slide-ltr-leave-active,
.toast-slide-rtl-enter-active,
.toast-slide-rtl-leave-active {
	transition: opacity 0.3s ease, transform 0.3s ease;
}

/* LTR: slide from right (end side) */
.toast-slide-ltr-enter-from,
.toast-slide-ltr-leave-to {
	opacity: 0;
	transform: translateX(100%);
}

/* RTL: slide from left (end side in RTL) */
.toast-slide-rtl-enter-from,
.toast-slide-rtl-leave-to {
	opacity: 0;
	transform: translateX(-100%);
}

@media (prefers-reduced-motion: reduce) {
	.toast-slide-ltr-enter-active,
	.toast-slide-ltr-leave-active,
	.toast-slide-rtl-enter-active,
	.toast-slide-rtl-leave-active {
		transition: none;
	}
}
</style>
