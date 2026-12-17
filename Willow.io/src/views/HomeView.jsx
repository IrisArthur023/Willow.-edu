import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth } from "../AuthContext";
import { studyApi } from "../services/studyApi";
import { adaptGoogleTasks } from "../features/home/googleTasksAdapter";
import { useGoogleTasks } from "../features/home/useGoogleTasks";
import { eventDayKey, toDateKey } from "../features/planner/dateTime";
import NewTaskSheet from "../features/tasks/NewTaskSheet";
import "./HomeView.css";

const ACTIVE_COURSES = [
  { id: "fullstack", name: "Full-stack", pct: 72, href: "/study?course=fullstack" },
  { id: "backend", name: "Backend", pct: 45, href: "/encyclopedia?q=Backend%20fundamentals" },
  { id: "react", name: "React", pct: 30, href: "/study?course=react" },
];

const DEFAULT_FOCUS_ITEMS = [
  { id: "focus_ch4", title: "Redo Chapter 4 practice questions", dueLabel: "Today" },
  { id: "focus_api", title: "Outline the report's API section", dueLabel: "6 days" },
  { id: "focus_wireframes", title: "Send wireframes for feedback", dueLabel: "Fri" },
];

function buildMonthCells(anchorDate) {
  const year = anchorDate.getFullYear();
  const month = anchorDate.getMonth();
  const first = new Date(year, month, 1);
  const startOffset = (first.getDay() + 6) % 7; // Monday = 0
  const startDate = new Date(year, month, 1 - startOffset);
  return Array.from({ length: 42 }, (_, idx) => {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + idx);
    return {
      date: d,
      key: toDateKey(d),
      inMonth: d.getMonth() === month,
    };
  });
}

const DAY_START = 7 * 60;
const DAY_END = 22 * 60;
const WEEK_START = 7 * 60;
const WEEK_END = 19 * 60;
const WEEK_ROW_HEIGHT = 63;

const POMODORO_MODES = {
  focus: { label: "Focus", seconds: 25 * 60 },
  short: { label: "Short break", seconds: 5 * 60 },
  long: { label: "Long break", seconds: 15 * 60 },
};

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function eventStartMinutes(event) {
  if (event.start && String(event.start).includes("T")) {
    const date = new Date(event.start);
    if (!Number.isNaN(date.getTime())) {
      return date.getHours() * 60 + date.getMinutes();
    }
  }
  const slot = String(event.timeSlot || "").split("-")[0];
  const match = slot.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  const meridiem = match[3]?.toLowerCase();
  if (meridiem === "pm" && hour < 12) hour += 12;
  if (meridiem === "am" && hour === 12) hour = 0;
  return hour * 60 + minute;
}

function eventEndMinutes(event) {
  if (event.end && String(event.end).includes("T")) {
    const date = new Date(event.end);
    if (!Number.isNaN(date.getTime())) {
      return date.getHours() * 60 + date.getMinutes();
    }
  }
  const range = String(event.timeSlot || "").split("-")[1];
  const match = range?.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!match) return (eventStartMinutes(event) ?? 480) + 60;
  let hour = Number(match[1]);
  if (match[3]?.toLowerCase() === "pm" && hour < 12) hour += 12;
  return hour * 60 + Number(match[2] || 0);
}

function taskDayKey(task) {
  const value = String(task.dueAt || "");
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value.slice(0, 10) : toDateKey(date);
}

function taskStartMinutes(task) {
  const value = String(task.dueAt || "");
  if (!value.includes("T")) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.getHours() * 60 + date.getMinutes();
}

function eventLabel(event) {
  return event.title || event.name || "Study session";
}

