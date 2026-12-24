/** Display formatting for the panel: Mexico City time, Spanish, human units. */

const TIME_ZONE = "America/Mexico_City";

const dateTimeFormat = new Intl.DateTimeFormat("es-MX", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return dateTimeFormat
    .format(date)
    .replace(/\./g, "")
    .replace(/\s+/g, " ")
    .replace(" de ", " ")
    .replace(/(\d{4}),? /, "$1, ")
    .replace(/\s?([ap])\s?m$/i, (_, half: string) => ` ${half.toLowerCase()}.m.`);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${Number.isInteger(value) ? value : value.toFixed(1)} ${units[unit]}`;
}

function formatDuration(seconds: number): string {
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export { formatDateTime, formatBytes, formatDuration };
