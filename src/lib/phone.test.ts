import { describe, expect, it } from "vitest";
import { toWhatsAppPhone } from "./phone";

describe("toWhatsAppPhone", () => {
  it.each([
    ["89287 41841", "918928741841"],
    ["+91-89287-41841", "918928741841"],
    ["08928741841", "918928741841"],
    ["123", null],
  ] as const)("normalises %s", (input, expected) => {
    expect(toWhatsAppPhone(input)).toBe(expected);
  });
});
