import { addDays, formatISO, parseISO } from "date-fns";

export const utcDate = (date = new Date()) => date.toISOString().slice(0, 10);
export const offsetDate = (date: string, days: number) => formatISO(addDays(parseISO(date), days), { representation: "date" });
export const kickoffTime = (kickoff: string) => new Date(kickoff).toISOString().slice(11, 16);
export const percent = (probability: number) => Math.round(probability * 100);
