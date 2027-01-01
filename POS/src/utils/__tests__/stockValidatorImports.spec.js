import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const SRC_ROOT = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../..",
)
const VALIDATOR_FILE = path.join(SRC_ROOT, "utils/stockValidator.js")
const SOURCE_EXTENSIONS = new Set([".js", ".vue"])

function walk(dir) {
	const out = []
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name)
		if (entry.isDirectory()) {
			if (entry.name === "__tests__" || entry.name === "node_modules") continue
			out.push(...walk(full))
			continue
		}
		if (!SOURCE_EXTENSIONS.has(path.extname(entry.name))) continue
		if (/\.(spec|test)\.[^.]+$/.test(entry.name)) continue
		out.push(full)
	}
	return out
}

function exportedNames(source) {
	const names = new Set()
	const patterns = [
		/export\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g,
		/export\s+(?:const|let|var|class)\s+([A-Za-z_$][\w$]*)/g,
	]
	for (const re of patterns) {
		for (const match of source.matchAll(re)) names.add(match[1])
	}
	for (const match of source.matchAll(/export\s*\{([^}]*)\}/g)) {
		for (const part of match[1].split(",")) {
			const name = part
				.trim()
				.split(/\s+as\s+/)
				.pop()
				?.trim()
			if (name) names.add(name)
		}
	}
	if (/export\s+default\s/.test(source)) names.add("default")
	return names
}

function namedImports(target) {
	const results = []
	for (const file of walk(SRC_ROOT)) {
		const content = fs.readFileSync(file, "utf8")
		for (const match of content.matchAll(
			/import\s+([\s\S]*?)\s+from\s+["']([^"']+)["']/g,
		)) {
			if (match[2] !== target) continue
			const braces = match[1].match(/\{([\s\S]*)\}/)
			if (!braces) continue
			for (const part of braces[1].split(",")) {
				const name = part
					.trim()
					.split(/\s+as\s+/)[0]
					?.trim()
				if (name) results.push({ file, name })
			}
		}
	}
	return results
}

describe("stockValidator imports", () => {
	it("only imports names the module really exports", () => {
		const exported = exportedNames(fs.readFileSync(VALIDATOR_FILE, "utf8"))
		const imports = namedImports("@/utils/stockValidator")

		expect(imports.length).toBeGreaterThan(0)

		const missing = imports
			.filter(({ name }) => !exported.has(name))
			.map(
				({ file, name }) => `${path.relative(SRC_ROOT, file)} imports ${name}`,
			)

		expect(missing).toEqual([])
	})
})
