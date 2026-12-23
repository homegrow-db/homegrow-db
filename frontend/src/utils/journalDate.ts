export function localToday() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function journalWeek(start: string, entry: string) {
  // ISO calendar dates parse at UTC midnight, independent of DST or local timezone.
  const days = (Date.parse(entry) - Date.parse(start)) / 86400000;
  return days >= 0 ? Math.floor(days / 7) + 1 : null;
}

export function displayDate(date: string, locale: string) {
  return new Date(date).toLocaleDateString(locale, { timeZone: "UTC" });
}
