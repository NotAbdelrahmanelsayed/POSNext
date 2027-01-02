import { beforeEach, describe, expect, it, vi } from "vitest";
import { limitQuantityText, normaliseQuantityText, parseQuantity } from "../quantity";

const STORAGE_KEY = "pos_next_uom_whole_rules";

beforeEach(() => {
	globalThis.localStorage.clear();
	vi.resetModules();
});

describe("quantity text helpers", () => {
	it("accepts Arabic-Indic digits and both decimal signs", () => {
		expect(normaliseQuantityText("٢٫٥")).toBe("2.5");
		expect(normaliseQuantityText("۱,۲۵")).toBe("1.25");
		expect(parseQuantity("٢٫٥", 3)).toBe(2.5);
	});

	it("respects the site precision without floating point garbage", () => {
		expect(parseQuantity("0.1", 3)).toBe(0.1);
		expect(parseQuantity(0.1 + 0.2, 3)).toBe(0.3);
		expect(parseQuantity("1.2349", 3)).toBe(1.235);
		expect(parseQuantity("1.2349", 2)).toBe(1.23);
	});

	it("refuses scanner and exponent text but keeps plain decimals", () => {
		for (const raw of ["12E2", "0x10", "1e3", "Infinity", "1.2.3"]) {
			expect(Number.isNaN(parseQuantity(raw, 3))).toBe(true);
		}
		expect(parseQuantity("2.", 3)).toBe(2);
		expect(parseQuantity(".5", 3)).toBe(0.5);
		expect(parseQuantity("0.5", 3)).toBe(0.5);
		expect(parseQuantity("-2", 3)).toBe(-2);
		expect(parseQuantity("٢٫٥", 3)).toBe(2.5);
		// A real number is not re-read from its printed text: 1e-7 survives.
		expect(parseQuantity(1e-7, 7)).toBe(1e-7);
	});

	it.each(["1.234E2", "1.234.5"])("preserves and rejects the whole malformed text %s", (raw) => {
		expect(limitQuantityText(raw, 3)).toBe(raw);
		expect(Number.isNaN(parseQuantity(limitQuantityText(raw, 3), 3))).toBe(true);
	});

	it("returns NaN for unfinished or useless text", () => {
		expect(Number.isNaN(parseQuantity("."))).toBe(true);
		expect(Number.isNaN(parseQuantity(""))).toBe(true);
		expect(Number.isNaN(parseQuantity("abc"))).toBe(true);
	});
});

describe("UOM whole-number rules", () => {
	it("reads the whole-unit rule from the item's UOM map", async () => {
		const { uomMustBeWhole: whole } = await import("../quantity");
		expect(whole({ uom: "Nos", uom_whole_map: { Nos: 1, Meter: 0 } })).toBe(true);
		expect(whole({ uom: "Meter", uom_whole_map: { Nos: 1, Meter: 0 } })).toBe(false);
		expect(whole(null)).toBe(false);
	});

	it("treats an unknown unit as whole numbers only", async () => {
		const { uomMustBeWhole: whole } = await import("../quantity");
		expect(whole({ uom: "Meter" })).toBe(true);
		expect(whole({ uom: "Nos" })).toBe(true);
	});

	it("lets a rule learned from the server beat a stale item map", async () => {
		const { rememberUomRules: remember, uomMustBeWhole: whole } = await import("../quantity");
		// An offline-cached item still offers fractions; the server now refuses them.
		remember({ Meter: 1 });
		expect(whole({ uom: "Meter", uom_whole_map: { Meter: 0 } })).toBe(true);
	});

	it("lets a learned rule open fractions the stale item map refused", async () => {
		const { rememberUomRules: remember, uomMustBeWhole: whole } = await import("../quantity");
		remember({ Meter: 0 });
		expect(whole({ uom: "Meter", uom_whole_map: { Meter: 1 } })).toBe(false);
	});

	it("falls back to the item's own map when nothing was learned", async () => {
		const { uomMustBeWhole: whole } = await import("../quantity");
		expect(whole({ uom: "Meter", uom_whole_map: { Meter: 0 } })).toBe(false);
		expect(whole({ uom: "Nos", uom_whole_map: { Nos: 1 } })).toBe(true);
	});

	it("treats a unit with neither a learned rule nor a map as whole", async () => {
		const { uomMustBeWhole: whole } = await import("../quantity");
		expect(whole({ uom: "Meter" })).toBe(true);
	});

	it("uses session memory for an item without a map", async () => {
		const { rememberUomRules: remember, uomMustBeWhole: whole } = await import("../quantity");
		remember({ Meter: 0, Nos: 1 });
		expect(whole({ uom: "Meter" })).toBe(false);
		expect(whole({ uom: "Nos" })).toBe(true);
	});

	it("refuses a fraction on a unit nobody has seen yet", async () => {
		const { uomMustBeWhole: whole } = await import("../quantity");
		expect(whole({ uom: "Box" })).toBe(true);
	});

	it("ignores a rule an older version stored in localStorage", async () => {
		globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify({ Meter: 0 }));
		const { uomMustBeWhole: whole } = await import("../quantity");
		expect(whole({ uom: "Meter" })).toBe(true);
	});

	it("lets a newer server map replace the remembered rule", async () => {
		const { rememberUomRules: remember, uomMustBeWhole: whole } = await import("../quantity");
		remember({ Meter: 0 });
		expect(whole({ uom: "Meter" })).toBe(false);
		remember({ Meter: 1 });
		expect(whole({ uom: "Meter" })).toBe(true);
	});

	it("updates a computed that read an old rule when a newer one arrives", async () => {
		const { rememberUomRules: remember, uomMustBeWhole: whole } = await import("../quantity");
		const { computed, nextTick } = await import("vue");
		remember({ Meter: 0 });
		const allows = computed(() => !whole({ uom: "Meter" }));
		expect(allows.value).toBe(true);

		remember({ Meter: 1 });
		await nextTick();
		expect(allows.value).toBe(false);
	});

	it("updates a computed that read a unit with no rule yet", async () => {
		const { rememberUomRules: remember, uomMustBeWhole: whole } = await import("../quantity");
		const { computed, nextTick } = await import("vue");
		const allows = computed(() => !whole({ uom: "Meter" }));
		expect(allows.value).toBe(false);

		remember({ Meter: 0 });
		await nextTick();
		expect(allows.value).toBe(true);

		remember({ Meter: 1 });
		await nextTick();
		expect(allows.value).toBe(false);
	});

	it("never mistakes a unit name for a prototype member", async () => {
		const { rememberUomRules: remember, uomMustBeWhole: whole } = await import("../quantity");
		expect(whole({ uom: "toString" })).toBe(true);
		expect(whole({ uom: "constructor" })).toBe(true);
		remember({ toString: 0 });
		expect(whole({ uom: "toString" })).toBe(false);
	});

	it("forgets every rule when the page reloads", async () => {
		const { rememberUomRules: remember } = await import("../quantity");
		remember({ Meter: 0 });
		vi.resetModules();
		const reloaded = await import("../quantity");
		expect(reloaded.uomMustBeWhole({ uom: "Meter" })).toBe(true);
	});
});
