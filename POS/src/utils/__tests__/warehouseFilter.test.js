import { describe, expect, it } from "vitest";
import {
	filterSellableWarehouses,
	isSystemWarehouse,
	shouldShowWarehouseSelector,
} from "../warehouseFilter";

describe("warehouseFilter", () => {
	const systemWarehouses = [
		{ name: "Finished Goods - نور", warehouse: "Finished Goods" },
		{ name: "Goods In Transit - نور", warehouse: "Goods In Transit", warehouse_type: "Transit" },
		{ name: "Stores - نور", warehouse: "Stores" },
		{ name: "Work In Progress - نور", warehouse: "Work In Progress" },
	];

	const shopPlaces = [
		{ name: "المخزن الرئيسي - نور", warehouse: "المخزن الرئيسي - نور", is_group: 0, disabled: 0 },
		{ name: "فرع الهرم - المحل - نور", warehouse: "فرع الهرم - المحل - نور", is_group: 0, disabled: 0 },
		{ name: "فرع فيصل - المحل - نور", warehouse: "فرع فيصل - المحل - نور", is_group: 0, disabled: 0 },
	];

	it("removes ERPNext default system warehouses and keeps only real shop places", () => {
		const filtered = filterSellableWarehouses([...systemWarehouses, ...shopPlaces]);
		expect(filtered.map((w) => w.name)).toEqual([
			"المخزن الرئيسي - نور",
			"فرع الهرم - المحل - نور",
			"فرع فيصل - المحل - نور",
		]);
	});

	it("removes group, disabled, and Transit-type warehouses", () => {
		const mixed = [
			{ name: "All Warehouses - نور", warehouse: "All Warehouses", is_group: 1, disabled: 0 },
			{ name: "فروع - نور", warehouse: "فروع", is_group: true, disabled: false },
			{ name: "فرع مغلق - نور", warehouse: "فرع مغلق", is_group: 0, disabled: 1 },
			{ name: "نقل بضاعة - نور", warehouse: "نقل بضاعة", warehouse_type: "Transit" },
			shopPlaces[0],
		];

		const filtered = filterSellableWarehouses(mixed);
		expect(filtered.map((w) => w.name)).toEqual(["المخزن الرئيسي - نور"]);
	});

	it("identifies system warehouses with or without company abbreviation suffix", () => {
		expect(isSystemWarehouse("Stores")).toBe(true);
		expect(isSystemWarehouse("Finished Goods - N")).toBe(true);
		expect(isSystemWarehouse({ name: "Work In Progress - نور" })).toBe(true);
		expect(isSystemWarehouse({ name: "بضاعة بالطريق - نور", warehouse_type: "Transit" })).toBe(true);
		expect(isSystemWarehouse({ name: "فرع الهرم - المحل - نور" })).toBe(false);
	});

	it("hides the dropdown when only one sellable place remains", () => {
		expect(shouldShowWarehouseSelector([shopPlaces[0]])).toBe(false);
		expect(shouldShowWarehouseSelector([...systemWarehouses, shopPlaces[0]])).toBe(false);
		expect(shouldShowWarehouseSelector([])).toBe(false);
	});

	it("shows the dropdown when more than one sellable place is available", () => {
		expect(shouldShowWarehouseSelector(shopPlaces)).toBe(true);
		expect(shouldShowWarehouseSelector([...systemWarehouses, shopPlaces[0], shopPlaces[1]])).toBe(true);
	});

	it("filters by company when company option is provided and deduplicates by name", () => {
		const list = [
			{ name: "فرع الهرم - المحل - نور", warehouse: "فرع الهرم - المحل", company: "نور" },
			{ name: "فرع الهرم - المحل - نور", warehouse: "فرع الهرم - المحل", company: "نور" },
			{ name: "فرع آخر - شركة", warehouse: "فرع آخر", company: "شركة أخرى" },
		];
		const filtered = filterSellableWarehouses(list, { company: "نور" });
		expect(filtered.map((w) => w.name)).toEqual(["فرع الهرم - المحل - نور"]);
	});
});
