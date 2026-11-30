const pad = value => String(value).padStart(2, '0')

export const toDateKey = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

export function eventDayKey(event) {
  if (!event.start || !String(event.start).includes('T')) return String(event.date || event.start || '').slice(0, 10)
  const date = new Date(event.start)
  if (Number.isNaN(date.getTime())) return String(event.date || '').slice(0, 10)
  return toDateKey(date)
}

export function eventMinutes(event) {
  if (event.start && String(event.start).includes('T')) {
    const date = new Date(event.start)
    if (!Number.isNaN(date.getTime())) return date.getHours() * 60 + date.getMinutes()
  }
  const match = String(event.timeSlot || '').match(/^(\d+):(\d+)\s*(AM|PM)/i)
  if (!match) return 9 * 60
  let hours = Number(match[1]) % 12
  if (match[3].toUpperCase() === 'PM') hours += 12
  return hours * 60 + Number(match[2])
}

export function eventDuration(event) {
  if (event.start && event.end && String(event.start).includes('T') && String(event.end).includes('T')) {
    const minutes = (new Date(event.end) - new Date(event.start)) / 60000
    return Number.isFinite(minutes) && minutes > 0 ? Math.min(minutes, 240) : 60
  }
  return 60
}

export function layoutEvents(events, dayStart = 360, dayEnd = 1320) {
  const ends = []
  const placed = [...events].map(event => ({ ...event, minutes: event.minutes ?? eventMinutes(event), duration: event.duration ?? eventDuration(event) }))
    .sort((a, b) => a.minutes - b.minutes)
    .map(event => {
      const start = Math.max(dayStart, event.minutes)
      const end = Math.min(dayEnd, event.minutes + event.duration)
      if (end <= start) return null
      let lane = ends.findIndex(value => value <= start)
      if (lane < 0) lane = ends.length
      ends[lane] = end
      return { ...event, lane, top: start - dayStart, height: end - start }
    }).filter(Boolean)
  const lanes = Math.max(1, ends.length)
  return { lanes, events: placed.map(event => ({ ...event, leftPercent: event.lane / lanes * 100, widthPercent: 100 / lanes })) }
}

export function timeSlotToIso(dateKey, timeSlot) {
  const parse = text => {
    const match = String(text || '').match(/^(\d+):(\d+)\s*(AM|PM)$/i)
    if (!match) return { hours: 10, minutes: 0 }
    let hours = Number(match[1]) % 12
    if (match[3].toUpperCase() === 'PM') hours += 12
    return { hours, minutes: Number(match[2]) }
  }
  const [year, month, day] = String(dateKey).split('-').map(Number)
  if (![year, month, day].every(Number.isFinite)) throw new Error('Choose a valid date.')
  const [startText, endText] = String(timeSlot || '').split('-').map(part => part.trim())
  const startTime = parse(startText)
  const endTime = endText ? parse(endText) : { hours: (startTime.hours + 1) % 24, minutes: startTime.minutes }
  const start = new Date(year, month - 1, day, startTime.hours, startTime.minutes)
  const end = new Date(year, month - 1, day, endTime.hours, endTime.minutes)
  if (end <= start) end.setDate(end.getDate() + 1)
  return { start: start.toISOString(), end: end.toISOString() }
}
