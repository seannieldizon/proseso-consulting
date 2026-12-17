/**
 * Amounts are held as whole centavos. Adding pesos as decimals (83,333.33 + ...)
 * can drift by a fraction of a centavo; adding integers cannot.
 */

export type ParsedAmount =
  | { status: "ok"; centavos: number }
  | { status: "missing" | "invalid" | "negative" };

const MULTIPLIERS: Record<string, number> = { "": 1, K: 1_000, M: 1_000_000, B: 1_000_000_000 };

const CURRENCY_PREFIX = /^(?:₱|PHP|P)\s*/i;

/**
 * Either plain digits (250000) or correctly grouped thousands (250,000), then an
 * optional decimal part and an optional K/M/B. "1,00,000" is rejected on purpose:
 * we cannot tell which digit was mistyped.
 */
const AMOUNT_PATTERN = /^(\d+|\d{1,3}(?:,\d{3})+)(\.\d+)?\s*([KMB]?)$/i;

export function parseCapitalAmount(raw: string): ParsedAmount {
  const trimmed = raw.trim();
  if (trimmed === "") return { status: "missing" };

  const { text, isNegative } = stripSignAndCurrency(trimmed);
  const match = AMOUNT_PATTERN.exec(text);
  if (!match) return { status: "invalid" };

  const wholePart = match[1]!.replaceAll(",", "");
  const decimalPart = match[2] ?? "";
  const suffix = (match[3] ?? "").toUpperCase();

  // "1.234" could be a European-style 1,234. Centavos only have two digits.
  if (suffix === "" && decimalPart.length > 3) return { status: "invalid" };

  const centavos = Math.round(Number(wholePart + decimalPart) * MULTIPLIERS[suffix]! * 100);
  if (!Number.isSafeInteger(centavos)) return { status: "invalid" };
  if (isNegative && centavos > 0) return { status: "negative" };
  return { status: "ok", centavos };
}

/** Negative amounts may be written "-PHP 5", "PHP -5" or, in accounting style, "(5)". */
function stripSignAndCurrency(amount: string): { text: string; isNegative: boolean } {
  const bracketed = /^\((.*)\)$/.exec(amount);
  if (bracketed) {
    return { text: bracketed[1]!.trim().replace(CURRENCY_PREFIX, ""), isNegative: true };
  }
  const withoutLeadingMinus = amount.replace(/^-\s*/, "").replace(CURRENCY_PREFIX, "");
  if (amount.startsWith("-")) return { text: withoutLeadingMinus, isNegative: true };
  return {
    text: withoutLeadingMinus.replace(/^-\s*/, ""),
    isNegative: withoutLeadingMinus.startsWith("-"),
  };
}

/** Paid-up as a percentage of subscribed, e.g. "25.0". Null if it cannot be calculated. */
export function calculatePaidUpPercentage(paidUp: ParsedAmount, subscribed: ParsedAmount): string | null {
  if (paidUp.status !== "ok" || subscribed.status !== "ok" || subscribed.centavos === 0) return null;
  // Round to whole tenths of a percent first, so exact halves round up as expected.
  const tenthsOfPercent = Math.round((paidUp.centavos * 1000) / subscribed.centavos);
  return (tenthsOfPercent / 10).toFixed(1);
}

/**
 * Checks 0 <= paid-up <= subscribed <= authorized. Returns every problem found,
 * always in the order below, or an empty list when the amounts are consistent.
 */
export function validateCapital(
  authorized: ParsedAmount,
  subscribed: ParsedAmount,
  paidUp: ParsedAmount,
): string[] {
  const amounts = [authorized, subscribed, paidUp];
  const issues: string[] = [];

  if (amounts.some((amount) => amount.status === "missing")) issues.push("missing capital amount");
  if (amounts.some((amount) => amount.status === "invalid")) issues.push("invalid capital amount");
  if (amounts.some((amount) => amount.status === "negative")) issues.push("negative capital amount");

  if (subscribed.status === "ok") {
    if (subscribed.centavos === 0) issues.push("subscribed capital is zero");
    if (paidUp.status === "ok" && paidUp.centavos > subscribed.centavos) {
      issues.push("paid-up exceeds subscribed");
    }
    if (authorized.status === "ok" && subscribed.centavos > authorized.centavos) {
      issues.push("subscribed exceeds authorized");
    }
  }
  return issues;
}

export function toPesos(amount: ParsedAmount): number | null {
  return amount.status === "ok" ? amount.centavos / 100 : null;
}

export function formatPesos(pesos: number): string {
  const digits = pesos.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `PHP ${digits}`;
}
