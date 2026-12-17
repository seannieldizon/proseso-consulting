/** "2026-12-01" -> "1 Dec 2026". Read as UTC, so it never shifts by a day. */
export function formatDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Always Manila time, so every colleague sees the same value. */
export function formatTimestamp(isoTimestamp: string): string {
  const formatted = new Date(isoTimestamp).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Manila",
  });
  return `${formatted} (Manila)`;
}

export function formatPesos(pesos: number): string {
  return `₱${pesos.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
