import { describe, expect, it } from "vitest";
import {
  calculatePaidUpPercentage,
  parseCapitalAmount,
  validateCapital,
  type ParsedAmount,
} from "../src/processor/capital";

const pesos = (amount: number): ParsedAmount => ({ status: "ok", centavos: amount * 100 });
const missing: ParsedAmount = { status: "missing" };
const invalid: ParsedAmount = { status: "invalid" };
const negative: ParsedAmount = { status: "negative" };

describe("parseCapitalAmount", () => {
  it.each([
    ["₱1,000,000", 1_000_000],
    ["PHP 500,000.00", 500_000],
    ["php500,000", 500_000],
    ["P 2,500", 2_500],
    ["250,000", 250_000],
    ["1000000", 1_000_000],
    ["  PHP 62,500.00  ", 62_500],
    ["1.5M", 1_500_000],
    ["₱500K", 500_000],
    ["2 m", 2_000_000],
    ["0", 0],
  ])("reads %j as %d pesos", (raw, expected) => {
    expect(parseCapitalAmount(raw)).toEqual({ status: "ok", centavos: expected * 100 });
  });

  it("keeps centavos exact", () => {
    expect(parseCapitalAmount("PHP 83,333.33")).toEqual({ status: "ok", centavos: 8_333_333 });
  });

  it.each(["", "   "])("reports %j as missing, not zero", (raw) => {
    expect(parseCapitalAmount(raw)).toEqual({ status: "missing" });
  });

  it.each(["abc", "TBD", "PHP", "1,00,000", "1.234", "1.2.3", "500 thousand", "USD 500", "-abc", "()", "NaN", "1e6"])(
    "rejects %j as invalid",
    (raw) => {
      expect(parseCapitalAmount(raw)).toEqual({ status: "invalid" });
    },
  );

  it.each(["-500", "PHP -1,000", "-₱1,000.00", "(1,000)", "(PHP 1,000)"])("reports %j as negative", (raw) => {
    expect(parseCapitalAmount(raw)).toEqual({ status: "negative" });
  });
});

describe("calculatePaidUpPercentage", () => {
  it.each([
    [250_000, 500_000, "50.0"],
    [83_333.33, 250_000, "33.3"],
    [2, 3, "66.7"],
    [0, 500_000, "0.0"],
    [400_000, 250_000, "160.0"],
  ])("%d of %d is %s", (paidUp, subscribed, expected) => {
    expect(calculatePaidUpPercentage(pesos(paidUp), pesos(subscribed))).toBe(expected);
  });

  it("returns null instead of NaN or Infinity", () => {
    expect(calculatePaidUpPercentage(pesos(100), pesos(0))).toBeNull();
    expect(calculatePaidUpPercentage(pesos(0), pesos(0))).toBeNull();
    expect(calculatePaidUpPercentage(missing, pesos(100))).toBeNull();
    expect(calculatePaidUpPercentage(pesos(100), invalid)).toBeNull();
  });
});

describe("validateCapital (authorized, subscribed, paid-up)", () => {
  it("accepts consistent amounts, including equal ones", () => {
    expect(validateCapital(pesos(1000), pesos(500), pesos(250))).toEqual([]);
    expect(validateCapital(pesos(1000), pesos(1000), pesos(1000))).toEqual([]);
  });

  it.each([
    ["missing capital amount", pesos(1000), pesos(500), missing],
    ["invalid capital amount", invalid, pesos(500), pesos(250)],
    ["negative capital amount", pesos(1000), pesos(500), negative],
    ["subscribed capital is zero", pesos(1000), pesos(0), pesos(0)],
    ["paid-up exceeds subscribed", pesos(1000), pesos(500), pesos(501)],
    ["subscribed exceeds authorized", pesos(1000), pesos(1001), pesos(250)],
  ])("reports %j", (reason, authorized, subscribed, paidUp) => {
    expect(validateCapital(authorized, subscribed, paidUp)).toEqual([reason]);
  });

  it("reports several problems in a fixed order", () => {
    expect(validateCapital(pesos(100), pesos(200), pesos(300))).toEqual([
      "paid-up exceeds subscribed",
      "subscribed exceeds authorized",
    ]);
    expect(validateCapital(missing, negative, invalid)).toEqual([
      "missing capital amount",
      "invalid capital amount",
      "negative capital amount",
    ]);
  });
});
