const KNOWN_PLACEHOLDERS = ["founder_first_name", "company_name"];

/** Throws when the template has a placeholder we would otherwise leave in an email. */
export function assertTemplateIsSupported(template: string): void {
  const found = [...template.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!);
  const unknown = found.filter((name) => !KNOWN_PLACEHOLDERS.includes(name));
  if (unknown.length > 0) {
    throw new Error(`welcome_email.txt has unknown placeholder(s): ${[...new Set(unknown)].join(", ")}`);
  }
}

export function getFirstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? "";
}

export function generateWelcomeEmail(template: string, founderName: string, companyName: string): string {
  const values: Record<string, string> = {
    founder_first_name: getFirstName(founderName) || "there",
    // Collapsing whitespace keeps a stray line break out of the Subject line.
    company_name: companyName.trim().replace(/\s+/g, " ") || "your company",
  };
  // One pass with a function: text inside a name is never treated as a
  // placeholder or as a special replacement pattern such as "$&".
  return template.replace(/\{(founder_first_name|company_name)\}/g, (_, name: string) => values[name]!);
}

/** Lead IDs only, so that a founder's name or address never appears in a filename. */
export function getDraftFilename(leadId: string): string {
  return `welcome-${leadId}.txt`;
}

/** Matches only files this tool could have created. Anything else in outbox/ is left alone. */
export function isGeneratedDraftFilename(filename: string): boolean {
  return /^welcome-L-[A-Z0-9]+\.txt$/.test(filename);
}

/** Only a clear "no" counts as permission. Blank or unexpected values are treated as opted out. */
export function mayEmail(emailOptOut: string): boolean {
  return ["no", "n", "false", "0"].includes(emailOptOut.trim().toLowerCase());
}
