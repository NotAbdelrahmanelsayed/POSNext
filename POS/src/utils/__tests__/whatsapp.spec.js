vi.mock("@/utils/translation", () => ({ __: (message) => message }))

import { copyStatementImage } from "@/utils/whatsapp"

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
})
