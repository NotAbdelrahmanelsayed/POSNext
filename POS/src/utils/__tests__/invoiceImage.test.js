import { describe, expect, it } from "vitest"

vi.mock("@/utils/apiWrapper", () => ({ call: vi.fn() }))
vi.mock("@/utils/logger", () => ({ logger: { create: () => ({ warn: vi.fn() }) } }))
vi.mock("@/utils/printInvoice", () => ({
	DEFAULT_PRINT_FORMAT: "POSNext Receipt",
	buildReceiptDocumentHTML: vi.fn(),
	hydrateLocalOnlyInvoice: vi.fn(),
	isLocalOnlyInvoiceName: vi.fn(),
	isRawPrintFormat: vi.fn(),
	resolvePrintSettings: vi.fn(),
}))
vi.mock("html-to-image", () => ({ toCanvas: vi.fn() }))

import { measureCaptureBounds } from "@/utils/invoiceImage"

describe("invoice image capture bounds", () => {
	it("includes content that starts left of the frame", () => {
		expect(
			measureCaptureBounds({ left: -24, right: 396, contentRight: 396, scrollHeight: 600 }),
		).toEqual({ left: -24, top: 0, width: 420, height: 600 })
	})

	it("uses the full content width when it is wider than the frame", () => {
		expect(
			measureCaptureBounds({ left: 0, right: 530, contentRight: 530, scrollHeight: 666 }),
		).toEqual({ left: 0, top: 0, width: 530, height: 666 })
	})

	it("keeps normal content at its measured size", () => {
		expect(
			measureCaptureBounds({ left: 0, right: 300, contentRight: 300, scrollHeight: 400 }),
		).toEqual({ left: 0, top: 0, width: 300, height: 400 })
	})
})
