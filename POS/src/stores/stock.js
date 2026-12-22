/**
 * Stock Management Store - Smart & Minimal
 *
 * Core Formula: Display Stock = Server Stock - Reserved Stock
 *
 * This store is a LOCAL CACHE, not the source of truth.
 * The server database is the source. This cache stays synchronized via:
 *
 * 1. Realtime Updates (Socket.IO):
 *    - Other terminals submit invoices → realtime_events.py emits pos_stock_update
 *    - useRealtimeStock.js batches events → POSSale.vue filters by warehouse
 *    - Calls update() → Pinia reactivity triggers UI updates (100-800ms)
 *
 * 2. Direct Refresh (API):
 *    - Own invoice submission → calls refresh() with sold items
 *    - Manual refresh / warehouse change → calls refresh() with all items
 *    - Fetches fresh stock (50-200ms); reservations always follow the live cart
 *
 * Everything else is just Pinia reactivity doing its job.
 */

import { defineStore } from "pinia";
import { ref, onMounted } from "vue";
import { call } from "@/utils/apiWrapper";
import { offlineWorker } from "@/utils/offline/workerClient";
import { logger } from "@/utils/logger";
import { usePOSEventsStore } from "@/stores/posEvents";

const log = logger.create("Stock");

export const useStockStore = defineStore("stock", () => {
	// Get event store instance
	const eventsStore = usePOSEventsStore();
	// ========================================================================
	// STATE - Just 2 Maps, that's it!
	// ========================================================================
	const server = ref(new Map()); // item_code -> { qty, warehouse, ts }
	const reserved = ref(new Map()); // item_code -> qty
	const warehouse = ref(null); // Current warehouse
	const refreshing = ref(false); // Loading state

	// Orders server figures by when they were asked for, so a late answer cannot
	// overwrite a newer one. Not reactive: only compared when figures arrive.
	let clock = 0;
	const updatedAt = new Map(); // item_code -> clock

	// ========================================================================
	// GETTERS - Functions that return reactive computed values
	// ========================================================================
	const getDisplayStock = (itemCode) => {
		// Always return the actual calculated stock (can be negative)
		// Display is independent of whether negative stock sales are allowed
		return (server.value.get(itemCode)?.qty || 0) - (reserved.value.get(itemCode) || 0);
	};

	const getStockInfo = (itemCode) => ({
		code: itemCode,
		server: server.value.get(itemCode)?.qty || 0,
		reserved: reserved.value.get(itemCode) || 0,
		display: getDisplayStock(itemCode),
		warehouse: server.value.get(itemCode)?.warehouse || warehouse.value,
	});

	// ========================================================================
	// ACTIONS - Minimal, focused
	// ========================================================================

	// Initialize items from server
	const init = (items) =>
		items?.forEach((item) =>
			server.value.set(item.item_code, {
				qty: item.actual_qty ?? item.stock_qty ?? 0,
				warehouse: item.warehouse || warehouse.value,
				ts: Date.now(),
			})
		);

	// Add each cart line's quantity, in stock units, to a map of item_code -> qty
	const addStockQty = (totals, cartItems) => {
		// Early return for empty or invalid cart
		if (!cartItems || !Array.isArray(cartItems) || cartItems.length === 0) {
			return;
		}

		cartItems.forEach((cartItem) => {
			// Skip items with missing item_code
			if (!cartItem?.item_code) return;

			const quantity = Number(cartItem.quantity) || 0;
			// Skip items with zero or negative quantity
			if (quantity <= 0) return;

			const factor = Number(cartItem.conversion_factor) || 1;
			const itemCode = cartItem.item_code;

			const current = totals.get(itemCode) || 0;
			totals.set(itemCode, current + quantity * factor);
		});
	};

	// Update reservations from cart
	const reserve = (cartItems) => {
		reserved.value.clear();
		addStockQty(reserved.value, cartItems);
	};

	// Apply updates from server or realtime Socket.IO events
	// Called by: POSSale.vue:770 (realtime), various refresh flows
	// Does NOT clear reservations - only updates server stock
	// Pinia reactivity automatically recalculates display stock
	const update = (stockUpdates, at = ++clock) =>
		stockUpdates?.forEach((stockUpdate) => {
			updatedAt.set(stockUpdate.item_code, at);
			server.value.set(stockUpdate.item_code, {
				qty: stockUpdate.actual_qty ?? stockUpdate.stock_qty,
				warehouse: stockUpdate.warehouse || warehouse.value,
				ts: Date.now(),
			});
		});

	// Call before submitting a sale. The returned function, called once the sale is
	// saved, takes the sold units off the local figures so they do not look available
	// again while the refresh is running, or if it fails. Items whose figures already
	// changed during the submit (realtime update) are left alone.
	const trackSale = (cartItems) => {
		const startedAt = ++clock;
		const sold = new Map();
		addStockQty(sold, cartItems);

		return () =>
			update(
				[...sold]
					.filter(
						([itemCode]) =>
							server.value.has(itemCode) && !(updatedAt.get(itemCode) > startedAt)
					)
					.map(([itemCode, qty]) => ({
						item_code: itemCode,
						actual_qty: server.value.get(itemCode).qty - qty,
						warehouse: server.value.get(itemCode).warehouse,
					}))
			);
	};

	// Refresh stock from server (direct API call)
	// Called after invoice submission, manual refresh, or warehouse change
	// Never touches reservations: the cart may be cleared or refilled while fetching
	// This is the fallback when realtime Socket.IO is down
	const refresh = async (itemCodes, targetWarehouse) => {
		if (!targetWarehouse && !warehouse.value) return;

		refreshing.value = true;

		const startedAt = ++clock;

		try {
			const codesToRefresh = itemCodes || Array.from(server.value.keys());
			if (!codesToRefresh.length) return;

			const response = await Promise.race([
				call("pos_next.api.items.get_stock_quantities", {
					item_codes: JSON.stringify(codesToRefresh),
					warehouse: targetWarehouse || warehouse.value,
				}),
				new Promise((_, reject) => setTimeout(reject, 10000)),
			]);

			// Skip items that got newer figures while this request was running
			const stockData = (response?.message || response || []).filter(
				(row) => !(updatedAt.get(row.item_code) > startedAt)
			);
			update(stockData, startedAt);

			// Update IndexedDB and wait for timestamp update
			await offlineWorker.updateStockQuantities(stockData).catch(() => {});

			log.success(`Refreshed ${stockData.length} items`);
		} catch (error) {
			log.error("Refresh failed", error);
		} finally {
			refreshing.value = false;
		}
	};

	// ========================================================================
	// EVENT LISTENERS - React to settings changes
	// ========================================================================

	// Listen to warehouse changes from settings
	eventsStore.on("settings:warehouse-changed", async ({ newWarehouse }) => {
		log.info(`Event received: Warehouse changed to ${newWarehouse}`);

		// Update warehouse
		warehouse.value = newWarehouse;

		// Refresh all stock for new warehouse
		const itemCodes = Array.from(server.value.keys());
		if (itemCodes.length > 0) {
			log.info(`Refreshing ${itemCodes.length} items for new warehouse`);
			await refresh(itemCodes, newWarehouse);
		}
	});

	return {
		// State
		server,
		reserved,
		warehouse,
		refreshing,

		// Getters
		getDisplayStock,
		getStockInfo,

		// Actions
		init,
		reserve,
		update,
		trackSale,
		refresh,
		setWarehouse: (targetWarehouse) => (warehouse.value = targetWarehouse),
		clear: () => reserved.value.clear(),
		reset: () => {
			server.value.clear();
			reserved.value.clear();
		},
	};
});
