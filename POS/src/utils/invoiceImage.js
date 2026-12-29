import { call } from "@/utils/apiWrapper"
import { logger } from "@/utils/logger"
import {
	DEFAULT_PRINT_FORMAT,
	buildReceiptDocumentHTML,
	hydrateLocalOnlyInvoice,
	isLocalOnlyInvoiceName,
	isRawPrintFormat,
	resolvePrintSettings,
} from "@/utils/printInvoice"
import { toCanvas } from "html-to-image"

const log = logger.create("InvoiceImage")

const FRAME_WIDTH_PX = 420
const FRAME_LOAD_TIMEOUT_MS = 20000
const CAPTURE_MARGIN_PX = 12

export function measureCaptureBounds({ left, top = 0, right, bottom, descendants }) {
	const captureLeft = Math.min(left, ...descendants.map((rect) => rect.left))
	const captureTop = Math.min(top, ...descendants.map((rect) => rect.top ?? top))
	const captureRight = Math.max(right, ...descendants.map((rect) => rect.right))
	const captureBottom = Math.max(
		bottom ?? top,
		...descendants.map((rect) => rect.bottom ?? rect.top ?? top),
	)
	return {
		left: captureLeft,
		top: captureTop,
		width: Math.ceil(captureRight - captureLeft),
		height: Math.ceil(captureBottom - captureTop),
	}
}

function measureTarget(target) {
	const rect = target.getBoundingClientRect()
	const top = rect.top ?? 0
	const descendants = Array.from(target.querySelectorAll("*"))
		.map((element) => element.getBoundingClientRect())
		.filter((child) => child.width > 0 && child.height > 0)
	return measureCaptureBounds({
		left: rect.left,
		top,
		right: rect.right,
		bottom: rect.bottom ?? top + rect.height,
		descendants,
	})
}

function layoutSize(target, style, dimension) {
	const value = Number.parseFloat(style[dimension])
	if (Number.isFinite(value)) {
		if (style.boxSizing === "border-box") return value
		const sides = dimension === "width" ? ["Left", "Right"] : ["Top", "Bottom"]
		return (
			value +
			sides.reduce(
				(total, side) =>
					total +
					Number.parseFloat(style[`padding${side}`] || 0) +
					Number.parseFloat(style[`border${side}Width`] || 0),
				0,
			)
		)
	}
	return (
		target[dimension === "width" ? "offsetWidth" : "offsetHeight"] ||
		target.getBoundingClientRect()[dimension]
	)
}

