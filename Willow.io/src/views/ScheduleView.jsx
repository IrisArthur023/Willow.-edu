import React, { useState, useEffect, useMemo } from 'react'
import { Link } from 'wouter'
import { useAuth } from '../AuthContext'
import { studyApi } from '../services/studyApi'
import {
  ArrowLeft,
  Home,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  Calendar,
  X,
  Trash2,
  Clock,
  Inbox,
  AlignLeft,
} from 'lucide-react'
import './ScheduleView.css'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const TIME_SLOTS = [
  '8:00 AM - 9:00 AM',
  '9:00 AM - 10:00 AM',
  '10:00 AM - 11:00 AM',
  '11:00 AM - 12:00 PM',
  '12:00 PM - 1:00 PM',
  '1:00 PM - 2:00 PM',
  '2:00 PM - 3:00 PM',
  '3:00 PM - 4:00 PM',
  '4:00 PM - 5:00 PM',
  '5:00 PM - 6:00 PM',
  '6:00 PM - 7:00 PM',
  '7:00 PM - 8:00 PM',
]

const pad = (n) => String(n).padStart(2, '0')
const toDateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

function timeSlotToIso(dateStr, timeSlotStr) {
  try {
    const parts = (timeSlotStr || '').split('-').map(s => s.trim())
    const parseTime = (t) => {
      const match = t.match(/^(\d+):(\d+)\s*(AM|PM)$/i)
      if (!match) return { hours: 10, minutes: 0 }
      let h = parseInt(match[1], 10)
      const m = parseInt(match[2], 10)
      const isPM = match[3].toUpperCase() === 'PM'
      if (isPM && h !== 12) h += 12
      if (!isPM && h === 12) h = 0
      return { hours: h, minutes: m }
    }
    const startT = parseTime(parts[0])
    const endT = parts[1] ? parseTime(parts[1]) : { hours: (startT.hours + 1) % 24, minutes: startT.minutes }

    const start = `${dateStr}T${pad(startT.hours)}:${pad(startT.minutes)}:00.000Z`
    const end = `${dateStr}T${pad(endT.hours)}:${pad(endT.minutes)}:00.000Z`
    return { start, end }
  } catch {
    return {
      start: `${dateStr}T10:00:00.000Z`,
      end: `${dateStr}T11:00:00.000Z`,
    }
  }
}

