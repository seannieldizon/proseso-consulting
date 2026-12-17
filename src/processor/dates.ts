/**
 * Dates are handled as "YYYY-MM-DD" strings rather than Date objects. They sort
 * and compare correctly as text, and no time zone can shift them by a day.
 */

export type ParsedDate =
  | { ok: true; date: string; /** Set when the text had two valid readings. */ alternative?: string }
  | { ok: false; reason: string };

function toIsoDate(year: number, month: number, day: number): string | null {
  // Date.UTC rolls 30 February over into March, so check it round-trips.
  const date = new Date(Date.UTC(year, month - 1, day));
  const isRealDate =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return isRealDate ? date.toISOString().slice(0, 10) : null;
}

/** Strict YYYY-MM-DD. Returns null for anything else, including impossible dates. */
export function parseIsoDate(text: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
  return match ? toIsoDate(Number(match[1]), Number(match[2]), Number(match[3])) : null;
}

/**
 * Accepts YYYY-MM-DD and NN/NN/YYYY. A slash date is read day-first when both
 * readings are possible, and the other reading is returned as `alternative` so
 * that the record can be flagged for a person to confirm.
 */
export function parseRegistrationDate(raw: string): ParsedDate {
  const text = raw.trim();
  if (text === "") return { ok: false, reason: "missing registration date" };

  const iso = parseIsoDate(text);
  if (iso) return { ok: true, date: iso };

  const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (slash) {
    const [first, second, year] = [Number(slash[1]), Number(slash[2]), Number(slash[3])];
    const dayFirst = toIsoDate(year, second, first);
    const monthFirst = toIsoDate(year, first, second);

    if (dayFirst && monthFirst && dayFirst !== monthFirst) {
      return { ok: true, date: dayFirst, alternative: monthFirst };
    }
    const onlyReading = dayFirst ?? monthFirst;
    if (onlyReading) return { ok: true, date: onlyReading };
  }

  return { ok: false, reason: `invalid registration date "${text}"` };
}