function transformedOffset(style, width, height) {
	if (!style.transform || style.transform === "none") return { left: 0, top: 0 }
	const matrix = new DOMMatrix(style.transform)
	const [originX, originY] = style.transformOrigin.split(/\s+/).map((value, index) => {
		if (value.endsWith("%")) return Number.parseFloat(value) / 100 * (index ? height : width)
		return Number.parseFloat(value) || 0
	})
	const corners = [[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => ({
		x: matrix.a * (x - originX) + matrix.c * (y - originY) + matrix.e + originX,
		y: matrix.b * (x - originX) + matrix.d * (y - originY) + matrix.f + originY,
	}))
	return {
		left: Math.min(...corners.map(({ x }) => x)),
		top: Math.min(...corners.map(({ y }) => y)),
	}
}

export async function captureInvoiceElement(target, frame) {
	let bounds = measureTarget(target)
	const frameWidth = frame.clientWidth || Number.parseFloat(frame.style.width)
	if (bounds.width > frameWidth) {
		frame.style.width = `${bounds.width}px`
		bounds = measureTarget(target)
	}
	frame.style.height = `${bounds.height}px`
	bounds = measureTarget(target)
	const targetRect = target.getBoundingClientRect()
	const computed = target.ownerDocument.defaultView.getComputedStyle(target)
	const width = layoutSize(target, computed, "width")
	const height = layoutSize(target, computed, "height")
	const visualOffset = transformedOffset(computed, width, height)
	const layoutLeft = targetRect.left - visualOffset.left
	const layoutTop = (targetRect.top ?? 0) - visualOffset.top
	const transform = computed.transform && computed.transform !== "none"
		? ` ${computed.transform}`
		: ""

	return toCanvas(target, {
		width: bounds.width + CAPTURE_MARGIN_PX * 2,
		height: bounds.height + CAPTURE_MARGIN_PX * 2,
		pixelRatio: 2,
		backgroundColor: "#ffffff",
		style: {
			width: `${width}px`,
			height: `${height}px`,
			boxSizing: "border-box",
			minWidth: `${width}px`,
			maxWidth: `${width}px`,
			minHeight: `${height}px`,
			maxHeight: `${height}px`,
			margin: "0",
			transform: `translate(${layoutLeft - bounds.left + CAPTURE_MARGIN_PX}px, ${layoutTop - bounds.top + CAPTURE_MARGIN_PX}px)${transform}`,
			transformOrigin: computed.transformOrigin || "top left",
		},
	})
}

/**
 * Describe what to render for an invoice: the same /printview page the Print
 * button opens, or the built-in receipt for offline/local-only invoices.
 */
async function resolveInvoiceSource(invoiceData) {
	const invoice = await hydrateLocalOnlyInvoice(invoiceData)

	if (isLocalOnlyInvoiceName(invoice.name)) {
		if (!invoice.items?.length) {
			throw new Error(
				__(
					"This offline receipt is no longer in browser storage. Sync the invoice, then try again from history.",
				),
			)
		}
		return {
			srcdoc: buildReceiptDocumentHTML(invoice),
			selector: ".receipt",
		}
	}

	const doctype = invoice.doctype || "Sales Invoice"
	// Lists like the customer statement omit pos_profile; without it the
	// profile's print format would silently fall back to the default.
	let posProfile = invoice.pos_profile
	if (!posProfile) {
		try {
			posProfile = await call("frappe.client.get_value", {
				doctype,
				filters: { name: invoice.name },
				fieldname: "pos_profile",
			}).then((r) => (r?.message || r)?.pos_profile)
		} catch (err) {
			log.warn("Could not fetch invoice POS Profile:", err)
		}
	}

	const settings = await resolvePrintSettings(
		posProfile,
		invoice.print_format,
		null,
	)
	let format = settings.printFormat
	if (await isRawPrintFormat(format)) format = DEFAULT_PRINT_FORMAT

	const params = new URLSearchParams({
		doctype,
		name: invoice.name,
		format,
		no_letterhead: settings.letterhead ? 0 : 1,
		_lang: "en",
		_t: Date.now(),
	})
	if (settings.letterhead) params.append("letterhead", settings.letterhead)

	return { src: `/printview?${params}`, selector: ".print-format" }
}

function loadFrame({ src, srcdoc }) {
	const frame = document.createElement("iframe")
	frame.setAttribute("aria-hidden", "true")
	frame.tabIndex = -1
	Object.assign(frame.style, {
		position: "fixed",
		left: "-10000px",
		top: "0",
		width: `${FRAME_WIDTH_PX}px`,
		height: "100px",
		border: "0",
		visibility: "hidden",
	})

	const loaded = new Promise((resolve, reject) => {
		const timer = setTimeout(
			() => reject(new Error(__("Timed out loading invoice"))),
			FRAME_LOAD_TIMEOUT_MS,
		)
		frame.onload = () => {
			clearTimeout(timer)
			resolve(frame)
		}
		frame.onerror = () => {
			clearTimeout(timer)
			reject(new Error(__("Failed to load invoice")))
		}
	})

	if (srcdoc !== undefined) frame.srcdoc = srcdoc
	else frame.src = src
	document.body.appendChild(frame)
	return { frame, loaded }
}

async function waitForAssets(doc) {
	const images = Array.from(doc.images).filter((img) => !img.complete)
	await Promise.all([
		doc.fonts?.ready,
		...images.map(
			(img) =>
				new Promise((resolve) => {
					img.onload = resolve
					img.onerror = resolve
				}),
		),
	])
}

/**
 * Render an invoice to an image blob ("image/png" or "image/jpeg").
 */
export async function renderInvoiceImage(invoiceData, type = "image/png") {
	const source = await resolveInvoiceSource(invoiceData)
	const { frame, loaded } = loadFrame(source)
	try {
		await loaded
		const doc = frame.contentDocument
		if (!doc?.body) throw new Error(__("Failed to load invoice"))
		await waitForAssets(doc)

		const target = doc.querySelector(source.selector) || doc.body
		// Frappe's screen styles give .print-format an A4 min-height, a drop
		// shadow and margins. The image size is measured from this node, so
		// strip them on the (throwaway) original rather than the clone.
		Object.assign(target.style, {
			minHeight: "0",
			boxShadow: "none",
			margin: "0",
		})
		const canvas = await captureInvoiceElement(target, frame)
		// Encode here: html-to-image's toBlob ignores `type` and always emits PNG.
		const blob = await new Promise((resolve) =>
			canvas.toBlob(resolve, type, 0.92),
		)
		if (!blob) throw new Error(__("Failed to create invoice image"))
		return blob
	} finally {
		frame.remove()
	}
}

function downloadBlob(blob, filename) {
	const url = URL.createObjectURL(blob)
	const link = document.createElement("a")
	link.href = url
	link.download = filename
	document.body.appendChild(link)
	link.click()
	link.remove()
	setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Copy the invoice image to the clipboard as PNG (the only image type browsers
 * accept there). Falls back to downloading a JPEG when the clipboard is
 * unavailable, e.g. over plain http or when permission is denied.
 * @returns {Promise<{method: "clipboard" | "download"}>}
 */
export async function copyInvoiceImage(invoiceData) {
	if (navigator.clipboard?.write && window.ClipboardItem) {
		// Pass the blob promise straight to ClipboardItem so Safari keeps the
		// user-gesture context across the async render.
		const pngPromise = renderInvoiceImage(invoiceData, "image/png")
		try {
			await navigator.clipboard.write([
				new ClipboardItem({ "image/png": pngPromise }),
			])
			return { method: "clipboard" }
		} catch (err) {
			// A render failure would fail the download too — surface it.
			await pngPromise
			log.warn("Clipboard write failed, downloading instead:", err)
		}
	}

	const jpeg = await renderInvoiceImage(invoiceData, "image/jpeg")
	downloadBlob(jpeg, `${invoiceData.name}.jpg`)
	return { method: "download" }
}
