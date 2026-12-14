/**
 * Filter POS warehouses to only active, non-group, sellable shop places.
 *
 * Removes:
 * - group warehouses (is_group = 1 / true)
 * - disabled warehouses (disabled = 1 / true)
 * - ERPNext's built-in system warehouses (Finished Goods, Goods In Transit,
 *   Stores, Work In Progress) and Transit-type warehouses
 * - warehouses from a different company (when company is provided)
 */

const SYSTEM_WAREHOUSE_NAMES = new Set([
	"finished goods",
	"goods in transit",
	"stores",
	"work in progress",
]);

function matchesSystemName(raw) {
	if (typeof raw !== "string") return false;
	const trimmed = raw.trim();
	if (!trimmed) return false;
	const lowered = trimmed.toLowerCase();
	if (SYSTEM_WAREHOUSE_NAMES.has(lowered)) return true;

	const sepIdx = trimmed.lastIndexOf(" - ");
	if (sepIdx > 0) {
		const base = trimmed.slice(0, sepIdx).trim().toLowerCase();
		if (SYSTEM_WAREHOUSE_NAMES.has(base)) return true;
	}
	return false;
}

export function isSystemWarehouse(warehouse) {
	if (!warehouse) return false;
	if (typeof warehouse === "string") {
		return matchesSystemName(warehouse);
	}
	if (typeof warehouse !== "object") return false;

	const whType =
		typeof warehouse.warehouse_type === "string"
			? warehouse.warehouse_type.trim().toLowerCase()
			: "";
	if (whType === "transit") return true;

	return (
		matchesSystemName(warehouse.warehouse_name) ||
		matchesSystemName(warehouse.warehouse) ||
		matchesSystemName(warehouse.name)
	);
}

export function filterSellableWarehouses(warehouses, options = {}) {
	if (!Array.isArray(warehouses) || warehouses.length === 0) return [];
	const { company } = options;
	const seen = new Set();
	const result = [];

	for (const entry of warehouses) {
		if (!entry) continue;
		const obj =
			typeof entry === "string"
				? { name: entry, warehouse: entry }
				: entry;

		const name = typeof obj.name === "string" ? obj.name.trim() : "";
		if (!name || seen.has(name)) continue;

		if (obj.is_group === 1 || obj.is_group === true) continue;
		if (obj.disabled === 1 || obj.disabled === true) continue;
		if (company && obj.company && obj.company !== company) continue;
		if (isSystemWarehouse(obj)) continue;

		seen.add(name);
		result.push({
			...obj,
			name,
			warehouse: (obj.warehouse || obj.warehouse_name || name).trim(),
		});
	}

	return result;
}

export function shouldShowWarehouseSelector(warehouses, options = {}) {
	return filterSellableWarehouses(warehouses, options).length > 1;
}
