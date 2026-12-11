import { describe, expect, it } from "vitest";
import { getAvailableSerials, getAutoSelectedSerial } from "../serialPick";

const serialItem = { has_serial_no: 1, has_batch_no: 0 };
const batchItem = { has_serial_no: 0, has_batch_no: 1 };
const batchAndSerialItem = { has_serial_no: 1, has_batch_no: 1 };

const s1 = { serial_no: "350136201757869", warehouse: "Main" };
const s2 = { serial_no: "350136201757870", warehouse: "Main" };

describe("getAvailableSerials", () => {
	it("excludes serials already in the cart by exact match", () => {
		const cart = [{ serial_no: "350136201757869" }];
		expect(getAvailableSerials([s1, s2], cart)).toEqual([s2]);
	});

	it("handles newline-separated serials in cart lines", () => {
		const cart = [{ serial_no: "350136201757869\n350136201757870" }];
		expect(getAvailableSerials([s1, s2], cart)).toEqual([]);
	});

	it("returns empty array for invalid input", () => {
		expect(getAvailableSerials(null, [])).toEqual([]);
		expect(getAvailableSerials(undefined, [])).toEqual([]);
	});
});

describe("getAutoSelectedSerial", () => {
	it("pre-selects the single available serial when qty is 1", () => {
		expect(
			getAutoSelectedSerial({
				item: serialItem,
				quantity: 1,
				serials: [s1],
				cartItems: [],
			})
		).toEqual(s1);
	});

	it("pre-selects the remaining serial when the other is already in cart", () => {
		expect(
			getAutoSelectedSerial({
				item: serialItem,
				quantity: 1,
				serials: [s1, s2],
				cartItems: [{ serial_no: "350136201757869" }],
			})
		).toEqual(s2);
	});

	it("returns null when two or more serials are available", () => {
		expect(
			getAutoSelectedSerial({
				item: serialItem,
				quantity: 1,
				serials: [s1, s2],
				cartItems: [],
			})
		).toBeNull();
	});

	it("returns null when zero serials are available", () => {
		expect(
			getAutoSelectedSerial({
				item: serialItem,
				quantity: 1,
				serials: [s1],
				cartItems: [{ serial_no: "350136201757869" }],
			})
		).toBeNull();
	});

	it("returns null when wanted quantity is not 1", () => {
		expect(
			getAutoSelectedSerial({
				item: serialItem,
				quantity: 2,
				serials: [s1],
				cartItems: [],
			})
		).toBeNull();
	});

	it("returns null for batch items or combined batch+serial items", () => {
		expect(
			getAutoSelectedSerial({
				item: batchItem,
				quantity: 1,
				serials: [s1],
				cartItems: [],
			})
		).toBeNull();

		expect(
			getAutoSelectedSerial({
				item: batchAndSerialItem,
				quantity: 1,
				serials: [s1],
				cartItems: [],
			})
		).toBeNull();
	});
});
