import { memberMessage } from "../i18n/server-messages";

/**
 * Calendar dates of the Meal plan. A plan date is a day without a time or
 * time zone, written `YYYY-MM-DD`; it is stored at midnight UTC, the same
 * way a Cooking's `cookedOn` is.
 */

const PLAN_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isPlanDate(value: string): boolean {
  return (
    PLAN_DATE.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) &&
    new Date(`${value}T00:00:00.000Z`).toISOString().startsWith(value)
  );
}

export function planDateToStored(date: string): string {
  if (!isPlanDate(date)) {
    throw new Error(memberMessage("plan.invalidDate"));
  }

  return `${date}T00:00:00.000Z`;
}

export function storedToPlanDate(stored: string): string {
  return stored.slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** The Monday of the week that holds `date`. */
export function weekStart(date: string): string {
  const day = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  return addDays(date, -((day + 6) % 7));
}

/** Today's calendar date in a time zone. */
export function todayInTimeZone(timeZone: string): string {
  let parts: Intl.DateTimeFormatPart[];

  try {
    parts = new Intl.DateTimeFormat("en-US", {
      day: "2-digit",
      month: "2-digit",
      timeZone,
      year: "numeric",
    }).formatToParts(new Date());
  } catch {
    throw new Error(memberMessage("plan.invalidTimeZone"));
  }

  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value;

  return `${value("year")}-${value("month")}-${value("day")}`;
}
