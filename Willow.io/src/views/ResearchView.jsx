import { useState, useEffect, useRef } from "react";
import { useAuth } from "../AuthContext";
import {
  Clock,
  ChevronRight,
  Volume2,
  Plus,
  ArrowUp,
  Lightbulb,
  ListOrdered,
  ListChecks,
  GraduationCap,
  GitCompare,
} from "lucide-react";
import { useVoice } from "../services/useVoice";
import VoiceButton from "../components/VoiceButton";
import ReadAloudPlayer from "../components/ReadAloudPlayer";
import { studyApi } from "../services/studyApi";
import "./ResearchView.css";

// Starter prompts shown under the composer on the home state
const STARTERS = [
  { label: "Explain", icon: Lightbulb, prompt: "Explain " },
  {
    label: "Summarize",
    icon: ListChecks,
    prompt: "Summarize the key points of ",
  },
  {
    label: "Exam prep",
    icon: GraduationCap,
    prompt: "What are the most likely exam questions on ",
  },
  { label: "Compare", icon: GitCompare, prompt: "Compare and contrast " },
];

export default function ResearchView() {
  const { user } = useAuth();
  const [topic, setTopic] = useState("");
  const [depth, setDepth] = useState("summary"); // 'summary' | 'steps'
  const [menuOpen, setMenuOpen] = useState(false);
  const [status, setStatus] = useState("idle"); // 'idle' | 'loading' | 'done' | 'error'
  const [result, setResult] = useState(null);
  const [resultTopic, setResultTopic] = useState("");
  const [remaining, setRemaining] = useState(null);
  const [error, setError] = useState("");
  const [history, setHistory] = useState([]);
  const [viewing, setViewing] = useState(null); // viewing a past result
  const [voicePrefs, setVoicePrefs] = useState({
    showMicButton: true,
    showReadAloud: true,
    voice: "",
    speed: 1.0,
    language: "en-US",
  });

  const inputRef = useRef(null);
  const menuRef = useRef(null);
  const userId = user?.uid || user?.id;

  // Time-of-day greeting
  const hour = new Date().getHours();
  const part = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  const firstName = (user?.displayName || user?.name || "")
    .trim()
    .split(" ")[0];
  const greeting = firstName ? `Good ${part}, ${firstName}` : `Good ${part}`;

  // Load voice preferences
  useEffect(() => {
    if (!userId) return;
    studyApi.getVoiceSettings(userId).then((prefs) => {
      if (prefs) setVoicePrefs(prefs);
    });
  }, [userId]);

  // Voice Hook
  const voice = useVoice({
    language: voicePrefs.language || "en-US",
    speed: voicePrefs.speed || 1.0,
    voiceName: voicePrefs.voice || "",
    onTranscript: (liveTranscript) => {
      // Live words appear in the box, never auto-submitting
      setTopic((prev) => {
        if (!prev) return liveTranscript;
        if (prev.endsWith(" ")) return `${prev}${liveTranscript}`;
        return `${prev} ${liveTranscript}`;
      });
    },
  });

  // Load saved research history from the backend
  useEffect(() => {
    if (!userId) return;
    let active = true;
    studyApi
      .getResearchHistory()
      .then((items) => {
        if (active) setHistory(items);
      })
      .catch((err) =>
        console.warn("Research history could not be loaded:", err),
      );
    return () => {
      active = false;
    };
  }, [userId]);

  // Grow the textarea with its content (up to a limit)
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [topic]);

  // Close the "+" menu on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target))
        setMenuOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  function startWith(prompt) {
    setTopic((prev) => prev || prompt);
    setMenuOpen(false);
    inputRef.current?.focus();
  }

  async function doResearch() {
    if (!topic.trim() || status === "loading") return;
    const submittedTopic = topic.trim();
    const query =
      depth === "steps"
        ? `${submittedTopic} (step-by-step breakdown)`
        : submittedTopic;
    setStatus("loading");
    setResult(null);
    setViewing(null);
    setError("");
    voice.stopSpeaking();

    try {
      const response = await studyApi.researchTopic(query);
      const researchResult = {
        overview: response.summary,
        notes: response.notes || [],
        sources: response.sources || [],
        remaining: response.remaining,
      };
      if (typeof response.remaining === "number")
        setRemaining(response.remaining);
      setResultTopic(submittedTopic);
      setResult(researchResult);
      setStatus("done");
      try {
        const item = await studyApi.saveResearch({
          topic: submittedTopic,
          result: researchResult,
        });
        setHistory((prev) => [item, ...prev]);
      } catch (saveError) {
        console.error("Research result could not be saved:", saveError);
      }
      setTopic("");
    } catch (researchError) {
      setError(researchError.message || "Research failed. Please try again.");
      setStatus("error");
    }
  }

  function onKeyDown(e) {
    // Enter sends, Shift+Enter adds a new line
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      doResearch();
    }
  }

  const display = viewing
    ? history.find((h) => h.id === viewing)
    : result
      ? { topic: resultTopic, result }
      : null;
  const isHome = !display && status === "idle";

  // Build full summary text for read-aloud
  const summaryText = display?.result
    ? [
        display.topic,
        display.result.overview,
        ...(display.result.notes || []).flatMap((section) => [
          section.heading,
          ...(section.points || []),
        ]),
        ...(display.result.concepts || []).map((c) => `${c.term}: ${c.def}`),
        ...(display.result.tips || []).map((t) => t),
        display.result.analogy ? `Analogy: ${display.result.analogy}` : "",
      ]
        .filter(Boolean)
        .join(". ")
    : "";

  return (
    <div className="view research-view">
      <div className={`research-main ${isHome ? "is-home" : ""}`}>
        {remaining !== null && (
          <div className="research-quota" aria-live="polite">
            {remaining} {remaining === 1 ? "search" : "searches"} left
          </div>
        )}

        <div className="research-input-wrap">
          {isHome && (
            <header className="research-hero">
              <h1 className="research-greeting">{greeting}</h1>
              <p className="research-sub">What are we studying today?</p>
            </header>
          )}

          <div className="composer">
            <textarea
              id="research-input"
              ref={inputRef}
              className="composer-input"
              rows={1}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Ask Willow or explore a study topic"
              aria-label="Ask Willow or explore a study topic"
              disabled={status === "loading"}
              autoComplete="off"
            />

            <div className="composer-row">
              <div className="composer-left">
                {/* "+" menu */}
                <div className="composer-menu-wrap" ref={menuRef}>
                  <button
                    type="button"
                    className="composer-icon-btn"
                    aria-label="Add a starting prompt"
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    onClick={() => setMenuOpen((o) => !o)}
                  >
                    <Plus size={19} />
                  </button>
                  {menuOpen && (
                    <div className="composer-menu" role="menu">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => startWith("Explain ")}
                      >
                        <Lightbulb size={16} /> Explain a concept
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setDepth("steps");
                          startWith("Break down this concept step by step: ");
                        }}
                      >
                        <ListOrdered size={16} /> Break it down step by step
                      </button>
                    </div>
                  )}
                </div>

                {/* Breakdown style */}
                <div
                  className="mode-toggle"
                  role="group"
                  aria-label="Breakdown style"
                >
                  <button
                    type="button"
                    aria-pressed={depth === "summary"}
                    className={depth === "summary" ? "is-active" : ""}
                    onClick={() => setDepth("summary")}
                  >
                    Summary
                  </button>
                  <button
                    type="button"
                    aria-pressed={depth === "steps"}
                    className={depth === "steps" ? "is-active" : ""}
                    onClick={() => setDepth("steps")}
                  >
                    Step by step
                  </button>
                </div>
              </div>

              <div className="composer-right">
                <VoiceButton
                  isListening={voice.isListening}
                  hasSpeechSupport={voice.hasSpeechSupport}
                  micDenied={voice.micDenied}
                  showPrivacyNotice={voice.showPrivacyNotice}
                  onToggle={voice.toggleListening}
                  onDismissPrivacy={voice.dismissPrivacyNotice}
                  visible={voicePrefs.showMicButton}
                />

                <button
                  id="research-btn"
                  type="button"
                  className="composer-send"
                  onClick={doResearch}
                  disabled={!topic.trim() || status === "loading"}
                  aria-label="Research this topic"
                  title="Research this topic"
                >
                  {status === "loading" ? (
                    <span className="composer-spinner" />
                  ) : (
                    <ArrowUp size={18} strokeWidth={2.4} />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Starter chips */}
          {isHome && (
            <div
              className="starter-chips"
              role="group"
              aria-label="Starting points"
            >
              {STARTERS.map(({ label, icon: Icon, prompt }) => (
                <button
                  key={label}
                  type="button"
                  className="starter-chip"
                  onClick={() => startWith(prompt)}
                >
                  <Icon size={16} /> {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Results */}
        {status === "error" && (
          <div className="research-error" role="alert">
            <p>{error}</p>
          </div>
        )}

        {status === "loading" && (
          <div className="research-skeleton" aria-label="Researching">
            {[200, 160, 240, 120, 180].map((w, i) => (
              <div
                key={i}
                className="skeleton-line"
                style={{ width: w, maxWidth: "100%" }}
              />
            ))}
          </div>
        )}

        {display && status !== "loading" && (
          <div className="study-summary-wrapper">
            <div className="summary-top-bar">
              <ReadAloudPlayer
                text={summaryText}
                isPlaying={voice.isPlaying}
                isPaused={voice.isPaused}
                speed={voicePrefs.speed}
                onPlay={(txt) => voice.speakText(txt)}
                onPause={voice.pauseSpeaking}
                onResume={voice.resumeSpeaking}
                onStop={voice.stopSpeaking}
                onSpeedChange={(newSpeed) => {
                  setVoicePrefs((prev) => ({ ...prev, speed: newSpeed }));
                  studyApi.saveVoiceSettings(userId, { speed: newSpeed });
                }}
                visible={voicePrefs.showReadAloud}
              />
            </div>
            <ResearchContent data={display} />
          </div>
        )}
      </div>

      {/* Sidebar history with quick Read Aloud button */}
      {history.length > 0 && (
        <aside className="research-history">
          <h2>Saved summaries</h2>
          <ul className="history-list">
            {history.map((h) => {
              const hText = h.result
                ? [
                    h.topic,
                    h.result.overview,
                    ...(h.result.notes || []).flatMap((section) => [
                      section.heading,
                      ...(section.points || []),
                    ]),
                  ]
                    .filter(Boolean)
                    .join(". ")
                : h.topic;
              return (
                <li
                  key={h.id}
                  className={`history-item ${viewing === h.id ? "active" : ""}`}
                >
                  <div
                    className="history-content"
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setViewing(h.id);
                      setStatus("done");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        setViewing(h.id);
                        setStatus("done");
                      }
                    }}
                  >
                    <div className="history-topic">{h.topic}</div>
                    <div className="history-meta">
                      <Clock size={11} />
                      <span>{formatDate(h.createdAt)}</span>
                      <ChevronRight size={13} />
                    </div>
                  </div>

                  {voicePrefs.showReadAloud && (
                    <button
                      type="button"
                      className="history-speak-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setViewing(h.id);
                        setStatus("done");
                        voice.speakText(hText);
                      }}
                      title="Read this summary aloud"
                      aria-label={`Read aloud ${h.topic}`}
                    >
                      <Volume2 size={14} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </aside>
      )}
    </div>
  );
}

function ResearchContent({ data }) {
  const r = data.result;
  if (!r) return null;
  return (
    <article
      className="research-result"
      aria-label={`Study breakdown for ${data.topic}`}
    >
      <header className="rc-header">
        <h2 className="rc-topic">{data.topic}</h2>
      </header>

      <section className="rc-section">
        <h3>Overview</h3>
        <p className="rc-overview-text">{r.overview}</p>
      </section>

      {r.notes?.length > 0 ? (
        r.notes.map((section, index) => (
          <section className="rc-section" key={`${section.heading}-${index}`}>
            <h3>{section.heading}</h3>
            <ul className="rc-concepts">
              {(section.points || []).map((point, pointIndex) => (
                <li key={pointIndex}>{point}</li>
              ))}
            </ul>
          </section>
        ))
      ) : (
        <>
          <section className="rc-section">
            <h3>Key concepts</h3>
            <ul className="rc-concepts">
              {(r.concepts || []).map((c, i) => (
                <li key={i}>
                  <strong className="concept-term">{c.term}</strong>
                  <span className="concept-sep">: </span>
                  <span className="concept-def">{c.def}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="rc-section">
            <h3>Study tips</h3>
            <ol className="rc-tips">
              {(r.tips || []).map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ol>
          </section>
        </>
      )}

      {r.sources?.length > 0 && (
        <section className="rc-section">
          <h3>Sources</h3>
          <ul className="rc-concepts">
            {r.sources.map((source, index) => (
              <li key={`${source.url}-${index}`}>
                <a href={source.url} target="_blank" rel="noreferrer">
                  {source.title || source.url}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.analogy && (
        <section className="rc-analogy">
          <strong>Analogy:</strong> {r.analogy}
        </section>
      )}
    </article>
  );
}

function formatDate(ts) {
  if (!ts) return "";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
