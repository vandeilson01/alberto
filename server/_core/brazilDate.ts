export function getBrazilDayRange(dateOnly: string): { start: Date; end: Date } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) {
    throw new Error("Data deve estar no formato AAAA-MM-DD.");
  }
  const [year, month, day] = dateOnly.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, day, 3));
  if (
    start.getUTCFullYear() !== year ||
    start.getUTCMonth() !== month - 1 ||
    start.getUTCDate() !== day
  ) {
    throw new Error("Data inválida.");
  }
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}
