import { computed, ref, watch, nextTick, onUnmounted, unref } from "vue";
import { QueuedMutex } from "@/utils/mutex";
import { shouldAutoFocusSearch } from "@/utils/phoneLayout";
import { isBarcodeLike, isScannedCode } from "@/utils/barcodeLike";
import { isSerialInCart } from "@/utils/imei";
import { beepOk, beepError } from "@/utils/scanSound";

/**
 * Composable for search input, barcode scanning, and auto-add logic.
 *
 * Owns all search-input state, timers, and event handlers with proper
 * concurrency control.  Extracted from ItemsSelector.vue.
 *
 * Concurrency model:
 *   - On Enter (or auto-add timeout), the barcode is **snapshotted** from the
 *     DOM input immediately, then the input is cleared so the next scan starts
 *     into a clean field.
 *   - The snapshot is pushed into a {@link QueuedMutex}-backed queue
 *     (`processBarcodeScan`), which processes barcode lookups sequentially.
 *   - This guarantees no barcode is ever lost, even when scanning different
 *     items faster than the API can respond (~50 ms between scans).
 *   - The visible results are snapshotted with the barcode, so a name search
 *     that misses as a barcode can still add its single visible result.
 *
 * @param {Object} options
 * @param {Object} options.itemStore          - Pinia item-search store
 * @param {(item: Object, autoAdd: boolean, barcode: string, clearSubmittedSearch: Function) => boolean} options.onItemFound
 *        Component's selectItem(). Returns true if item was accepted.
 * @param {Object} options.showWarning        - useToast().showWarning
 * @param {import('vue').Ref<boolean>} options.isAnyDialogOpen
 */
