import { describe, expect, it } from "vitest";
import { v4 as uuidv4, v7 as uuidv7 } from "uuid";
import { getUuidV7Timestamp } from "@/lib/utils";

describe("getUuidV7Timestamp", () => {
  it("extracts the embedded millisecond timestamp from a valid UUIDv7", () => {
    const knownMs = 1733180490123;
    const id = uuidv7({ msecs: knownMs });
    expect(getUuidV7Timestamp(id)).toBe(knownMs);
  });

  it("extracts timestamp from current uuidv7() within expected bounds", () => {
    const before = Date.now();
    const id = uuidv7();
    const after = Date.now();
    const extracted = getUuidV7Timestamp(id);
    expect(extracted).not.toBeNull();
    expect(extracted!).toBeGreaterThanOrEqual(before);
    expect(extracted!).toBeLessThanOrEqual(after);
  });

  it("returns null for UUIDv4 or invalid strings", () => {
    expect(getUuidV7Timestamp(uuidv4())).toBeNull();
    expect(getUuidV7Timestamp("")).toBeNull();
    expect(getUuidV7Timestamp("not-a-uuid")).toBeNull();
    expect(getUuidV7Timestamp("01938a00-0000-4000-8000-000000000000")).toBeNull();
  });
});
