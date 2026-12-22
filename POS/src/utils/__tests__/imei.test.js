import { describe, expect, it } from "vitest";
import {
	formatSerialNumbers,
	isSerialInCart,
	parseSerialNumbers,
	resolveExactSerialMatch,
} from "@/utils/imei";

describe("parseSerialNumbers", () => {
	it("splits newline- and comma-separated serials, trims, and deduplicates", () => {
		expect(parseSerialNumbers("350136201757869")).toEqual(["350136201757869"]);
		expect(
			parseSerialNumbers(" 350136201757869 \n 350136201757870 \n350136201757869")
		).toEqual(["350136201757869", "350136201757870"]);
		expect(parseSerialNumbers("350136201757869, 350136201757870")).toEqual([
			"350136201757869",
			"350136201757870",
		]);
	});

	it("accepts arrays and handles empty values", () => {
		expect(parseSerialNumbers(["111", { serial_no: "222" }, ""])).toEqual([
			"111",
			"222",
		]);
		expect(parseSerialNumbers("")).toEqual([]);
		expect(parseSerialNumbers(null)).toEqual([]);
		expect(parseSerialNumbers(undefined)).toEqual([]);
	});
});

describe("formatSerialNumbers", () => {
	it("formats single and multiple IMEIs comma-separated", () => {
		expect(formatSerialNumbers("350136201757869")).toBe("350136201757869");
		expect(formatSerialNumbers("350136201757869\n350136201757870")).toBe(
			"350136201757869, 350136201757870"
		);
		expect(formatSerialNumbers("  \n ")).toBe("");
		expect(formatSerialNumbers(null)).toBe("");
	});
});

describe("resolveExactSerialMatch", () => {
	it("matches an exact Active serial from search_by_barcode (item.serial_no)", () => {
		const item = {
			item_code: "PHONE-1",
			has_serial_no: 1,
			serial_no: "350136201757869",
		};
		expect(resolveExactSerialMatch(item, "350136201757869")).toBe(
			"350136201757869"
		);
		expect(resolveExactSerialMatch(item, "  350136201757869  ")).toBe(
			"350136201757869"
		);
	});

	it("matches an exact Active serial from live search (item.raff_imei)", () => {
		const item = {
			item_code: "PHONE-1",
			has_serial_no: 1,
			raff_imei: "350136201757869",
		};
		expect(resolveExactSerialMatch(item, "350136201757869")).toBe(
			"350136201757869"
		);
	});

	it("matches a serial with letters exactly as it is stored", () => {
		const item = { item_code: "PHONE-1", has_serial_no: 1, serial_no: "35999d3d0902X" };
		expect(resolveExactSerialMatch(item, "35999d3d0902X")).toBe("35999d3d0902X");
		expect(resolveExactSerialMatch(item, "35999D3D0902x")).toBeNull();
	});

	it("returns null for partial IMEI prefix, item name, or item barcode", () => {
		const item = {
			item_code: "PHONE-1",
			item_name: "جالاكسي A15",
			barcode: "6221234567890",
			has_serial_no: 1,
			raff_imei: "350136201757869",
		};
		expect(resolveExactSerialMatch(item, "35013620")).toBeNull();
		expect(resolveExactSerialMatch(item, "جالاكسي")).toBeNull();
		expect(resolveExactSerialMatch(item, "6221234567890")).toBeNull();
		expect(resolveExactSerialMatch(item, "")).toBeNull();
	});

	it("returns null for non-serialized or batch-tracked items", () => {
		expect(
			resolveExactSerialMatch(
				{ has_serial_no: 0, serial_no: "350136201757869" },
				"350136201757869"
			)
		).toBeNull();
		expect(
			resolveExactSerialMatch(
				{ has_serial_no: 1, has_batch_no: 1, serial_no: "350136201757869" },
				"350136201757869"
			)
		).toBeNull();
		expect(resolveExactSerialMatch(null, "350136201757869")).toBeNull();
	});
});

describe("isSerialInCart", () => {
	const cart = [
		{ item_code: "CASE-1", has_serial_no: 0 },
		{
			item_code: "PHONE-1",
			has_serial_no: 1,
			serial_no: "350136201757869\n350136201757870",
		},
	];

	it("detects when a serial is already in the cart", () => {
		expect(isSerialInCart(cart, "350136201757869")).toBe(true);
		expect(isSerialInCart(cart, " 350136201757870 ")).toBe(true);
	});

	it("returns false when serial is not in the cart", () => {
		expect(isSerialInCart(cart, "350136201757871")).toBe(false);
		expect(isSerialInCart([], "350136201757869")).toBe(false);
		expect(isSerialInCart(cart, "")).toBe(false);
	});

	it("uses exact identifier matching without normalization", () => {
		const alphaCart = [
			{ item_code: "PHONE-2", has_serial_no: 1, serial_no: "COUNT-TRANSFER-2abb338d" },
		];
		expect(isSerialInCart(alphaCart, "COUNT-TRANSFER-2abb338d")).toBe(true);
		expect(isSerialInCart(alphaCart, "count-transfer-2abb338d")).toBe(false);
		expect(isSerialInCart(alphaCart, "COUNT-TRANSFER")).toBe(false);
	});
});