export function useSearchInput({ itemStore, onItemFound, showWarning, isAnyDialogOpen,
	isDesktop = true,
	initialScannerEnabled = false, initialAutoAddEnabled = false,
	showError = showWarning,
	getCartItems = null }) {
	// --- Reactive state (exposed) ---
	const searchInputRef = ref(null);
	const highlightedIndex = ref(-1);
	const highlightedCode = computed(() => itemStore.filteredItems?.[highlightedIndex.value]?.item_code || null);
	const scannerEnabled = ref(initialScannerEnabled);
	const autoAddEnabled = ref(initialAutoAddEnabled);

	// --- Internal (non-reactive) ---
	let autoSearchTimer = null;
	let inputRevision = 0;
	const barcodeQueue = new QueuedMutex({ timeout: 10000, name: "BarcodeSearch" });

	// ---- Timer helpers ----

	function clearAutoSearchTimer() {
		if (autoSearchTimer) {
			clearTimeout(autoSearchTimer);
			autoSearchTimer = null;
		}
	}

	// ---- Focus ----

	function focusSearchInput() {
		if (!shouldAutoFocusSearch(unref(isDesktop))) return;
		nextTick(() => {
			if (searchInputRef.value) {
				searchInputRef.value.focus();
			}
		});
	}

	// ---- Clear ----

	/** Atomic clear: timer -> store -> DOM input.value -> refocus */
	function clearSearchAndResetInput(submittedRevision = inputRevision) {
		if (inputRevision !== submittedRevision) return;
		clearAutoSearchTimer();
		highlightedIndex.value = -1;
		itemStore.clearSearch();
		if (searchInputRef.value) {
			searchInputRef.value.value = "";
		}
		if (scannerEnabled.value || autoAddEnabled.value) {
			focusSearchInput();
		}
	}

	// Carry ownership through ItemsSelector and the parent selection handler.
	function captureSearchClear(submittedRevision = inputRevision) {
		return () => clearSearchAndResetInput(submittedRevision);
	}

	// ---- Event handlers ----

	function handleKeyDown(event) {
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			const count = itemStore.searchTerm?.trim() ? itemStore.filteredItems?.length || 0 : 0;
			if (!count) return;
			event.preventDefault();
			const step = event.key === "ArrowDown" ? 1 : -1;
			highlightedIndex.value = Math.min(
				count - 1,
				Math.max(0, highlightedIndex.value + step)
			);
			return;
		}
		if (event.key === "Escape") {
			clearSearchAndResetInput();
			return;
		}
		const hasSearchValue = !!(searchInputRef.value?.value?.trim() || itemStore.searchTerm?.trim());
		if (event.key === "Enter" || (event.key === "Tab" && scannerEnabled.value && !event.shiftKey && hasSearchValue)) {
			event.preventDefault();
			clearAutoSearchTimer();

			// Snapshot the barcode and the visible results NOW, before anything overwrites them
			const barcode = searchInputRef.value?.value?.trim() || itemStore.searchTerm?.trim();
			if (!barcode) return;
			const submittedRevision = inputRevision;
			const clearSubmittedSearch = captureSearchClear(submittedRevision);
			const visibleItems = [...(itemStore.filteredItems || [])];
			if (searchInputRef.value) searchInputRef.value.value = "";
			if (scannerEnabled.value) {
				itemStore.clearSearch();
				if (searchInputRef.value) searchInputRef.value.value = "";
			}

			if (isSerialInCart(getCartItems?.(), barcode)) {
				beepError();
				showWarning(__("This device is already in the cart"));
				clearSearchAndResetInput();
				focusSearchInput();
				return;
			}

			// Only an explicit keyboard selection bypasses exact barcode lookup.
			const selected = visibleItems[highlightedIndex.value];
			if (!scannerEnabled.value && selected && itemStore.searchTerm) {
				onItemFound(selected, autoAddEnabled.value, barcode, clearSubmittedSearch);
				clearSubmittedSearch();
				focusSearchInput();
				return;
			}

			// No usable search result (or scanner mode) → barcode lookup.
			// For barcode-like input, clear immediately so the next rapid scan starts clean.
			// For non-barcode text (e.g. Arabic item name), keep the text and filtered list
			// unless an exact barcode/IMEI hit is actually found.
			const barcodeLike = scannerEnabled.value ? isScannedCode(barcode) : isBarcodeLike(barcode);
			if (barcodeLike) {
				itemStore.clearSearch();
				if (searchInputRef.value) searchInputRef.value.value = "";
			}
			processBarcodeScan(barcode, autoAddEnabled.value, { barcodeLike, visibleItems, submittedRevision });
			return;
		}
		// All other keys: no special handling needed.
	}

	/**
	 * Handles the `input` event on the search <input>.
	 *
	 * Two independent timers exist by design:
	 *   1. itemStore.setSearchTerm() triggers the store's own debounce for
	 *      updating the displayed item grid.
	 *   2. autoSearchTimer (500 ms) triggers auto-add behaviour — completely
	 *      separate from display.
	 */
	function handleSearchInput(event) {
		const value = event.target.value;
		inputRevision++;

		// Guard: ignore stale empty events after search was already cleared
		if (!value && !itemStore.searchTerm) {
			return;
		}

		itemStore.setSearchTerm(value);
		highlightedIndex.value = -1;

		clearAutoSearchTimer();

		// Auto-add: after user stops typing for 500 ms, trigger barcode search
		if (autoAddEnabled.value && value.trim().length > 0) {
			autoSearchTimer = setTimeout(() => {
				const barcode =
					searchInputRef.value?.value?.trim() || itemStore.searchTerm?.trim();
				if (barcode) {
					itemStore.clearSearch();
					if (searchInputRef.value) searchInputRef.value.value = "";
					const barcodeLike = scannerEnabled.value ? isScannedCode(barcode) : isBarcodeLike(barcode);
					processBarcodeScan(barcode, true, { barcodeLike, submittedRevision: inputRevision });
				}
			}, 500);
		}
	}

	/** Clicking the search input selects its text so the next scan or typing replaces it. */
	function handleSearchClick() {
		searchInputRef.value?.select();
	}

	/**
	 * Queue a barcode scan for sequential processing.
	 *
	 * The barcode string is already captured (snapshotted) by the caller —
	 * it is never read from shared state here. The {@link QueuedMutex}
	 * ensures scans execute one at a time so every scan is resolved before
	 * the next begins, preventing double-adds and lost barcodes.
	 *
	 * Lookup: exact barcode match via `itemStore.searchByBarcode()`.
	 * If the barcode is not found, adds the single visible result; with several
	 * results it restores the query and asks the cashier to pick; otherwise
	 * shows a "not found" warning.
	 *
	 * @param {string}  barcode      - Pre-captured barcode value
	 * @param {boolean} forceAutoAdd - When true, item is added without user click
	 * @param {Object}  options - Barcode classification and snapshotted visible results
	 */
	function processBarcodeScan(barcode, forceAutoAdd, { barcodeLike = true, visibleItems = [], submittedRevision = inputRevision } = {}) {
		const clearSubmittedSearch = captureSearchClear(submittedRevision);
		if (isSerialInCart(getCartItems?.(), barcode)) {
			beepError();
			showWarning(__("This device is already in the cart"));
			clearSubmittedSearch();
			focusSearchInput();
			return;
		}

		const shouldAutoAdd = forceAutoAdd || (scannerEnabled.value && autoAddEnabled.value);

		barcodeQueue.withLock(async () => {
			let item;
			try {
				item = await itemStore.searchByBarcode(barcode);
			} catch (error) {
				const exceptionType = error?.exc_type || error?.response?.data?.exc_type;
				const status = error?.response?.status || error?.status;
				if (exceptionType === "DoesNotExistError" || status === 404) {
					item = null;
				} else {
					console.error("Barcode API error:", error);
					showError(__("Unable to search for the item. Please scan the barcode again."));
					focusSearchInput();
					return;
				}
			}
			if (item && typeof item === "object" && Object.keys(item).length === 0) item = null;

			if (item) {
				try {
					if (!barcodeLike) {
						if (inputRevision === submittedRevision) {
							itemStore.clearSearch();
							if (searchInputRef.value) searchInputRef.value.value = "";
						}
					}
					const accepted = onItemFound(item, shouldAutoAdd, barcode, clearSubmittedSearch);
					if (accepted === false) {
						beepError();
					} else {
						beepOk();
					}
					focusSearchInput();
				} catch (error) {
					console.error("Barcode item handling error:", error);
					showError(__("The item was found, but could not be added. Please try again."));
					focusSearchInput();
				}
				return;
			}

			if (!barcodeLike) {
				if (inputRevision === submittedRevision) {
					itemStore.setSearchTerm(barcode);
					if (searchInputRef.value) searchInputRef.value.value = barcode;
				}
				if (visibleItems.length === 1) {
					onItemFound(visibleItems[0], shouldAutoAdd, barcode, clearSubmittedSearch);
					clearSubmittedSearch();
				} else {
					showWarning(visibleItems.length
						? __("Several items match «{0}». Please select an item.", [barcode])
						: __("No item matches «{0}». Search by name or scan the barcode again.", [barcode]));
				}
				return;
			}

			// Barcode not found — show clear "not found" message.
			// Note: we cannot fall back to filteredItems here because
			// clearSearch() was called before the API request, so
			// filteredItems would contain ALL cached items (not search results).
			beepError();
			showWarning(__("Item Not Found: No item found with barcode: {0}", [barcode]));
			focusSearchInput();
		}).catch((error) => {
			console.error("Barcode scan processing error:", error);
			showError(__("Unable to search for the item. Please scan the barcode again."));
			focusSearchInput();
		});
	}

	// ---- Toggles ----

	function toggleBarcodeScanner() {
		scannerEnabled.value = !scannerEnabled.value;

		if (scannerEnabled.value) {
			autoAddEnabled.value = true;
			focusSearchInput();
		} else {
			autoAddEnabled.value = false;
		}
	}

	function toggleAutoAdd() {
		autoAddEnabled.value = !autoAddEnabled.value;

		if (autoAddEnabled.value && !scannerEnabled.value) {
			scannerEnabled.value = true;
		}

		if (!autoAddEnabled.value) {
			clearAutoSearchTimer();
		}

		if (autoAddEnabled.value) {
			focusSearchInput();
		}
	}

	// ---- Dialog-close watcher ----
	// Refocuses the search bar when all dialogs close (scanner/auto-add modes)
	const stopDialogWatcher = watch(isAnyDialogOpen, (isOpen, wasOpen) => {
		if (wasOpen && !isOpen && (scannerEnabled.value || autoAddEnabled.value)) {
			focusSearchInput();
		}
	});

	// ---- Cleanup ----
	function cleanup() {
		clearAutoSearchTimer();
		stopDialogWatcher();
	}

	onUnmounted(cleanup);

	return {
		// State
		searchInputRef,
		scannerEnabled,
		autoAddEnabled,
		highlightedIndex,
		highlightedCode,

		// Event handlers
		handleSearchInput,
		handleKeyDown,
		handleSearchClick,

		// Toggles
		toggleBarcodeScanner,
		toggleAutoAdd,

		// Utilities
		focusSearchInput,
		clearSearchAndResetInput,
		captureSearchClear,
		cleanup,
	};
}
