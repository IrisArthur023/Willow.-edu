import { describe, expect, it } from 'vitest'
import { eventDayKey, eventMinutes, layoutEvents, timeSlotToIso, toDateKey } from './dateTime'

describe('planner date helpers', () => {
  it('formats local date keys and event start times', () => {
    expect(toDateKey(new Date(2025, 0, 2))).toBe('2025-01-02')
    expect(eventMinutes({ timeSlot: '1:30 PM - 2:30 PM' })).toBe(810)
  })
  it('uses local time for ISO event dates', () => {
    const result = timeSlotToIso('2025-01-02', '1:30 PM - 2:30 PM')
    expect(new Date(result.start).getHours()).toBe(13)
    expect(new Date(result.end).getHours()).toBe(14)
  })
  it('derives event day in local timezone', () => {
    const localDate = new Date(2025, 3, 5, 23, 30)
    expect(eventDayKey({ start: localDate.toISOString() })).toBe(toDateKey(localDate))
  })
})

describe('timeline layout', () => {
  it('places overlapping events side by side and reuses free lanes', () => {
    const result = layoutEvents([
      { id: 'a', minutes: 540, duration: 120 },
      { id: 'b', minutes: 600, duration: 60 },
      { id: 'c', minutes: 660, duration: 60 },
    ])
    expect(result.lanes).toBe(2)
    expect(result.events.map(item => item.lane)).toEqual([0, 1, 0])
    expect(result.events[0].widthPercent).toBe(50)
  })
})
