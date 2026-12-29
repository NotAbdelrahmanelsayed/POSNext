import { describe, it, expect } from "vitest";
import { isBarcodeLike, isScannedCode } from "../barcodeLike";

describe("isBarcodeLike", () => {
	it("accepts digit-only barcodes and IMEIs of length >= 6", () => {
		expect(isBarcodeLike("123456")).toBe(true);
		expect(isBarcodeLike("6221234567890")).toBe(true);
		expect(isBarcodeLike("356938035643809")).toBe(true);
	});

	it("accepts Latin letters, digits, and hyphens of length >= 6", () => {
		expect(isBarcodeLike("ABC-123")).toBe(true);
		expect(isBarcodeLike("SKU-9988-A")).toBe(true);
		expect(isBarcodeLike("abcdef")).toBe(true);
		expect(isBarcodeLike("35999d3d0902X")).toBe(true);
	});

	it("rejects Arabic text", () => {
		expect(isBarcodeLike("سير")).toBe(false);
		expect(isBarcodeLike("سير تكييف")).toBe(false);
		expect(isBarcodeLike("فلاتر123456")).toBe(false);
		expect(isBarcodeLike("١٢٣٤٥٦")).toBe(false);
	});

	it("rejects strings with spaces", () => {
		expect(isBarcodeLike("123 456")).toBe(false);
		expect(isBarcodeLike("oil filter")).toBe(false);
		expect(isBarcodeLike("ABC 12345")).toBe(false);
	});

	it("rejects short strings (length < 6) and empty/non-string values", () => {
		expect(isBarcodeLike("12345")).toBe(false);
		expect(isBarcodeLike("AB-12")).toBe(false);
		expect(isBarcodeLike("")).toBe(false);
		expect(isBarcodeLike("   ")).toBe(false);
		expect(isBarcodeLike(null)).toBe(false);
		expect(isBarcodeLike(undefined)).toBe(false);
	});
});

describe("isScannedCode", () => {
	it("accepts short printable ASCII codes containing a digit", () => {
		expect(isScannedCode("P0751")).toBe(true);
		expect(isScannedCode("AB12")).toBe(true);
	});

	it("accepts barcode-like codes and rejects names or whitespace", () => {
		expect(isScannedCode("ABC-DEF")).toBe(true);
		expect(isScannedCode("samsung")).toBe(false);
		expect(isScannedCode("samsung 12")).toBe(false);
		expect(isScannedCode("شيبسي")).toBe(false);
		expect(isScannedCode("AB\t12")).toBe(false);
	});
});
