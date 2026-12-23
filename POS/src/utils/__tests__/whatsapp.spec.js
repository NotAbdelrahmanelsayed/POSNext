vi.mock("@/utils/translation", () => ({ __: (message) => message }))

import { copyStatementImage, downloadStatementImage } from "@/utils/whatsapp"

const pngResponse = (overrides = {}) => ({
	ok: true,
	headers: { get: () => "image/png" },
	blob: () => Promise.resolve(new Blob(["png"], { type: "image/png" })),
	...overrides,
})

describe("copyStatementImage", () => {
	it("starts the ClipboardItem write before the statement URL resolves", async () => {
		let resolveUrl
		const url = new Promise((resolve) => {
			resolveUrl = resolve
		})
		let itemPayload
		globalThis.ClipboardItem = class {
			constructor(payload) {
				itemPayload = payload
			}
		}
		const write = vi.fn().mockResolvedValue(undefined)
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: { write },
		})
		globalThis.fetch = vi.fn().mockResolvedValue({
			ok: true,
			headers: { get: () => "image/png" },
			blob: () => Promise.resolve(new Blob(["png"], { type: "image/png" })),
		})

		const copied = copyStatementImage(url)

		expect(write).toHaveBeenCalledTimes(1)
		expect(itemPayload["image/png"]).toBeInstanceOf(Promise)
		resolveUrl("/statement.png")
		expect(await copied).toBe(true)
		expect(fetch).toHaveBeenCalledWith("/statement.png")
	})

	it("returns false when image clipboard writing is unavailable", async () => {
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: undefined,
		})
		expect(await copyStatementImage("/statement.png")).toBe(false)
	})

	it("handles a rejected URL promise when clipboard support is missing", async () => {
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: undefined,
		})
		globalThis.fetch = vi.fn()
		await expect(
			copyStatementImage(Promise.reject(new Error("fetch failed"))),
		).resolves.toBe(false)
		expect(fetch).not.toHaveBeenCalled()
	})

	it("returns false when ClipboardItem refuses the promised image", async () => {
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: { write: vi.fn().mockRejectedValue(new Error("unsupported")) },
		})
		globalThis.ClipboardItem = class {
			constructor() {}
		}
		globalThis.fetch = vi.fn().mockResolvedValue(pngResponse())

		await expect(copyStatementImage("/statement.png")).resolves.toBe(false)
	})

	it.each([
		["HTTP error", { ok: false }],
		["non-PNG response", { headers: { get: () => "text/html" } }],
	])("does not copy an invalid %s response", async (_label, overrides) => {
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: { write: vi.fn().mockResolvedValue(undefined) },
		})
		globalThis.ClipboardItem = class {
			constructor() {}
		}
		globalThis.fetch = vi.fn().mockResolvedValue(pngResponse(overrides))

		await expect(copyStatementImage("/statement.png")).resolves.toBe(false)
	})

	it("does not download an HTTP error or non-PNG response", async () => {
		const createObjectURL = vi.fn()
		URL.createObjectURL = createObjectURL
		globalThis.fetch = vi
			.fn()
			.mockResolvedValue(
				pngResponse({ ok: false, headers: { get: () => "text/html" } }),
			)

		await expect(downloadStatementImage("/statement.png")).rejects.toThrow(
			"Could not download the statement image.",
		)
		expect(createObjectURL).not.toHaveBeenCalled()
		createObjectURL.mockRestore()
	})
})
