import { addDays, formatISO, parseISO } from "date-fns";

export const utcDate = (date = new Date()) => date.toISOString().slice(0, 10);
export const offsetDate = (date: string, days: number) => formatISO(addDays(parseISO(date), days), { representation: "date" });
export const kickoffTime = (kickoff: string) => new Date(kickoff).toISOString().slice(11, 16);
export const percent = (probability: number) => Math.round(probability * 100);

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.valueOf()) && utcDate(date) === value;
}
