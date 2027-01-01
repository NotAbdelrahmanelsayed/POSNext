import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function readArabicCsv() {
	let dir = process.cwd();
	for (let depth = 0; depth < 4; depth += 1) {
		const candidate = path.join(dir, "pos_next/translations/ar.csv");
		if (existsSync(candidate)) return readFileSync(candidate, "utf8");
		dir = path.dirname(dir);
	}
	throw new Error("ar.csv not found");
}

const csv = readArabicCsv();

describe("quantity pad Arabic strings", () => {
	it.each([
		["Quarter", "ربع"],
		["Half", "نصف"],
		["Three quarters", "ثلاثة أرباع"],
		["This item is sold in whole numbers only", "هذا الصنف يُباع بالعدد الكامل"],
	])("translates %s", (english, arabic) => {
		expect(csv).toContain(`"${english}","${arabic}",""`);
	});
});
