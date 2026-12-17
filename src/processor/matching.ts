import { createHash } from "node:crypto";

/** What we use to decide whether two records are the same founder. */
export interface FounderIdentity {
  /** Normalized address, or "" when missing or malformed. */
  email: string;
  /** Normalized "company|contact", or "" when either half is missing. */
  companyAndName: string;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** A basic shape check: something@domain.tld. It does not prove the mailbox exists. */
export function isUsableEmail(email: string): boolean {
  return /^[^\s@,;]+@[^\s@,;.]+(\.[^\s@,;.]+)+$/.test(email);
}

/** Ignores case, accents, punctuation and repeated spaces: "Peña  Corp." -> "pena corp". */
export function normalizeName(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildIdentity(companyName: string, contactName: string, rawEmail: string): FounderIdentity {
  const email = normalizeEmail(rawEmail);
  const company = normalizeName(companyName);
  const contact = normalizeName(contactName);
  return {
    // A placeholder such as "n/a" must not make two different founders match.
    email: isUsableEmail(email) ? email : "",
    companyAndName: company && contact ? `${company}|${contact}` : "",
  };
}

/**
 * Email decides when both records have one. Only when an email is missing do we
 * fall back to company AND contact name together; a shared name alone is never
 * enough, because two founders can have the same name.
 */
export function isSameFounder(a: FounderIdentity, b: FounderIdentity): boolean {
  if (a.email && b.email) return a.email === b.email;
  return a.companyAndName !== "" && a.companyAndName === b.companyAndName;
}

/**
 * Existing IDs look like L-201. New IDs are built from the partner's client ID
 * (K-1001 -> L-K1001) instead of continuing the sequence, so an ID depends only
 * on its own record: it stays the same when rows are added or the cutoff
 * changes, and cannot collide with an L-206 that Proseso assigns by hand.
 */
export function generateLeadId(clientId: string, fallbackKey: string, usedIds: ReadonlySet<string>): string {
  const cleanClientId = clientId.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const preferred = `L-${cleanClientId}`;
  if (cleanClientId && !usedIds.has(preferred)) return preferred;

  // No client ID, or the same one on two different founders: use a short hash.
  const hash = createHash("sha256").update(fallbackKey).digest("hex").slice(0, 8).toUpperCase();
  return `L-X${hash}`;
}
