import { describe, expect, it, vi } from "vitest";
import fixture from "../../../../../pos_next/pos_next/utils/tests/offline_identity_fixture.json";
import { createSaleIdentity, identityHash, saleFacts, verifySaleIdentity } from "../identity";

describe("offline sale identity", () => {
	it("matches the server fixture with Arabic and 0.1 + 0.2 without crypto.subtle", () => {
		vi.stubGlobal("crypto", { randomUUID: () => fixture.nonce });
		try {
			expect(JSON.stringify([1, saleFacts(fixture.sale), fixture.nonce])).toBe(fixture.text);
			expect(identityHash(fixture.text)).toBe(fixture.offline_id.slice(-20));
			const identity = createSaleIdentity(fixture.sale);
			expect(identity.offline_id).toBe(fixture.offline_id);
			expect(identity.offline_id.length).toBe(57);
			verifySaleIdentity({ ...identity, data: { ...fixture.sale, ...identity } });
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it("refuses changed text, data, or ID before a send or confirmation", () => {
		const identity = createSaleIdentity(fixture.sale);
		const row = { ...identity, data: { ...fixture.sale, ...identity } };
		for (const changed of [
			{ ...row, offline_id: row.offline_id.slice(0, -1) + "0" },
			{ ...row, identity_text: row.identity_text + " " },
			{ ...row, data: { ...row.data, grand_total: 99 } },
			{ ...row, data: { ...row.data, payments: [{ mode_of_payment: "Card", amount: 12.5 }] } },
		]) expect(() => verifySaleIdentity(changed)).toThrow("OFFLINE_IDENTITY_CONFLICT");
	});

	it("gives an edited sale a new ID and keeps its ID on a lost-reply retry", () => {
		const original = createSaleIdentity(fixture.sale, fixture.nonce);
		const edited = { ...fixture.sale, grand_total: 13 };
		const newNonce = "87654321-1234-4123-8123-123456789abc";
		const first = createSaleIdentity(edited, newNonce);
		expect(first.offline_id).not.toBe(original.offline_id);
		expect(createSaleIdentity(edited, newNonce)).toEqual(first);
	});
});
