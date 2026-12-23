import { beforeEach, describe, expect, it, vi } from "vitest"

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

import { toCanvas } from "html-to-image"
import { captureInvoiceElement, measureCaptureBounds } from "@/utils/invoiceImage"

function makeElement({ left, right, scrollWidth, scrollHeight, children = [] }) {
	const element = document.createElement("div")
	element.getBoundingClientRect = () => ({
		left,
		right,
		width: right - left,
		height: scrollHeight,
	})
	Object.defineProperties(element, {
		scrollWidth: { configurable: true, get: () => scrollWidth },
		scrollHeight: { configurable: true, get: () => scrollHeight },
	})
	for (const childRect of children) {
		const child = document.createElement("span")
		child.getBoundingClientRect = () => childRect
		element.appendChild(child)
	}
	return element
}

function makeFrame(width = 420) {
	const frame = document.createElement("iframe")
	frame.style.width = `${width}px`
	Object.defineProperty(frame, "clientWidth", {
		get: () => Number.parseFloat(frame.style.width),
	})
	return frame
}

describe("invoice image capture bounds", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		toCanvas.mockResolvedValue({})
	})

	it("includes a negative left overflow without moving the receipt", async () => {
		const target = makeElement({
			left: 0,
			right: 300,
			scrollWidth: 300,
			scrollHeight: 400,
			children: [
				{ left: -24, right: 300, width: 324, height: 80 },
				{ left: -500, right: 500, width: 0, height: 0 },
			],
		})
		const parent = document.createElement("section")
		parent.appendChild(target)

		await captureInvoiceElement(target, makeFrame())

		expect(target.parentNode).toBe(parent)
		expect(toCanvas).toHaveBeenCalledWith(target, expect.objectContaining({
			width: 324,
			height: 400,
			style: { transform: "translateX(24px)", transformOrigin: "top left" },
		}))
	})

	it("widens the frame for a wide format and measures again", async () => {
		let targetRight = 530
		const target = makeElement({ left: 0, right: 0, scrollWidth: 0, scrollHeight: 500 })
		target.getBoundingClientRect = () => ({ left: 0, right: targetRight, width: targetRight, height: 500 })
		Object.defineProperty(target, "scrollWidth", { get: () => targetRight })
		const frame = makeFrame()
		const measure = target.getBoundingClientRect
		target.getBoundingClientRect = () => {
			if (Number.parseFloat(frame.style.width) > 420) targetRight = 510
			return measure()
		}

		await captureInvoiceElement(target, frame)

		expect(frame.style.width).toBe("530px")
		expect(toCanvas).toHaveBeenCalledWith(target, expect.objectContaining({ width: 510 }))
	})

	it("keeps the frame size when a normal receipt fits", async () => {
		const target = makeElement({ left: 0, right: 300, scrollWidth: 300, scrollHeight: 400 })
		const frame = makeFrame()

		await captureInvoiceElement(target, frame)

		expect(frame.style.width).toBe("420px")
		expect(toCanvas).toHaveBeenCalledWith(target, expect.objectContaining({ width: 300 }))
	})

	it("measures both the target and nonzero descendant bounds", () => {
		expect(
			measureCaptureBounds({
				left: -24,
				right: 300,
				scrollWidth: 350,
				descendants: [{ left: -40, right: 380 }, { left: 0, right: 0 }],
				scrollHeight: 600,
			}),
		).toEqual({ left: -40, top: 0, width: 420, height: 600 })
	})
})
