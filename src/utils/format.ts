/** "04 Dec 2026, 10:32" in the user's language. */
export function formatDateTime(value: string, locale: string): string {
  return new Date(value).toLocaleString(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
