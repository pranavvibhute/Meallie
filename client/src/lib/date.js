export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export const localDate = (timezone = DEFAULT_TIMEZONE) => new Intl.DateTimeFormat('en-CA', {
  timeZone: timezone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date());

export function zonedInstant(day, time, timezone) {
  const target = Date.parse(day + 'T' + time + ':00Z');
  let guess = target;
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  for (let i = 0; i < 3; i++) {
    const parts = Object.fromEntries(fmt.formatToParts(new Date(guess)).map(p => [p.type, p.value]));
    const actual = Date.parse(parts.year + '-' + parts.month + '-' + parts.day + 'T' + parts.hour + ':' + parts.minute + ':' + parts.second + 'Z');
    guess += target - actual;
  }
  return new Date(guess).toISOString();
}

export const toTime = (instant, timezone) => new Intl.DateTimeFormat('en-GB', {
  timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(new Date(instant));
