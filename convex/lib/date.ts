export function getLocalDateKey(
  timestamp: number,
  timeZone: string,
): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(timestamp);

  const year = parts.find((part) => part.type === "year")?.value ?? "0000";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function getRecentLocalDateKeys(
  timestamp: number,
  timeZone: string,
  days: number,
) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(timestamp);

  const year = Number(parts.find((part) => part.type === "year")?.value ?? "0");
  const month = Number(parts.find((part) => part.type === "month")?.value ?? "1");
  const day = Number(parts.find((part) => part.type === "day")?.value ?? "1");
  const baseDate = new Date(Date.UTC(year, month - 1, day));
  const dateKeys: string[] = [];

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const currentDate = new Date(baseDate);
    currentDate.setUTCDate(baseDate.getUTCDate() - offset);

    const currentYear = currentDate.getUTCFullYear();
    const currentMonth = String(currentDate.getUTCMonth() + 1).padStart(2, "0");
    const currentDay = String(currentDate.getUTCDate()).padStart(2, "0");
    dateKeys.push(`${currentYear}-${currentMonth}-${currentDay}`);
  }

  return dateKeys;
}