export default function ScheduleView() {
  const { user } = useAuth()
  const uid = user?.uid || user?.id

  // Navigated Date
  const [currentDate, setCurrentDate] = useState(() => new Date())
  const today = useMemo(() => new Date(), [])

  // View Mode: 'day' | 'week' | 'month' (default is 'month' as in the reference image)
  const [viewMode, setViewMode] = useState('month')

  // Search filter
  const [searchQuery, setSearchQuery] = useState('')

  // Real events from studyApi (ZERO demo data)
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)

  // Modal State
  const [modalOpen, setModalOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState(null)
  const [formData, setFormData] = useState({
    title: '',
    date: toDateKey(new Date()),
    day: 'Monday',
    timeSlot: '9:00 AM - 10:00 AM',
    type: 'class',
    notes: '',
  })

  // Fetch online & offline events for active user
  useEffect(() => {
    if (!uid) {
      setLoading(false)
      return
    }
    let active = true
    studyApi.getEvents(uid)
      .then((fetched) => {
        if (!active) return
        setEvents(fetched || [])
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [uid])

  // Navigation handlers
  function handlePrev() {
    setCurrentDate((prev) => {
      const next = new Date(prev)
      if (viewMode === 'month') {
        next.setMonth(next.getMonth() - 1)
      } else if (viewMode === 'week') {
        next.setDate(next.getDate() - 7)
      } else {
        next.setDate(next.getDate() - 1)
      }
      return next
    })
  }

  function handleNext() {
    setCurrentDate((prev) => {
      const next = new Date(prev)
      if (viewMode === 'month') {
        next.setMonth(next.getMonth() + 1)
      } else if (viewMode === 'week') {
        next.setDate(next.getDate() + 7)
      } else {
        next.setDate(next.getDate() + 1)
      }
      return next
    })
  }

  function handleToday() {
    setCurrentDate(new Date())
  }

  // Header Title
  const headerTitle = useMemo(() => {
    return currentDate.toLocaleDateString(undefined, {
      month: 'long',
      year: 'numeric',
    })
  }, [currentDate])

  // Compute 35 or 42 Days for the Month Grid
  const monthCells = useMemo(() => {
    const year = currentDate.getFullYear()
    const month = currentDate.getMonth()

    const firstDayIndex = new Date(year, month, 1).getDay() // 0 = Sun
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const daysInPrevMonth = new Date(year, month, 0).getDate()

    const cells = []

    // Previous month filler days
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i
      const d = new Date(year, month - 1, dayNum)
      cells.push({
        date: d,
        dateString: toDateKey(d),
        dayNumber: dayNum,
        dayName: DAY_NAMES[d.getDay()],
        isCurrentMonth: false,
        isToday: toDateKey(d) === toDateKey(today),
      })
    }

    // Current month days
    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const d = new Date(year, month, dayNum)
      cells.push({
        date: d,
        dateString: toDateKey(d),
        dayNumber: dayNum,
        dayName: DAY_NAMES[d.getDay()],
        isCurrentMonth: true,
        isToday: toDateKey(d) === toDateKey(today),
      })
    }

    // Next month filler days to complete row grid (35 or 42)
    const totalCells = cells.length > 35 ? 42 : 35
    const remaining = totalCells - cells.length
    for (let dayNum = 1; dayNum <= remaining; dayNum++) {
      const d = new Date(year, month + 1, dayNum)
      cells.push({
        date: d,
        dateString: toDateKey(d),
        dayNumber: dayNum,
        dayName: DAY_NAMES[d.getDay()],
        isCurrentMonth: false,
        isToday: toDateKey(d) === toDateKey(today),
      })
    }

    return cells
  }, [currentDate, today])

  // Compute 7 days for Week View
  const weekCells = useMemo(() => {
    const start = new Date(currentDate)
    const day = start.getDay()
    start.setDate(start.getDate() - day)
    start.setHours(0, 0, 0, 0)

    const list = []
    for (let i = 0; i < 7; i++) {
      const d = new Date(start)
      d.setDate(start.getDate() + i)
      list.push({
        date: d,
        dateString: toDateKey(d),
        dayNumber: d.getDate(),
        dayName: DAY_NAMES[d.getDay()],
        abbr: WEEKDAYS[d.getDay()],
        isToday: toDateKey(d) === toDateKey(today),
      })
    }
    return list
  }, [currentDate, today])

  // Match events to a date string or day name
  function getEventsForCell(dateStr, dayName) {
    return events.filter((ev) => {
      if (searchQuery.trim() && !ev.title?.toLowerCase().includes(searchQuery.toLowerCase())) {
        return false
      }
      if (ev.date && ev.date === dateStr) return true
      if (ev.start && ev.start.startsWith(dateStr)) return true
      if (ev.day && ev.day.toLowerCase() === dayName.toLowerCase()) return true
      return false
    })
  }

  // Open modal to create event
  function openCreateModal(dateStr = toDateKey(currentDate), dayName = 'Monday') {
    setEditingEvent(null)
    setFormData({
      title: '',
      date: dateStr,
      day: dayName,
      timeSlot: '9:00 AM - 10:00 AM',
      type: 'class',
      notes: '',
    })
    setModalOpen(true)
  }

  // Open modal to edit existing event
  function openEditModal(event) {
    setEditingEvent(event)
    setFormData({
      title: event.title || '',
      date: event.date || (event.start ? event.start.slice(0, 10) : toDateKey(currentDate)),
      day: event.day || 'Monday',
      timeSlot: event.timeSlot || '9:00 AM - 10:00 AM',
      type: event.type || 'class',
      notes: event.notes || '',
    })
    setModalOpen(true)
  }

  // Save Event
  async function handleSaveEvent(e) {
    e.preventDefault()
    if (!formData.title.trim()) return

    const { start, end } = timeSlotToIso(formData.date, formData.timeSlot)

    const payload = {
      title: formData.title.trim(),
      date: formData.date,
      day: formData.day,
      timeSlot: formData.timeSlot,
      type: formData.type,
      notes: formData.notes.trim() || null,
      start,
      end,
    }

    if (editingEvent?.id) {
      try {
        const updated = await studyApi.updateEvent(uid, editingEvent.id, payload)
        setEvents((prev) => prev.map((ev) => (ev.id === editingEvent.id ? { ...ev, ...payload, ...updated } : ev)))
      } catch {
        setEvents((prev) => prev.map((ev) => (ev.id === editingEvent.id ? { ...ev, ...payload } : ev)))
      }
    } else {
      try {
        const created = await studyApi.createEvent(uid, payload)
        setEvents((prev) => [...prev, created])
      } catch {
        const local = { ...payload, id: `evt_${Date.now()}` }
        setEvents((prev) => [...prev, local])
      }
    }

    setModalOpen(false)
    setEditingEvent(null)
  }

  // Delete Event
  async function handleDeleteEvent(id) {
    try {
      await studyApi.deleteEvent(uid, id)
      setEvents((prev) => prev.filter((ev) => ev.id !== id))
    } catch {
      setEvents((prev) => prev.filter((ev) => ev.id !== id))
    }
    if (editingEvent?.id === id) {
      setModalOpen(false)
      setEditingEvent(null)
    }
  }

  return (
    <div className="cal-apple-workspace" role="main" aria-label="Apple Style Calendar">
      {/* ── 1. Top iPadOS / macOS Style Navigation Bar ── */}
      <header className="cal-apple-navbar">
        <div className="cal-apple-nav-left">
          {/* Back to Home Button */}
          <Link href="/" className="cal-apple-back-home" title="Back to Home directory">
            <span>   
              <svg className="w-mark" xmlns="http://www.w3.org/2000/svg" viewBox="124 190 490 356" aria-label="Willow">
          <defs>
            <path id="slab-a2" d="M188 210 L331 407 C340 420 344 436 340 452 C338 459 335 465 331 470 L301 520 Q298 526 294 520 L160 326 C150 312 144 298 146 282 C148 268 154 258 162 248 Z" />
          </defs>
          <g fill="currentColor">
            <use href="#slab-a2" /><use href="#slab-a2" x="169" />
            <path d="M546 210 L585 262 C594 274 594 296 585 308 L548 365 Q546 368 544 365 L506 310 C497 297 497 275 507 262 Z" />
          </g>
        </svg>
        </span>
          </Link>

          {/* Action Icons matching image */}
          <div className="cal-apple-nav-icons">
            <button
              type="button"
              className="cal-apple-icon-btn neutral"
              onClick={() => setViewMode(prev => prev === 'month' ? 'week' : 'month')}
              title="Toggle View"
            >
              <Calendar size={17} />
            </button>
            <button type="button" className="cal-apple-icon-btn neutral" title="Inbox / Notifications">
              <Inbox size={17} />
            </button>
            <button type="button" className="cal-apple-icon-btn neutral" title="List View">
              <AlignLeft size={17} />
            </button>
            <button
              type="button"
              className="cal-apple-icon-btn"
              onClick={() => openCreateModal()}
              title="Add New Event"
            >
              <Plus size={19} />
            </button>
          </div>
        </div>

        {/* Center Segmented View Selector: [ Day | Week | Month | Year ] */}
        <div className="cal-segmented-control" role="tablist" aria-label="Calendar view modes">
          <button
            type="button"
            className={`cal-segmented-tab ${viewMode === 'day' ? 'active' : ''}`}
            onClick={() => setViewMode('day')}
          >
            Day
          </button>
          <button
            type="button"
            className={`cal-segmented-tab ${viewMode === 'week' ? 'active' : ''}`}
            onClick={() => setViewMode('week')}
          >
            Week
          </button>
          <button
            type="button"
            className={`cal-segmented-tab ${viewMode === 'month' ? 'active' : ''}`}
            onClick={() => setViewMode('month')}
          >
            Month
          </button>
        </div>

        {/* Right Search & Today Button */}
        <div className="cal-apple-nav-right">
          <div className="cal-apple-search-wrap">
            <Search size={14} />
            <input
              type="text"
              placeholder="Search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <X
                size={13}
                style={{ cursor: 'pointer' }}
                onClick={() => setSearchQuery('')}
              />
            )}
          </div>

          <button
            type="button"
            className="cal-today-action-btn"
            onClick={handleToday}
            title="Go to Today"
          >
            Today
          </button>
        </div>
      </header>

      {/* ── 2. Month Title Row ── */}
      <div className="cal-apple-title-bar">
        <div className="cal-apple-title-group">
          <h1 className="cal-apple-title">{headerTitle}</h1>
          <div className="cal-apple-nav-arrows">
            <button
              type="button"
              className="cal-apple-arrow-btn"
              onClick={handlePrev}
              title="Previous"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="cal-apple-arrow-btn"
              onClick={handleNext}
              title="Next"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <button
          type="button"
          className="cal-apple-quick-add"
          onClick={() => openCreateModal()}
        >
          <Plus size={14} />
          <span>New Event</span>
        </button>
      </div>

      {/* ── 3. Weekday Row (Sun, Mon, Tue, Wed, Thu, Fri, Sat) ── */}
      <div className="cal-weekday-header-row">
        {WEEKDAYS.map((day) => (
          <div key={day} className="cal-weekday-header-cell">
            {day}
          </div>
        ))}
      </div>

      {/* ── 4. Main Month Grid View (Exact match to reference UI) ── */}
      {viewMode === 'month' && (
        <div className="cal-month-grid">
          {monthCells.map((cell, idx) => {
            const cellEvents = getEventsForCell(cell.dateString, cell.dayName)

            return (
              <div
                key={`${cell.dateString}_${idx}`}
                className={`cal-day-cell ${cell.isCurrentMonth ? '' : 'other-month'}`}
                onClick={() => openCreateModal(cell.dateString, cell.dayName)}
              >
                <div className="cal-day-cell-header">
                  <span className={`cal-day-cell-num ${cell.isToday ? 'today' : ''}`}>
                    {cell.dayNumber}
                  </span>
                </div>

                <div className="cal-cell-events-list">
                  {cellEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className={`cal-event-pill type-${ev.type || 'class'}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        openEditModal(ev)
                      }}
                      title={`${ev.title} (${ev.timeSlot || 'All day'})`}
                    >
                      {ev.title}
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ── 5. Week View (When toggled to 'Week') ── */}
      {viewMode === 'week' && (
        <div className="cal-week-view-wrapper">
          {TIME_SLOTS.map((slot) => (
            <div key={slot} className="cal-week-hour-row">
              <div className="cal-week-hour-label">{slot.split(' - ')[0]}</div>
              {weekCells.map((col) => {
                const colEvents = events.filter((e) => {
                  const matchDate = e.date === col.dateString || (e.start && e.start.startsWith(col.dateString))
                  const matchDay = e.day === col.dayName
                  const matchSlot = e.timeSlot === slot
                  return (matchDate || matchDay) && matchSlot
                })

                return (
                  <div
                    key={`${col.dateString}_${slot}`}
                    className="cal-week-slot-cell"
                    onClick={() => openCreateModal(col.dateString, col.dayName)}
                  >
                    {colEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className={`cal-event-pill type-${ev.type || 'class'}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          openEditModal(ev)
                        }}
                      >
                        {ev.title}
                      </div>
                    ))}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}

      {/* ── 6. Day View (When toggled to 'Day') ── */}
      {viewMode === 'day' && (
        <div className="cal-week-view-wrapper">
          {TIME_SLOTS.map((slot) => {
            const dayStr = toDateKey(currentDate)
            const dayName = DAY_NAMES[currentDate.getDay()]
            const slotEvents = events.filter((e) => {
              const matchDate = e.date === dayStr || (e.start && e.start.startsWith(dayStr))
              const matchDay = e.day === dayName
              const matchSlot = e.timeSlot === slot
              return (matchDate || matchDay) && matchSlot
            })

            return (
              <div key={slot} className="cal-week-hour-row" style={{ gridTemplateColumns: '100px 1fr' }}>
                <div className="cal-week-hour-label">{slot}</div>
                <div
                  className="cal-week-slot-cell"
                  onClick={() => openCreateModal(dayStr, dayName)}
                >
                  {slotEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className={`cal-event-pill type-${ev.type || 'class'}`}
                      style={{ padding: '6px 10px', fontSize: '0.8rem', marginBottom: 4 }}
                      onClick={(e) => {
                        e.stopPropagation()
                        openEditModal(ev)
                      }}
                    >
                      <strong>{ev.title}</strong>
                      {ev.notes && <span style={{ marginLeft: 6, opacity: 0.8 }}>({ev.notes})</span>}
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ── 7. Apple Style Create / Edit Modal ── */}
      {modalOpen && (
        <div
          className="cal-apple-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setModalOpen(false)
              setEditingEvent(null)
            }
          }}
        >
          <form className="cal-apple-modal" onSubmit={handleSaveEvent}>
            <div className="cal-apple-modal-header">
              <h3>{editingEvent ? 'Edit Event' : 'New Event'}</h3>
              <button
                type="button"
                className="cal-apple-icon-btn neutral"
                onClick={() => {
                  setModalOpen(false)
                  setEditingEvent(null)
                }}
              >
                <X size={16} />
              </button>
            </div>

            <label className="cal-apple-form-field">
              Title
              <input
                required
                autoFocus
                placeholder="Event Title"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              />
            </label>

            <div className="cal-apple-form-row">
              <label className="cal-apple-form-field">
                Date
                <input
                  type="date"
                  value={formData.date}
                  onChange={(e) => {
                    const nextDate = e.target.value
                    const parsed = new Date(nextDate + 'T00:00:00')
                    setFormData({
                      ...formData,
                      date: nextDate,
                      day: !isNaN(parsed.getTime()) ? DAY_NAMES[parsed.getDay()] : formData.day,
                    })
                  }}
                />
              </label>

              <label className="cal-apple-form-field">
                Category
                <select
                  value={formData.type}
                  onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                >
                  <option value="class">Class / Lecture</option>
                  <option value="study">Study Session</option>
                  <option value="meeting">Meeting</option>
                  <option value="break">Holiday / Break</option>
                </select>
              </label>
            </div>

            <label className="cal-apple-form-field">
              Time Slot
              <select
                value={formData.timeSlot}
                onChange={(e) => setFormData({ ...formData, timeSlot: e.target.value })}
              >
                {TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </label>

            <label className="cal-apple-form-field">
              Notes
              <textarea
                rows={3}
                placeholder="Additional details..."
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              />
            </label>

            <div className="cal-apple-modal-footer">
              {editingEvent && (
                <button
                  type="button"
                  className="cal-apple-btn-del"
                  onClick={() => handleDeleteEvent(editingEvent.id)}
                >
                  Delete Event
                </button>
              )}
              <button
                type="button"
                className="cal-apple-btn-cancel"
                onClick={() => {
                  setModalOpen(false)
                  setEditingEvent(null)
                }}
              >
                Cancel
              </button>
              <button type="submit" className="cal-apple-btn-save">
                {editingEvent ? 'Save' : 'Add'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
