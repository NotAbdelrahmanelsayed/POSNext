import { describe, expect, it } from "vitest"
import {
	customerAfterClear,
	getCustomerId,
	isDefaultCustomer,
	resolveDefaultCustomer,
} from "../defaultCustomer"

const WALK_IN = {
	name: "عميل نقدى",
	customer_name: "زبون عابر",
	customer_group: "Individual",
}

const REAL_CUSTOMER = {
	name: "CUST-0001",
	customer_name: "أحمد محمد",
	mobile_no: "01012345678",
}

describe("getCustomerId", () => {
	it("extracts name from customer object or string", () => {
		expect(getCustomerId(WALK_IN)).toBe("عميل نقدى")
		expect(getCustomerId("عميل نقدى")).toBe("عميل نقدى")
		expect(getCustomerId("  عميل نقدى  ")).toBe("عميل نقدى")
		expect(getCustomerId(null)).toBeNull()
		expect(getCustomerId("")).toBeNull()
		expect(getCustomerId({})).toBeNull()
	})
})

describe("isDefaultCustomer", () => {
	it("returns true when cart holds the loaded default customer", () => {
		expect(isDefaultCustomer(WALK_IN, WALK_IN, "عميل نقدى")).toBe(true)
	})

	it("matches by doc name even when customer_name differs from profile customer ID", () => {
		expect(isDefaultCustomer(WALK_IN, null, "عميل نقدى")).toBe(true)
		expect(
			isDefaultCustomer({ name: "عميل نقدى", customer_name: "عميل نقدى" }, WALK_IN, "عميل نقدى"),
		).toBe(true)
	})

	it("returns false for a chosen real customer", () => {
		expect(isDefaultCustomer(REAL_CUSTOMER, WALK_IN, "عميل نقدى")).toBe(false)
		expect(isDefaultCustomer(REAL_CUSTOMER, null, "عميل نقدى")).toBe(false)
	})

	it("returns false when customer is null or no default customer exists", () => {
		expect(isDefaultCustomer(null, WALK_IN, "عميل نقدى")).toBe(false)
		expect(isDefaultCustomer(REAL_CUSTOMER, null, null)).toBe(false)
		expect(isDefaultCustomer(null, null, null)).toBe(false)
	})
})

describe("customerAfterClear", () => {
	it("returns the exact loaded default customer rather than the raw profile ID", () => {
		const next = customerAfterClear(WALK_IN, "عميل نقدى")
		expect(next).toEqual(WALK_IN)
		expect(next.customer_name).toBe("زبون عابر")
		expect(isDefaultCustomer(next, WALK_IN, "عميل نقدى")).toBe(true)
	})

	it("resolves customer_name from cached customers when offline (defaultCustomer not yet fetched)", () => {
		const next = customerAfterClear(null, "عميل نقدى", [REAL_CUSTOMER, WALK_IN])
		expect(next).toEqual(WALK_IN)
		expect(next.customer_name).toBe("زبون عابر")
	})

	it("falls back to profileCustomer stub only when neither defaultCustomer nor cache is available", () => {
		expect(customerAfterClear(null, "عميل نقدى", [])).toEqual({
			name: "عميل نقدى",
			customer_name: "عميل نقدى",
		})
	})

	it("returns null when no default customer is configured", () => {
		expect(customerAfterClear(null, null, [REAL_CUSTOMER])).toBeNull()
	})
})

describe("resolveDefaultCustomer", () => {
	it("enriches a defaultCustomer object missing customer_name from cache", () => {
		expect(
			resolveDefaultCustomer({ name: "عميل نقدى" }, "عميل نقدى", [WALK_IN]),
		).toEqual(WALK_IN)
	})
})
