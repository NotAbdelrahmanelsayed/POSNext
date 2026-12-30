import { describe, expect, it } from "vitest";
import { normalizePhoneSearch } from "../../utils/phoneSearch";

describe("normalizePhoneSearch", () => {
  it("normalizes phone punctuation and international 00 prefixes", () => {
    expect(normalizePhoneSearch("+20 (100) 123-4567")).toBe("201001234567");
    expect(normalizePhoneSearch("0020 100 123 4567")).toBe("201001234567");
  });

  it.each(["Studio 54", "alice123@example.com", "CUST-00042"])(
    "leaves non-phone search %s untouched",
    (value) => expect(normalizePhoneSearch(value)).toBe(value),
  );
});
