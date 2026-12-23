import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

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

function makeElement({ left, right, top = 0, scrollHeight, children = [] }) {
	const element = document.createElement("div")
	element.getBoundingClientRect = () => ({
		left,
		top,
		right,
		bottom: top + scrollHeight,
		width: right - left,
		height: scrollHeight,
	})
	Object.defineProperties(element, {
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
	afterEach(() => vi.unstubAllGlobals())

	function stubScaleMatrix() {
		vi.stubGlobal("DOMMatrix", class {
			constructor(transform) {
				const scale = Number.parseFloat(transform.match(/scale\(([^)]+)/)?.[1] || 1)
				this.a = this.d = scale
				this.b = this.c = this.e = this.f = 0
			}
		})
	}

	it.each([
		{ origin: "50% 50%", left: 30, top: 10, dx: -30, dy: -10 },
		{ origin: "0px 0px", left: 0, top: 0, dx: 0, dy: 0 },
	])("preserves a scaled root with origin $origin", async ({ origin, left, top, dx, dy }) => {
		stubScaleMatrix()
		const target = makeElement({ left, right: left + 240, top, scrollHeight: 80 })
		target.style.width = "300px"
		target.style.height = "100px"
		target.style.transform = "scale(0.8)"
		target.style.transformOrigin = origin

		await captureInvoiceElement(target, makeFrame())

		const options = toCanvas.mock.calls[0][1]
		expect(options.style).toMatchObject({
			width: "300px",
			height: "100px",
			minWidth: "300px",
			maxWidth: "300px",
			minHeight: "100px",
			maxHeight: "100px",
			transform: `translate(${dx + 12}px, ${dy + 12}px) scale(0.8)`,
			transformOrigin: origin,
		})
	})

	it("keeps the receipt width while capturing left overflow", async () => {
		const target = makeElement({
			left: 0,
			right: 300,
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
			width: 348,
			height: 424,
			style: expect.objectContaining({
				width: "300px",
				height: "400px",
				boxSizing: "border-box",
				minWidth: "300px",
				maxWidth: "300px",
				margin: "0",
				transform: "translate(36px, 12px)",
			}),
		}))
	})

	it("captures right overflow while keeping the 300px receipt box", async () => {
		const target = makeElement({
			left: 0,
			right: 300,
			scrollHeight: 400,
			children: [{ left: 0, right: 324, width: 324, height: 80 }],
		})

		await captureInvoiceElement(target, makeFrame())

		const options = toCanvas.mock.calls[0][1]
		expect(options.width).toBe(348)
		expect(options.style.width).toBe("300px")
		expect(options.style.transform).toBe("translate(12px, 12px)")
	})

	it("widens the frame for a wide format and measures again", async () => {
		let targetRight = 530
		const target = makeElement({ left: 0, right: 0, scrollHeight: 500 })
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
		expect(toCanvas).toHaveBeenCalledWith(target, expect.objectContaining({ width: 534 }))
	})

	it("keeps the frame size when a normal receipt fits", async () => {
		const target = makeElement({ left: 0, right: 300, scrollHeight: 400 })
		const frame = makeFrame()

		await captureInvoiceElement(target, frame)

		expect(frame.style.width).toBe("420px")
		expect(toCanvas).toHaveBeenCalledWith(target, expect.objectContaining({ width: 324 }))
	})

	it("measures both the target and nonzero descendant bounds", () => {
		expect(
			measureCaptureBounds({
				left: -24,
				top: 0,
				right: 300,
				bottom: 600,
				descendants: [{ left: -40, right: 380, top: 10, bottom: 610 }, { left: 0, right: 0 }],
			}),
		).toEqual({ left: -40, top: 0, width: 420, height: 610 })
	})

	it("offsets the target from its page position and rounds bounds up", async () => {
		const target = makeElement({
			left: 50.25,
			right: 350.25,
			top: 20.25,
			scrollHeight: 200.25,
			children: [{ left: 40.5, right: 350.5, top: 20.25, bottom: 220.5, width: 310, height: 200 }],
		})

		await captureInvoiceElement(target, makeFrame())

		const options = toCanvas.mock.calls[0][1]
		expect(options.width).toBe(334)
		expect(options.height).toBe(225)
		expect(options.style.width).toBe("300px")
		expect(options.style.transform).toBe("translate(21.75px, 12px)")
	})
})
