import { describe, expect, it, vi } from "vitest"

vi.hoisted(() => {
	globalThis.__ = (text, args) =>
		args ? text.replace(/\{(\d+)\}/g, (_, index) => args[index]) : text
})

const { parseError } = await import("../errorHandler")

describe("structured stock checkout errors", () => {
	it("shows the item name and quantities without exposing item or warehouse codes", () => {
		const result = parseError({
			exc_type: "ValidationError",
			messages: [
				JSON.stringify({
					errors: [
						{ item_code: "ITEM-001", item_name: "Green Tea", warehouse: "WH-1", available_qty: 1, requested_qty: 3 },
					],
				}),
			],
		})
		expect(result.message).toBe("Insufficient quantity: Green Tea. Available 1 and requested 3")
		expect(result.message).not.toContain("ITEM-001")
		expect(result.message).not.toContain("WH-1")
		expect(result.technicalDetails).toBeNull()
	})

	it("leaves unrelated server errors intact", () => {
		const result = parseError({ exc_type: "ValidationError", messages: ["Customer is disabled"] })
		expect(result.message).toBe("Customer is disabled")
	})
})
