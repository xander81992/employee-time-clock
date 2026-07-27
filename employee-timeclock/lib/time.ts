import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export const APP_TIME_ZONE = process.env.APP_TIME_ZONE || "America/Toronto";

export function dateKey(date: Date) {
  return formatInTimeZone(date, APP_TIME_ZONE, "yyyy-MM-dd");
}

export function dateTimeLabel(date: Date) {
  return formatInTimeZone(date, APP_TIME_ZONE, "yyyy-MM-dd h:mm:ss a");
}

export function dateRangeToUtc(from: string, to: string) {
  const start = fromZonedTime(`${from} 00:00:00`, APP_TIME_ZONE);
  const end = fromZonedTime(`${to} 23:59:59.999`, APP_TIME_ZONE);
  return { start, end };
}
