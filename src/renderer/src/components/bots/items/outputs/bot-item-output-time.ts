// Outputs' times: month, day and minute (`11/30 23:53`, `11月30日 23:53`), and a day heading with its weekday.
const times = new Map<string, Intl.DateTimeFormat>()
const days = new Map<string, Intl.DateTimeFormat>()

export function formatBotItemOutputTime(at: number, locale: string): string {
  let format = times.get(locale)
  if (!format) {
    format = new Intl.DateTimeFormat(locale, {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    })
    times.set(locale, format)
  }
  return format.format(at)
}

export function formatBotItemOutputDay(at: number, locale: string): string {
  let format = days.get(locale)
  if (!format) {
    format = new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', weekday: 'short' })
    days.set(locale, format)
  }
  return format.format(at)
}

export function formatBotItemOutputClock(at: number, locale: string): string {
  return new Date(at).toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  })
}

/** The local day an output's time falls on, for grouping. */
export function botItemOutputDayKey(at: number): string {
  const date = new Date(at)
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}
