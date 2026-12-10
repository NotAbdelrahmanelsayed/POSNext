import { describe, expect, it } from "vitest"
import {
	getShiftHistoryErrorKey,
	isShiftHistoryPermissionError,
} from "../shiftHistoryError"

describe("shiftHistoryError", () => {
	it("detects HTTP 417 and 403 as permission errors", () => {
		expect(isShiftHistoryPermissionError({ status: 417 })).toBe(true)
		expect(isShiftHistoryPermissionError({ httpStatus: 403 })).toBe(true)
		expect(getShiftHistoryErrorKey({ status: 417 })).toBe(
			"Shift history is only available to the store owner",
		)
	})

	it("detects PermissionError exc_type and permission messages", () => {
		expect(
			isShiftHistoryPermissionError({ exc_type: "PermissionError" }),
		).toBe(true)
		expect(
			getShiftHistoryErrorKey({
				messages: ["User does not have doctype access via role permission"],
			}),
		).toBe("Shift history is only available to the store owner")
	})

	it("falls back to generic load failure for non-permission errors", () => {
		expect(isShiftHistoryPermissionError({ status: 500, message: "Server error" })).toBe(false)
		expect(getShiftHistoryErrorKey({ status: 500, message: "Network error" })).toBe(
			"Failed to load shift history",
		)
		expect(getShiftHistoryErrorKey(null)).toBe("Failed to load shift history")
	})
})