function formatMinutes(minutes) {
  if (minutes == null) return "-";
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const suffix = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${String(mins).padStart(2, "0")} ${suffix}`;
}

function formatEventTime(event) {
  const start = event.startMinutes ?? eventStartMinutes(event);
  const end = event.endMinutes ?? eventEndMinutes(event);
  if (start == null) return "Time not set";
  return end == null ? formatMinutes(start) : `${formatMinutes(start)} - ${formatMinutes(end)}`;
}

function categoryFor(item) {
  const value = String(item.category || item.type || item.kind || "").toLowerCase();
  if (["focus", "lecture", "lectures", "class", "classes", "exam", "exams"].includes(value)) {
    return "focus";
  }
  if (["recharge", "personal", "gym", "wellness"].includes(value)) return "recharge";
  if (["wind", "wind-down", "break", "rest"].includes(value)) return "wind";
  return "steady";
}

function eventTimestamp(event) {
  if (event.start && String(event.start).includes("T")) {
    const date = new Date(event.start);
    if (!Number.isNaN(date.getTime())) return date.getTime();
  }
  const day = eventDayKey(event);
  const minutes = eventStartMinutes(event);
  if (!day || minutes == null) return null;
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date, 0, minutes).getTime();
}

function startOfWeek(date) {
  const start = new Date(date);
  const day = start.getDay();
  start.setDate(start.getDate() - (day === 0 ? 6 : day - 1));
  start.setHours(0, 0, 0, 0);
  return start;
}

function addDays(date, amount) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function formatClock(date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function formatHourMinute(minutes) {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function Pomodoro() {
  const [mode, setMode] = useState("focus");
  const [secondsLeft, setSecondsLeft] = useState(POMODORO_MODES.focus.seconds);
  const [running, setRunning] = useState(false);
  const [completedFocus, setCompletedFocus] = useState(0);
  const deadlineRef = useRef(null);

  const switchMode = useCallback((nextMode) => {
    setMode(nextMode);
    setSecondsLeft(POMODORO_MODES[nextMode].seconds);
    setRunning(false);
    deadlineRef.current = null;
  }, []);

  function startOrPause() {
    if (running) {
      setRunning(false);
      deadlineRef.current = null;
      return;
    }
    deadlineRef.current = Date.now() + secondsLeft * 1000;
    setRunning(true);
  }

  function resetTimer() {
    setRunning(false);
    deadlineRef.current = null;
    setSecondsLeft(POMODORO_MODES[mode].seconds);
  }

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining === 0) {
        clearInterval(id);
        setRunning(false);
        deadlineRef.current = null;
        if (mode === "focus") {
          const nextCompleted = completedFocus + 1;
          setCompletedFocus(nextCompleted);
          switchMode(nextCompleted === 4 ? "long" : "short");
        } else {
          if (mode === "long") setCompletedFocus(0);
          switchMode("focus");
        }
      }
    }, 250);
    return () => clearInterval(id);
  }, [running, mode, completedFocus, switchMode]);

  const duration = POMODORO_MODES[mode].seconds;
  const progress = secondsLeft / duration;
  const circumference = 2 * Math.PI * 90;
  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const seconds = String(secondsLeft % 60).padStart(2, "0");
  const actionLabel = running ? "Pause" : secondsLeft === duration ? "Start" : "Resume";
  const sessionNumber = Math.min(completedFocus + 1, 4);

  return (
    <section className="home-card home-pomodoro" aria-labelledby="pomodoro-heading">
      <h2 id="pomodoro-heading">Pomodoro</h2>
      <div className="home-pomodoro-modes" aria-label="Pomodoro modes">
        {Object.entries(POMODORO_MODES).map(([key, value]) => (
          <button
            type="button"
            key={key}
            className={mode === key ? "is-active" : ""}
            aria-pressed={mode === key}
            onClick={() => switchMode(key)}
          >
            {value.label} {value.seconds / 60}
          </button>
        ))}
      </div>
      <div className="home-pomodoro-ring">
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <circle className="home-pomodoro-track" cx="100" cy="100" r="90" />
          <circle
            className="home-pomodoro-progress"
            cx="100"
            cy="100"
            r="90"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - progress)}
          />
        </svg>
        <div>
          <span role="timer" aria-live="off">{minutes}:{seconds}</span>
          <small>{POMODORO_MODES[mode].label}</small>
        </div>
      </div>
      <div className="home-pomodoro-sessions" aria-label={`${sessionNumber} of 4 focus sessions`}>
        <div>
          {Array.from({ length: 4 }, (_, index) => (
            <i key={index} className={index < completedFocus ? "is-complete" : ""} aria-hidden="true" />
          ))}
        </div>
        <span>Session {sessionNumber} of 4</span>
      </div>
      <button type="button" className="home-pomodoro-start" onClick={startOrPause}>{actionLabel}</button>
      <button type="button" className="home-pomodoro-reset" onClick={resetTimer}>Reset</button>
    </section>
  );
}

function HomeDashboard() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const uid = user?.uid || user?.id;
  const { googleTasks, status: googleStatus, login: loginGoogle } = useGoogleTasks();
  const [tasks, setTasks] = useState([]);
  const [events, setEvents] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [updatingTask, setUpdatingTask] = useState(null);
  const [askOpen, setAskOpen] = useState(false);
  const [askPrompt, setAskPrompt] = useState("");
  const [askReply, setAskReply] = useState("");
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedDayKey, setSelectedDayKey] = useState(() => toDateKey(new Date()));
  const [checkedStarterFocus, setCheckedStarterFocus] = useState({});
  const [suggestionState, setSuggestionState] = useState("idle"); // idle | built | dismissed
  const [captureText, setCaptureText] = useState("");
  const [captureTarget, setCaptureTarget] = useState("task"); // task | note | research
  const [captureStatus, setCaptureStatus] = useState("");
  const now = useNow();
  const todayKey = toDateKey(now);
  const name = user?.displayName?.split(" ")[0] || user?.username || "Ama";

  useEffect(() => {
    if (!uid) return undefined;
    let active = true;
    Promise.all([
      studyApi.getTasks(uid),
      studyApi.getEvents(uid),
      studyApi.getSessions(uid),
    ])
      .then(([nextTasks, nextEvents, nextSessions]) => {
        if (!active) return;
        setTasks(nextTasks || []);
        setEvents(nextEvents || []);
        setSessions(nextSessions || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [uid]);

  const adaptedGoogleTasks = useMemo(() => adaptGoogleTasks(googleTasks), [googleTasks]);
  const allTasks = useMemo(() => [...tasks, ...adaptedGoogleTasks], [tasks, adaptedGoogleTasks]);
  const todoTasks = useMemo(() => allTasks
    .filter((task) => {
      const key = taskDayKey(task);
      return key && key <= todayKey;
    })
    .sort((a, b) => taskDayKey(a).localeCompare(taskDayKey(b))), [allTasks, todayKey]);

  const scheduleItems = useMemo(() => {
    const realEvents = events
      .filter((event) => eventDayKey(event) === todayKey)
      .map((event) => ({
        ...event,
        source: "event",
        startMinutes: eventStartMinutes(event),
        endMinutes: eventEndMinutes(event),
      }))
      .filter((event) => event.startMinutes >= DAY_START && event.startMinutes < DAY_END);

    const timedTasks = allTasks
      .filter((task) => taskDayKey(task) === todayKey)
      .map((task) => {
        const startMinutes = taskStartMinutes(task);
        return startMinutes == null ? null : {
          ...task,
          source: "task",
          startMinutes,
          endMinutes: startMinutes + 60,
          category: "steady",
        };
      })
      .filter((task) => task && task.startMinutes >= DAY_START && task.startMinutes < DAY_END);

    return [...realEvents, ...timedTasks].sort((a, b) => a.startMinutes - b.startMinutes);
  }, [allTasks, events, todayKey]);

  const nextEvent = useMemo(() => {
    const upcoming = events
      .map((event) => ({ event, timestamp: eventTimestamp(event) }))
      .filter(({ timestamp }) => timestamp != null && timestamp >= now.getTime())
      .sort((a, b) => a.timestamp - b.timestamp)[0]?.event;
    if (upcoming) return upcoming;
    return events
      .filter((event) => eventDayKey(event) === todayKey)
      .sort((a, b) => (eventStartMinutes(a) ?? 1440) - (eventStartMinutes(b) ?? 1440))[0] || null;
  }, [events, now, todayKey]);

  const nextEventTimestamp = nextEvent ? eventTimestamp(nextEvent) : null;
  const nextCountdown = nextEventTimestamp == null
    ? null
    : Math.max(0, Math.ceil((nextEventTimestamp - now.getTime()) / 60000));

  const studiedMinutes = sessions
    .filter((session) => String(session.startedAt || "").slice(0, 10) === todayKey)
    .reduce((sum, session) => sum + (Number(session.minutes) || 0), 0);

  const weekStart = startOfWeek(now);
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(weekStart, index);
    return {
      date,
      key: toDateKey(date),
      isToday: toDateKey(date) === todayKey,
      events: events
        .filter((event) => eventDayKey(event) === toDateKey(date))
        .map((event) => ({
          ...event,
          startMinutes: eventStartMinutes(event),
          endMinutes: eventEndMinutes(event),
          category: categoryFor(event),
        }))
        .filter((event) => event.startMinutes != null)
        .sort((a, b) => a.startMinutes - b.startMinutes),
    };
  });

  const freeRanges = useMemo(() => {
    const ranges = [];
    let cursor = DAY_START;
    scheduleItems.forEach((item) => {
      const start = Math.max(DAY_START, item.startMinutes);
      const end = Math.min(DAY_END, item.endMinutes ?? start + 60);
      if (start > cursor) ranges.push({ start: cursor, end: start });
      cursor = Math.max(cursor, end);
    });
    if (cursor < DAY_END) ranges.push({ start: cursor, end: DAY_END });
    return ranges;
  }, [scheduleItems]);

  async function toggleTask(task) {
    if (task.source === "google") return;
    if (!uid || updatingTask === task.id) return;
    const done = ["done", "completed"].includes(String(task.status || "").toLowerCase());
    const nextStatus = done ? "not_started" : "done";
    setUpdatingTask(task.id);
    setTasks((current) => current.map((item) => item.id === task.id ? { ...item, status: nextStatus } : item));
    try {
      const updated = await studyApi.updateTask(uid, task.id, { status: nextStatus });
      setTasks((current) => current.map((item) => item.id === task.id ? updated : item));
    } catch {
      setTasks((current) => current.map((item) => item.id === task.id ? task : item));
    } finally {
      setUpdatingTask(null);
    }
  }

  function submitAsk(event) {
    event.preventDefault();
    const prompt = askPrompt.trim();
    if (!prompt) return;
    setAskReply(`Willow has your question: “${prompt}”. Open Research to continue with a study answer.`);
    setAskPrompt("");
  }

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const currentDate = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const nowTop = ((currentMinutes - DAY_START) / (DAY_END - DAY_START)) * 900;
  const weekNowMinutes = Math.max(WEEK_START, Math.min(WEEK_END, currentMinutes));

  return (
    <div className="grove-ui home-dash">
      <header className="home-topbar">
        <Link href="/" className="home-brand" aria-label="Willow home">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M7 24C7 13 13 7 25 7c0 12-6 18-18 17Z" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M7 24c5-7 10-11 18-17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <span>Willow</span>
        </Link>
        <div className="home-profile">
          <Link href="/settings/profile" className="home-avatar" aria-label={`Profile for ${name}`}>A</Link>
          <Link href="/settings/profile" className="home-camera" aria-label="Change profile photo">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2Z" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="12" cy="13" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
            </svg>
          </Link>
        </div>
        <nav className="home-topnav" aria-label="Main navigation">
          <Link href="/" aria-current="page">Home</Link>
          <Link href="/calendar">Calendar</Link>
          <Link href="/encyclopedia">Research</Link>
          <Link href="/projects">Projects</Link>
          <Link href="/study">Study</Link>
          <Link href="/settings/profile">Profile</Link>
          <Link href="/settings">Settings</Link>
        </nav>
      </header>

      <main className="home-wrap">
        <header className="home-intro">
          <div>
            <h1 className="home-title">Good morning, Ama</h1>
            <p>{currentDate}</p>
          </div>
          <time className="home-clock" dateTime={now.toISOString()}>{formatClock(now)}</time>
        </header>

        <div className="home-grid">
          <aside className="home-left" aria-label="Focus tools">
            <section className="home-card home-next-card">
              <p>Next up</p>
              <h2>{nextEvent ? eventLabel(nextEvent) : "A little space to focus"}</h2>
              <span>
                {nextEvent ? `${formatEventTime(nextEvent)}${nextCountdown != null ? ` · starts in ${nextCountdown} minutes` : ""}` : "Your schedule is open"}
              </span>
            </section>

            <Pomodoro />

            <section className="home-study-summary">
              <p>{studiedMinutes} minutes studied today</p>
              <Link href="/settings/tracker" className="home-study-link">Log session</Link>
            </section>

            {googleStatus === "idle" && (
              <section className="home-google-connect">
                <p>Google Tasks</p>
                <button type="button" onClick={() => loginGoogle()}>Connect Google Tasks</button>
              </section>
            )}
            {googleStatus === "loading" && <p className="home-muted" role="status">Loading Google Tasks…</p>}
            {googleStatus === "error" && (
              <p className="home-error" role="alert">Couldn’t load Google Tasks. <button type="button" onClick={() => loginGoogle()}>Retry</button></p>
            )}
            {todoTasks.length > 0 && (
              <section className="home-mini-tasks" aria-label="Tasks due today">
                {todoTasks.slice(0, 2).map((task) => {
                  const done = ["done", "completed"].includes(String(task.status || "").toLowerCase());
                  const isGoogle = task.source === "google";
                  return (
                    <div className={`home-todo-row${done ? " is-done" : ""}`} key={task.id}>
                      <button
                        type="button"
                        className="home-check"
                        onClick={() => toggleTask(task)}
                        disabled={updatingTask === task.id}
                        aria-pressed={done}
                        aria-disabled={isGoogle ? true : undefined}
                        title={isGoogle ? "Read-only — connect with write access to sync" : undefined}
                        aria-label={`Toggle ${task.title || task.name}`}
                      />
                      <span>{task.title || task.name}</span>
                      {isGoogle && <span className="home-todo-badge" aria-label="Google Tasks" title="Google Tasks">G</span>}
                    </div>
                  );
                })}
              </section>
            )}

            {(() => {
              const monthAnchor = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
              const monthCells = buildMonthCells(monthAnchor);
              const eventDays = new Set(events.map((ev) => eventDayKey(ev)).filter(Boolean));
              const taskDays = new Set(allTasks.map((t) => taskDayKey(t)).filter(Boolean));
              const selectedDayEvents = events.filter((ev) => eventDayKey(ev) === selectedDayKey);
              const selectedDayTasks = allTasks.filter((t) => taskDayKey(t) === selectedDayKey);
              const selectedLabel = new Date(`${selectedDayKey}T12:00:00`).toLocaleDateString(undefined, {
                weekday: "long",
                day: "numeric",
                month: "long",
              });

              return (
                <section className="home-card home-month-card" aria-label="Monthly calendar">
                  <div className="home-month-head">
                    <h3>{monthAnchor.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h3>
                    <div className="home-month-nav">
                      <button
                        type="button"
                        aria-label="Previous month"
                        onClick={() => setMonthOffset((m) => m - 1)}
                      >
                        <ChevronLeft size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next month"
                        onClick={() => setMonthOffset((m) => m + 1)}
                      >
                        <ChevronRight size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="home-month-weekdays" aria-hidden="true">
                    {["M", "T", "W", "T", "F", "S", "S"].map((day, idx) => (
                      <span key={idx}>{day}</span>
                    ))}
                  </div>
                  <div className="home-month-grid">
                    {monthCells.map((cell) => {
                      const isSelected = cell.key === selectedDayKey;
                      const isTodayCell = cell.key === todayKey;
                      const hasStudy = eventDays.has(cell.key);
                      const hasDeadline = taskDays.has(cell.key);
                      return (
                        <button
                          key={cell.key}
                          type="button"
                          className={`home-month-day${cell.inMonth ? "" : " is-muted"}${isSelected ? " is-selected" : ""}${isTodayCell ? " is-today" : ""}`}
                          onClick={() => setSelectedDayKey(cell.key)}
                          aria-pressed={isSelected}
                        >
                          <span>{cell.date.getDate()}</span>
                          <span className="home-month-dots" aria-hidden="true">
                            {hasStudy && <i className="is-study" />}
                            {hasDeadline && <i className="is-deadline" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="home-month-legend">
                    <span><i className="is-study" aria-hidden="true" /> Study or task</span>
                    <span><i className="is-deadline" aria-hidden="true" /> Deadline</span>
                  </div>
                  <div className="home-month-agenda">
                    <strong>{selectedLabel}</strong>
                    {selectedDayEvents.length === 0 && selectedDayTasks.length === 0 ? (
                      <p>Open study day — no scheduled blocks yet.</p>
                    ) : (
                      <ul>
                        {selectedDayEvents.slice(0, 3).map((ev, i) => (
                          <li key={ev.id || `ev-${i}`}>{eventLabel(ev)}</li>
                        ))}
                        {selectedDayTasks.slice(0, 3).map((t) => (
                          <li key={t.id}>{t.title || t.name}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              );
            })()}
          </aside>

          <section className="home-today" aria-labelledby="today-heading">
            <div className="home-section-heading">
              <h2 id="today-heading" className="home-section-title">Today</h2>
              <a
                href="#new-task"
                className="home-new-task"
                aria-haspopup="dialog"
                onClick={(event) => {
                  event.preventDefault();
                  setSheetOpen(true);
                }}
              >
                New task
              </a>
            </div>
            <div className="home-timeline">
              <div className="home-phase-rail" aria-label="Energy phases">
                <span className="phase-focus">Focus</span>
                <span className="phase-steady">Steady</span>
                <span className="phase-recharge">Recharge</span>
                <span className="phase-wind">Wind down</span>
              </div>
              <div className="home-hours" aria-hidden="true">
                {Array.from({ length: 16 }, (_, index) => (
                  <span key={index}>{String(index + 7).padStart(2, "0")}:00</span>
                ))}
              </div>
              <div className="home-schedule">
                {currentMinutes >= DAY_START && currentMinutes <= DAY_END && (
                  <div className="home-now-marker" style={{ top: `${Math.max(0, Math.min(900, nowTop))}px` }}>
                    <i />
                  </div>
                )}
                {scheduleItems.map((item, index) => {
                  const category = categoryFor(item);
                  const duration = Math.max(48, Math.min(DAY_END, item.endMinutes) - item.startMinutes);
                  const isNext = nextEvent && item.source === "event" && (
                    item.id != null ? item.id === nextEvent.id : eventTimestamp(item) === nextEventTimestamp
                  );
                  const isTask = item.source === "task";
                  const done = isTask && ["done", "completed"].includes(String(item.status || "").toLowerCase());
                  return (
                    <article
                      className={`home-event-card category-${category}${isNext ? " is-next" : ""}${done ? " is-done" : ""}`}
                      key={`${item.source}-${item.id || index}`}
                      style={{ top: `${(item.startMinutes - DAY_START)}px`, height: `${duration}px` }}
                    >
                      {isTask ? (
                        <button
                          type="button"
                          className="home-event-check"
                          onClick={() => toggleTask(item)}
                          disabled={updatingTask === item.id}
                          aria-pressed={done}
                          aria-label={`Toggle ${eventLabel(item)}`}
                        />
                      ) : (
                        <span className="home-event-check" aria-hidden="true" />
                      )}
                      <div>
                        <strong>{eventLabel(item)}</strong>
                        <span>{formatEventTime(item)}</span>
                      </div>
                      {isNext && nextCountdown != null && <em>in {nextCountdown} min</em>}
                    </article>
                  );
                })}
                {freeRanges.map((range) => {
                  const duration = range.end - range.start;
                  const evening = range.start >= 19 * 60;
                  const hours = Math.round(duration / 60);
                  const label = evening ? "Free evening" : duration >= 60 ? `Free · ${hours} hr` : `Free · ${duration} min`;
                  return (
                    <div
                      className="home-free"
                      key={`${range.start}-${range.end}`}
                      style={{ top: `${range.start - DAY_START}px`, height: `${Math.max(48, duration)}px` }}
                    >
                      {label}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <aside className="home-right" aria-label="Week view">
            <h2 className="home-section-title">This week</h2>
            <div className="home-week-panel">
              <div className="home-week-header">
                {weekDays.map(({ date, key, isToday }) => (
                  <div key={key} className={isToday ? "is-today" : ""}>
                    <span>{date.toLocaleDateString(undefined, { weekday: "narrow" })}</span>
                    <strong>{date.getDate()}</strong>
                  </div>
                ))}
              </div>
              <div className="home-week-grid">
                {weekDays.map(({ date, key, isToday, events: dayEvents }) => (
                  <div className={`home-week-column${isToday ? " is-today" : ""}`} key={key}>
                    {dayEvents
                      .filter((event) => event.startMinutes >= WEEK_START && event.startMinutes < WEEK_END)
                      .map((event, index) => {
                        const end = Math.min(WEEK_END, event.endMinutes ?? event.startMinutes + 60);
                        const top = ((event.startMinutes - WEEK_START) / 60) * WEEK_ROW_HEIGHT;
                        const height = Math.max(24, ((end - event.startMinutes) / 60) * WEEK_ROW_HEIGHT);
                        const dayName = date.toLocaleDateString(undefined, { weekday: "long" });
                        return (
                          <div
                            className="home-week-event"
                            key={`${event.id || index}-${event.startMinutes}`}
                            style={{ top: `${top}px`, height: `${height}px` }}
                            role="img"
                            aria-label={`${dayName}, ${formatHourMinute(event.startMinutes)} to ${formatHourMinute(end)}`}
                            title={eventLabel(event)}
                          >
                            <span>{eventLabel(event)}</span>
                          </div>
                        );
                      })}
                    {isToday && currentMinutes >= WEEK_START && currentMinutes <= WEEK_END && (
                      <div className="home-week-now" style={{ top: `${((weekNowMinutes - WEEK_START) / 60) * WEEK_ROW_HEIGHT}px` }}>
                        <i />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="home-calendar-links-row">
              <Link href="/calendar" className="home-calendar-link">Open full calendar</Link>
              <Link href="/projects" className="home-projects-cta">Open projects</Link>
            </div>

            <section className="home-card home-focus-card" aria-label="Focus now">
              <h3>Focus now</h3>
              <ul className="home-focus-list">
                {(todoTasks.length > 0
                  ? todoTasks.slice(0, 3).map((t) => ({
                      id: t.id,
                      title: t.title || t.name,
                      dueLabel: "Today",
                      done: ["done", "completed"].includes(String(t.status || "").toLowerCase()),
                      realTask: t,
                    }))
                  : DEFAULT_FOCUS_ITEMS.map((item) => ({
                      ...item,
                      done: Boolean(checkedStarterFocus[item.id]),
                    }))
                ).map((item) => (
                  <li key={item.id} className={`home-focus-item${item.done ? " is-done" : ""}`}>
                    <label>
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() => {
                          if (item.realTask) {
                            toggleTask(item.realTask);
                          } else {
                            setCheckedStarterFocus((prev) => ({ ...prev, [item.id]: !prev[item.id] }));
                          }
                        }}
                      />
                      <span>{item.title}</span>
                    </label>
                    <small>{item.dueLabel}</small>
                  </li>
                ))}
              </ul>
            </section>

            {suggestionState !== "dismissed" && (
              <section className="home-ai-suggestion" aria-label="AI gentle suggestion">
                <div className="home-ai-head">
                  <span className="home-ai-badge">AI</span>
                  <h3>A gentle suggestion</h3>
                </div>
                {suggestionState === "idle" ? (
                  <>
                    <p>You have a weak area in Chapter 4 and a project deadline in 6 days. Want a combined plan?</p>
                    <div className="home-ai-actions">
                      <button
                        type="button"
                        className="home-ai-primary"
                        onClick={() => setSuggestionState("built")}
                      >
                        Build plan
                      </button>
                      <button
                        type="button"
                        className="home-ai-ghost"
                        onClick={() => setSuggestionState("dismissed")}
                      >
                        Not now
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p>Tonight: 25 min Chapter 4 recall cards, then 45 min API section outline.</p>
                    <div className="home-ai-actions">
                      <Link href="/study" className="home-ai-primary">Start review</Link>
                      <Link href="/projects" className="home-ai-ghost">Open project</Link>
                    </div>
                  </>
                )}
              </section>
            )}

            <section className="home-card home-courses-card" aria-label="Active courses">
              <h3>Active courses</h3>
              <div className="home-courses-grid">
                {ACTIVE_COURSES.map((course) => {
                  const r = 18;
                  const c = 2 * Math.PI * r;
                  const dashOffset = c - (course.pct / 100) * c;
                  return (
                    <Link key={course.id} href={course.href} className="home-course-ring-item">
                      <svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true">
                        <circle cx="23" cy="23" r={r} className="home-ring-track" />
                        <circle
                          cx="23"
                          cy="23"
                          r={r}
                          className="home-ring-fill"
                          strokeDasharray={c}
                          strokeDashoffset={dashOffset}
                        />
                      </svg>
                      <div>
                        <strong>{course.name}</strong>
                        <span>{course.pct}%</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>

            <div className="home-ask-wrap">
              <button type="button" className="home-ask-button" onClick={() => setAskOpen((open) => !open)} aria-expanded={askOpen} aria-label="Ask Willow">
                <img src="/gemini-svg.svg" alt="" />
                <span>Ask Willow</span>
              </button>
              {askOpen && (
                <form className="home-ask-panel" onSubmit={submitAsk}>
                  <label htmlFor="ask-willow">Ask Willow</label>
                  <input id="ask-willow" value={askPrompt} onChange={(event) => setAskPrompt(event.target.value)} placeholder="What should I study next?" />
                  <button type="submit">Ask</button>
                  {askReply && <p role="status">{askReply}</p>}
                </form>
              )}
            </div>
          </aside>
        </div>

        <form
          className="home-capture-bar"
          aria-label="Unified capture bar"
          onSubmit={async (event) => {
            event.preventDefault();
            const text = captureText.trim();
            if (!text) return;
            if (captureTarget === "research") {
              setLocation(`/encyclopedia?q=${encodeURIComponent(text)}`);
              return;
            }
            if (captureTarget === "note") {
              try {
                await studyApi.createNote(uid || "guest", { title: text.slice(0, 60), body: text });
                setCaptureStatus("Saved to Notes.");
              } catch {
                setCaptureStatus("Saved note locally.");
              }
              setCaptureText("");
              return;
            }
            try {
              const created = await studyApi.createTask(uid || "guest", {
                title: text,
                text,
                dueAt: `${todayKey}T17:00:00`,
                status: "not_started",
              });
              setTasks((prev) => [created, ...prev]);
              setCaptureStatus("Added task to Today.");
            } catch {
              setCaptureStatus("Saved task locally.");
            }
            setCaptureText("");
          }}
        >
          <div className="home-capture-modes" role="group" aria-label="Capture destination">
            {[
              { id: "task", label: "Task" },
              { id: "note", label: "Note" },
              { id: "research", label: "Ask Research" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={captureTarget === opt.id ? "is-active" : ""}
                onClick={() => setCaptureTarget(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={captureText}
            onChange={(e) => {
              setCaptureText(e.target.value);
              if (captureStatus) setCaptureStatus("");
            }}
            placeholder="Capture a thought or ask Willow"
            aria-label="Capture a thought or ask Willow"
          />
          <button type="submit" className="home-capture-submit" aria-label="Send capture">
            <ArrowUp size={16} aria-hidden="true" />
          </button>
        </form>
        {captureStatus && <p className="home-capture-status" role="status">{captureStatus}</p>}
      </main>

      <NewTaskSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        uid={uid}
        date={now}
        onCreated={(task) => setTasks((prev) => [task, ...prev])}
      />
    </div>
  );
}

export default function HomeView() {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";
  return (
    <GoogleOAuthProvider clientId={clientId}>
      <HomeDashboard />
    </GoogleOAuthProvider>
  );
}
