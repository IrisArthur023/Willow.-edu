import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { useAuth } from "../AuthContext";
import { studyApi } from "../services/studyApi";
import { adaptGoogleTasks } from "../features/home/googleTasksAdapter";
import { useGoogleTasks } from "../features/home/useGoogleTasks";
import { eventDayKey, toDateKey } from "../features/planner/dateTime";
import NewTaskSheet from "../features/tasks/NewTaskSheet";
import "./HomeView.css";

function greeting(now) {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function eventStartMinutes(event) {
  if (event.start && String(event.start).includes("T")) {
    const date = new Date(event.start);
    if (!Number.isNaN(date.getTime()))
      return date.getHours() * 60 + date.getMinutes();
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

function formatTimeFromMinutes(minutes) {
  if (minutes == null) return "-";
  return new Date(2020, 0, 1, 0, minutes).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatEventTime(event) {
  const startLabel = formatTimeFromMinutes(eventStartMinutes(event));
  if (event.end && String(event.end).includes("T")) {
    const date = new Date(event.end);
    if (!Number.isNaN(date.getTime())) {
      const endLabel = date.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      });
      return startLabel === "-" ? endLabel : `${startLabel} - ${endLabel}`;
    }
  }
  return startLabel;
}

function taskDayKey(task) {
  const value = String(task.dueAt || "");
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value.slice(0, 10) : toDateKey(date);
}

const WEEK_SAMPLE = [
  [["08:00", "Anatomy lecture", "focus"], ["13:00", "Clinical skills lab", "steady"], ["16:00", "Anatomy revision", "steady"]],
  [["09:00", "Physiology lecture", "focus"], ["14:00", "Study group", "steady"]],
  [["10:00", "Biochemistry tutorial", "focus"], ["18:00", "Gym", "recharge"]],
  [["08:00", "Anatomy practical", "focus"], ["15:00", "Flashcard review", "steady"]],
  [["11:00", "Essay draft", "focus"], ["19:00", "Call home", "recharge"]],
  [["16:00", "Plan next week", "steady"]],
];

function eventLabel(event) { return event.title || event.name || "Study session"; }

function eventEndMinutes(event) {
  if (event.end && String(event.end).includes("T")) {
    const date = new Date(event.end);
    if (!Number.isNaN(date.getTime())) return date.getHours() * 60 + date.getMinutes();
  }
  const range = String(event.timeSlot || "").split("-")[1];
  const match = range?.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!match) return (eventStartMinutes(event) ?? 480) + 60;
  let hour = Number(match[1]);
  if (match[3]?.toLowerCase() === "pm" && hour < 12) hour += 12;
  return hour * 60 + Number(match[2] || 0);
}

function AIPetAvatar() {
  return <img className="home-mascot" src="/gemini-svg.svg" alt="Willow AI companion" />;
}

function AnalogClock({ now }) {
  const hour = (now.getHours() % 12) * 30 + now.getMinutes() / 2;
  const minute = now.getMinutes() * 6;
  return <svg className="home-analog" viewBox="0 0 100 100" role="img" aria-label="Analog clock">
    <circle cx="50" cy="50" r="46" fill="var(--bg)" stroke="var(--border)" strokeWidth="2"/>
    {Array.from({ length: 12 }, (_, i) => <line key={i} x1="50" y1="10" x2="50" y2="15" stroke="var(--muted)" strokeWidth="2" transform={`rotate(${i * 30} 50 50)`}/>)}
    <line x1="50" y1="50" x2="50" y2="28" stroke="var(--text)" strokeWidth="3" strokeLinecap="round" transform={`rotate(${hour} 50 50)`}/>
    <line x1="50" y1="53" x2="50" y2="17" stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round" transform={`rotate(${minute} 50 50)`}/><circle cx="50" cy="50" r="3" fill="var(--accent)"/>
  </svg>;
}

function HomeDashboard() {
  const { user } = useAuth();
  const uid = user?.uid || user?.id;
  const { googleTasks, status: googleStatus, login: loginGoogle } = useGoogleTasks();
  const [tasks, setTasks] = useState([]);
  const [events, setEvents] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [updatingTask, setUpdatingTask] = useState(null);
  const now = useNow();
  const todayKey = toDateKey(now);
  const name = user?.displayName?.split(" ")[0] || user?.username || "there";

  useEffect(() => {
    if (!uid) return;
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

  const todaysEvents = events
    .filter((event) => eventDayKey(event) === todayKey)
    .map((event) => ({ ...event, startMinutes: eventStartMinutes(event) }))
    .sort((a, b) => (a.startMinutes ?? 24 * 60) - (b.startMinutes ?? 24 * 60));
  const timelineEvents = todaysEvents.length ? todaysEvents : WEEK_SAMPLE[0].map(([time, title, type], index) => {
    const [hour, minute] = time.split(":").map(Number);
    const startMinutes = hour * 60 + minute;
    const duration = index === 0 || index === 1 ? 120 : 45;
    return { id: `sample-${index}`, title, type, startMinutes, start: new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute).toISOString(), end: new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute + duration).toISOString() };
  });

  // Google Tasks merge into the app task list (no dedupe: app and Google tasks are distinct sources).
  const adaptedGoogleTasks = useMemo(() => adaptGoogleTasks(googleTasks), [googleTasks]);
  const allTasks = [...tasks, ...adaptedGoogleTasks];

  // To-do list includes completed tasks so their strikethrough state remains visible.
  const todoTasks = allTasks
    .filter((task) => {
      const key = taskDayKey(task);
      return key && key <= todayKey;
    })
    .sort((a, b) => taskDayKey(a).localeCompare(taskDayKey(b)));

  const studiedMinutes = sessions
    .filter(
      (session) => String(session.startedAt || "").slice(0, 10) === todayKey,
    )
    .reduce((sum, session) => sum + (Number(session.minutes) || 0), 0);

  const mm = String(now.getMinutes()).padStart(2, "0");
  const weekDays = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now);
    date.setDate(now.getDate() + index);
    const key = toDateKey(date);
    const dayEvents = events.filter((event) => eventDayKey(event) === key).sort((a, b) => (eventStartMinutes(a) ?? 1440) - (eventStartMinutes(b) ?? 1440));
    return { date, key, events: dayEvents.length ? dayEvents : WEEK_SAMPLE[index] };
  });

  async function toggleTask(task) {
    if (task.source === "google") {
      // Read-only: Google Tasks are synced with the tasks.readonly scope.
      // To upgrade to bidirectional sync, request the write scope
      // (https://www.googleapis.com/auth/tasks) and PATCH
      // tasks/v1/lists/{task.listId}/tasks/{task.rawId} with { status: "completed" | "needsAction" }.
      return;
    }
    if (!uid || updatingTask === task.id) return;
    const done = ["done", "completed"].includes(
      String(task.status || "").toLowerCase(),
    );
    const nextStatus = done ? "not_started" : "done";
    setUpdatingTask(task.id);
    setTasks((current) =>
      current.map((item) =>
        item.id === task.id ? { ...item, status: nextStatus } : item,
      ),
    );
    try {
      const updated = await studyApi.updateTask(uid, task.id, {
        status: nextStatus,
      });
      setTasks((current) =>
        current.map((item) => (item.id === task.id ? updated : item)),
      );
    } catch {
      setTasks((current) =>
        current.map((item) => (item.id === task.id ? task : item)),
      );
    } finally {
      setUpdatingTask(null);
    }
  }

  const nextEvent = timelineEvents.find((event) => (event.startMinutes ?? 0) >= now.getHours() * 60 + now.getMinutes()) || timelineEvents[0];
  const nextTitle = nextEvent ? eventLabel(nextEvent) : "A little space to focus";
  const nextTime = nextEvent ? formatEventTime(nextEvent) : "Your day is open";
  const countdown = nextEvent ? Math.max(0, nextEvent.startMinutes - now.getHours() * 60 - now.getMinutes()) : null;
  const currentDate = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const clockDate = now.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "long" });

  return (
    <div className="grove-ui home-dash">
      <main className="home-wrap">
        <header className="home-intro"><h1 className="home-title">{greeting(now)}, {name}</h1><p>{currentDate}</p></header>
        <div className="home-grid">
          <section className="home-week" aria-label="This week"><h2 className="home-section-title">This week</h2><div className="home-week-list">
            {weekDays.map(({ date, key, events: dayEvents }, index) => <article className="home-week-day" key={key}>
              <div className={`home-day-badge${index === 0 ? " is-current" : ""}`}><span>{date.toLocaleDateString(undefined, { weekday: "short" })}</span><strong>{date.getDate()}</strong></div>
              <div className="home-week-events">{dayEvents.map((event, eventIndex) => {
                const isReal = !Array.isArray(event);
                const time = isReal ? formatTimeFromMinutes(eventStartMinutes(event)) : event[0];
                const label = isReal ? eventLabel(event) : event[1];
                const kind = isReal ? (event.type === "personal" ? "recharge" : "focus") : event[2];
                return <div className="home-week-event" key={event.id || `${label}-${eventIndex}`}><time>{time}</time><i className={`event-dot ${kind}`} /><span>{label}</span></div>;
              })}</div>
            </article>)}
          </div></section>

          <section className="home-today" aria-label="Today"><h2 className="home-section-title">Today</h2>
            <div className="home-timeline"><div className="home-phase-rail"><span className="phase-focus">Focus</span><span className="phase-steady">Steady</span><span className="phase-recharge">Recharge</span><span className="phase-wind">Wind down</span></div>
              <div className="home-hours">{Array.from({ length: 16 }, (_, i) => <span key={i}>{String(i + 7).padStart(2, "0")}:00</span>)}</div>
              <div className="home-schedule"><div className="home-now-marker" style={{ top: `${Math.max(0, Math.min(100, ((now.getHours() * 60 + now.getMinutes() - 420) / 900) * 100))}%` }}><i/></div>
                {timelineEvents.map((event, index) => { const start = event.startMinutes ?? 480; const end = eventEndMinutes(event); const top = Math.max(0, ((start - 420) / 900) * 100); const height = Math.max(7, ((end - start) / 900) * 100); return <article className={`home-event-card${event.id === nextEvent?.id ? " is-next" : ""}`} key={event.id || `${eventLabel(event)}-${index}`} style={{ top: `${top}%`, height: `${height}%` }}><i className="event-ring"/><div><strong>{eventLabel(event)}</strong><span>{formatEventTime(event)}</span></div>{event.id === nextEvent?.id && countdown !== null && <em>in {countdown} min</em>}</article>; })}
                <div className="home-free home-free-long" style={{ top: `${Math.max(20, todaysEvents.length ? ((eventEndMinutes(todaysEvents[0]) - 420) / 900) * 100 : 14)}%`, height: "19%" }}>Free · 3 hr</div>
                <div className="home-free home-free-short" style={{ top: "57%", height: "5%" }}>Free · 1 hr</div><div className="home-free home-free-evening" style={{ top: "70%", height: "27%" }}>Free evening</div>
              </div>
            </div>
          </section>

          <aside className="home-side">
            <section className="home-now-card"><AnalogClock now={now}/><div><span>Now</span><strong>{`${String(now.getHours()).padStart(2,"0")}:${mm}`}</strong><small>{clockDate}</small></div></section>
            <section className="home-next-card"><p>Next up</p><h2>{nextTitle}</h2><span>{nextTime}{countdown !== null ? `, starts in ${countdown} minutes` : ""}</span></section>
            <section className="home-study-summary"><p>{studiedMinutes} minutes studied today</p><Link href="/settings/tracker" className="home-study-link">Log session</Link><button type="button" className="home-new-task" onClick={() => setSheetOpen(true)}>New task</button></section>
            {googleStatus === "idle" && <section className="home-google-connect"><p>Google Tasks</p><button type="button" onClick={() => loginGoogle()}>Connect Google Tasks</button></section>}
            {googleStatus === "loading" && <p className="home-muted" role="status">Loading Google Tasks…</p>}
            {googleStatus === "error" && <p className="home-error" role="alert">Couldn’t load Google Tasks. <button type="button" onClick={() => loginGoogle()}>Retry</button></p>}
            {todoTasks.length > 0 && <section className="home-mini-tasks" aria-label="Tasks due today">{todoTasks.slice(0,2).map(task => { const done = ["done", "completed"].includes(String(task.status || "").toLowerCase()); const isGoogle = task.source === "google"; return <div className={`home-todo-row${done ? " is-done" : ""}`} key={task.id}><button type="button" className="home-check" onClick={() => toggleTask(task)} disabled={updatingTask === task.id} aria-pressed={done} aria-disabled={isGoogle ? true : undefined} title={isGoogle ? "Read-only — connect with write access to sync" : undefined} aria-label={`Toggle ${task.title || task.name}`}/><span>{task.title || task.name}</span>{isGoogle && <span className="home-todo-badge" aria-label="Google Tasks" title="Google Tasks">G</span>}</div>; })}</section>}
            <AIPetAvatar />
          </aside>
        </div>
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
