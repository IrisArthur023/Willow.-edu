/**
 * holidays.js — International Public Holidays
 *
 * Returns holiday event objects in the same shape as studyApi events so they
 * drop straight into the planner's events list.
 *
 * Rules format:
 *   { name, emoji, region, type: 'fixed' | 'nth_weekday' | 'easter_offset' }
 *   fixed:         { month (1-based), day }
 *   nth_weekday:   { month, week (1=first, -1=last), dow (0=Sun … 6=Sat) }
 *   easter_offset: { offset (days relative to Easter Sunday) }
 */

// ─────────────────────────────────────────────────────────────────────────────
// Easter (Gregorian, Anonymous Gregorian algorithm)
// ─────────────────────────────────────────────────────────────────────────────
function easterDate(year) {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31) // 1-based
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(year, month - 1, day)
}

// ─────────────────────────────────────────────────────────────────────────────
// Rule resolvers
// ─────────────────────────────────────────────────────────────────────────────
function resolveFixed(year, { month, day }) {
  return new Date(year, month - 1, day)
}

function resolveNthWeekday(year, { month, week, dow }) {
  if (week > 0) {
    // nth occurrence from start of month
    const first = new Date(year, month - 1, 1)
    const diff = (dow - first.getDay() + 7) % 7
    return new Date(year, month - 1, 1 + diff + (week - 1) * 7)
  } else {
    // last occurrence (week === -1)
    const last = new Date(year, month, 0) // last day of month
    const diff = (last.getDay() - dow + 7) % 7
    return new Date(year, month - 1, last.getDate() - diff)
  }
}

function resolveEasterOffset(year, { offset }) {
  const e = easterDate(year)
  return new Date(e.getTime() + offset * 86400000)
}

function resolveDate(year, rule) {
  switch (rule.type) {
    case 'fixed':          return resolveFixed(year, rule)
    case 'nth_weekday':    return resolveNthWeekday(year, rule)
    case 'easter_offset':  return resolveEasterOffset(year, rule)
    default: return null
  }
}

function pad(n) { return String(n).padStart(2, '0') }
function toKey(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }

// ─────────────────────────────────────────────────────────────────────────────
// Holiday definitions
// Groups: Global, Americas, Europe, Asia-Pacific, Africa, Middle-East
// ─────────────────────────────────────────────────────────────────────────────
const RULES = [
  // ── Global / UN Observances ───────────────────────────────────────────────
  { name: "New Year's Day",           emoji: '🎆', region: 'Global',      type: 'fixed', month: 1,  day: 1  },
  { name: "International Women's Day",emoji: '♀️', region: 'Global',      type: 'fixed', month: 3,  day: 8  },
  { name: 'World Environment Day',    emoji: '🌍', region: 'Global',      type: 'fixed', month: 6,  day: 5  },
  { name: 'International Youth Day',  emoji: '🌟', region: 'Global',      type: 'fixed', month: 8,  day: 12 },
  { name: 'World Mental Health Day',  emoji: '🧠', region: 'Global',      type: 'fixed', month: 10, day: 10 },
  { name: 'Human Rights Day',         emoji: '✊', region: 'Global',      type: 'fixed', month: 12, day: 10 },

  // ── United States ─────────────────────────────────────────────────────────
  { name: 'Martin Luther King Jr. Day', emoji: '✊', region: 'US',       type: 'nth_weekday', month: 1,  week: 3, dow: 1 },
  { name: "Presidents' Day",          emoji: '🇺🇸', region: 'US',         type: 'nth_weekday', month: 2,  week: 3, dow: 1 },
  { name: 'Memorial Day (US)',        emoji: '🇺🇸', region: 'US',         type: 'nth_weekday', month: 5,  week: -1, dow: 1 },
  { name: 'Juneteenth',               emoji: '✊', region: 'US',          type: 'fixed',       month: 6,  day: 19 },
  { name: 'Independence Day (US)',    emoji: '🎇', region: 'US',          type: 'fixed',       month: 7,  day: 4  },
  { name: 'Labor Day (US)',           emoji: '🇺🇸', region: 'US',         type: 'nth_weekday', month: 9,  week: 1, dow: 1 },
  { name: 'Columbus Day',             emoji: '🇺🇸', region: 'US',         type: 'nth_weekday', month: 10, week: 2, dow: 1 },
  { name: 'Veterans Day (US)',        emoji: '🇺🇸', region: 'US',         type: 'fixed',       month: 11, day: 11 },
  { name: 'Thanksgiving Day (US)',    emoji: '🦃', region: 'US',          type: 'nth_weekday', month: 11, week: 4, dow: 4 },
  { name: 'Christmas Day',           emoji: '🎄', region: 'US',           type: 'fixed',       month: 12, day: 25 },

  // ── Canada ───────────────────────────────────────────────────────────────
  { name: 'Canada Day',              emoji: '🇨🇦', region: 'Canada',      type: 'fixed',       month: 7,  day: 1  },
  { name: 'Victoria Day (Canada)',   emoji: '🇨🇦', region: 'Canada',      type: 'nth_weekday', month: 5,  week: -1, dow: 1 },
  { name: 'Thanksgiving Day (CA)',   emoji: '🍁', region: 'Canada',       type: 'nth_weekday', month: 10, week: 2, dow: 1 },
  { name: 'Remembrance Day (CA)',    emoji: '🌺', region: 'Canada',       type: 'fixed',       month: 11, day: 11 },
  { name: 'Boxing Day (CA)',         emoji: '🎁', region: 'Canada',       type: 'fixed',       month: 12, day: 26 },

  // ── United Kingdom ────────────────────────────────────────────────────────
  { name: "New Year's Day (UK)",     emoji: '🎆', region: 'UK',           type: 'fixed',       month: 1,  day: 1  },
  { name: 'Good Friday (UK)',        emoji: '✝️', region: 'UK',           type: 'easter_offset', offset: -2 },
  { name: 'Easter Monday (UK)',      emoji: '✝️', region: 'UK',           type: 'easter_offset', offset: 1  },
  { name: 'Early May Bank Holiday',  emoji: '🇬🇧', region: 'UK',         type: 'nth_weekday', month: 5,  week: 1, dow: 1 },
  { name: 'Spring Bank Holiday',     emoji: '🇬🇧', region: 'UK',         type: 'nth_weekday', month: 5,  week: -1, dow: 1 },
  { name: 'Summer Bank Holiday',     emoji: '🇬🇧', region: 'UK',         type: 'nth_weekday', month: 8,  week: -1, dow: 1 },
  { name: 'Christmas Day (UK)',      emoji: '🎄', region: 'UK',           type: 'fixed',       month: 12, day: 25 },
  { name: 'Boxing Day (UK)',         emoji: '🎁', region: 'UK',           type: 'fixed',       month: 12, day: 26 },

  // ── Germany ───────────────────────────────────────────────────────────────
  { name: 'Tag der Deutschen Einheit', emoji: '🇩🇪', region: 'Germany', type: 'fixed', month: 10, day: 3  },
  { name: 'Karfreitag (DE)',         emoji: '✝️', region: 'Germany',      type: 'easter_offset', offset: -2 },
  { name: 'Ostermontag (DE)',        emoji: '✝️', region: 'Germany',      type: 'easter_offset', offset: 1  },
  { name: 'Pfingstmontag (DE)',      emoji: '✝️', region: 'Germany',      type: 'easter_offset', offset: 50 },
  { name: 'Tag der Arbeit (DE)',     emoji: '🇩🇪', region: 'Germany',    type: 'fixed',       month: 5,  day: 1  },
  { name: 'Heiligabend (DE)',        emoji: '🎄', region: 'Germany',      type: 'fixed',       month: 12, day: 24 },
  { name: 'Erster Weihnachtstag',    emoji: '🎄', region: 'Germany',      type: 'fixed',       month: 12, day: 25 },
  { name: 'Zweiter Weihnachtstag',   emoji: '🎁', region: 'Germany',      type: 'fixed',       month: 12, day: 26 },

  // ── France ────────────────────────────────────────────────────────────────
  { name: 'Fête Nationale (FR)',     emoji: '🇫🇷', region: 'France',     type: 'fixed',       month: 7,  day: 14 },
  { name: 'Lundi de Pâques (FR)',    emoji: '✝️', region: 'France',       type: 'easter_offset', offset: 1  },
  { name: 'Lundi de Pentecôte (FR)',emoji: '✝️', region: 'France',       type: 'easter_offset', offset: 50 },
  { name: 'Toussaint (FR)',          emoji: '🕯️', region: 'France',       type: 'fixed',       month: 11, day: 1  },
  { name: 'Armistice (FR)',          emoji: '🕊️', region: 'France',       type: 'fixed',       month: 11, day: 11 },
  { name: "Fête du Travail (FR)",   emoji: '🇫🇷', region: 'France',      type: 'fixed',       month: 5,  day: 1  },

  // ── Spain ─────────────────────────────────────────────────────────────────
  { name: 'Fiesta Nacional de España', emoji: '🇪🇸', region: 'Spain',   type: 'fixed', month: 10, day: 12 },
  { name: 'Día de la Constitución',  emoji: '🇪🇸', region: 'Spain',      type: 'fixed', month: 12, day: 6  },
  { name: 'Día de los Reyes (ES)',   emoji: '👑', region: 'Spain',        type: 'fixed', month: 1,  day: 6  },
  { name: 'Viernes Santo (ES)',      emoji: '✝️', region: 'Spain',        type: 'easter_offset', offset: -2 },

  // ── Italy ─────────────────────────────────────────────────────────────────
  { name: 'Festa della Repubblica',  emoji: '🇮🇹', region: 'Italy',      type: 'fixed', month: 6,  day: 2  },
  { name: 'Ferragosto (IT)',         emoji: '🇮🇹', region: 'Italy',      type: 'fixed', month: 8,  day: 15 },
  { name: 'Lunedì dell\'Angelo',     emoji: '✝️', region: 'Italy',        type: 'easter_offset', offset: 1  },
  { name: 'Festa dei Lavoratori',    emoji: '🇮🇹', region: 'Italy',      type: 'fixed', month: 5,  day: 1  },

  // ── Netherlands ───────────────────────────────────────────────────────────
  { name: "Koningsdag (NL)",         emoji: '🇳🇱', region: 'Netherlands', type: 'fixed',       month: 4,  day: 27 },
  { name: 'Bevrijdingsdag (NL)',     emoji: '🇳🇱', region: 'Netherlands', type: 'fixed',       month: 5,  day: 5  },
  { name: 'Eerste Pinksterdag (NL)',emoji: '✝️', region: 'Netherlands',   type: 'easter_offset', offset: 49 },

  // ── Nordic Countries ─────────────────────────────────────────────────────
  { name: "Midsommarafton (SE)",     emoji: '🌞', region: 'Sweden',       type: 'nth_weekday', month: 6,  week: 3, dow: 5 },
  { name: "Nationaldagen (SE)",      emoji: '🇸🇪', region: 'Sweden',      type: 'fixed', month: 6,  day: 6  },
  { name: "Norges Nasjonaldag",      emoji: '🇳🇴', region: 'Norway',      type: 'fixed', month: 5,  day: 17 },
  { name: "Grundlovsdag (DK)",       emoji: '🇩🇰', region: 'Denmark',     type: 'fixed', month: 6,  day: 5  },
  { name: "Itsenäisyyspäivä (FI)",  emoji: '🇫🇮', region: 'Finland',     type: 'fixed', month: 12, day: 6  },

  // ── Eastern Europe ────────────────────────────────────────────────────────
  { name: "День Незалежності (UA)",  emoji: '🇺🇦', region: 'Ukraine',     type: 'fixed', month: 8,  day: 24 },
  { name: "Polska Niepodległa",      emoji: '🇵🇱', region: 'Poland',      type: 'fixed', month: 11, day: 11 },
  { name: "Święto Pracy (PL)",       emoji: '🇵🇱', region: 'Poland',      type: 'fixed', month: 5,  day: 1  },
  { name: "Národní svátek (CZ)",     emoji: '🇨🇿', region: 'Czechia',     type: 'fixed', month: 10, day: 28 },

  // ── Russia / Former USSR ──────────────────────────────────────────────────
  { name: "День России",             emoji: '🇷🇺', region: 'Russia',      type: 'fixed', month: 6,  day: 12 },
  { name: "День Победы (RU)",        emoji: '🕊️', region: 'Russia',       type: 'fixed', month: 5,  day: 9  },

  // ── India ─────────────────────────────────────────────────────────────────
  { name: 'Republic Day (IN)',       emoji: '🇮🇳', region: 'India',       type: 'fixed', month: 1,  day: 26 },
  { name: 'Independence Day (IN)',   emoji: '🇮🇳', region: 'India',       type: 'fixed', month: 8,  day: 15 },
  { name: 'Gandhi Jayanti',          emoji: '🕊️', region: 'India',        type: 'fixed', month: 10, day: 2  },
  { name: 'Ambedkar Jayanti',        emoji: '🇮🇳', region: 'India',       type: 'fixed', month: 4,  day: 14 },

  // ── China ─────────────────────────────────────────────────────────────────
  { name: 'National Day (CN)',       emoji: '🇨🇳', region: 'China',       type: 'fixed', month: 10, day: 1  },
  { name: 'Chinese National Day +1', emoji: '🇨🇳', region: 'China',      type: 'fixed', month: 10, day: 2  },
  { name: 'Chinese National Day +2', emoji: '🇨🇳', region: 'China',      type: 'fixed', month: 10, day: 3  },
  { name: "New Year's Eve (CN)",     emoji: '🎆', region: 'China',        type: 'fixed', month: 12, day: 31 },

  // ── Japan ─────────────────────────────────────────────────────────────────
  { name: 'Coming of Age Day (JP)',  emoji: '🇯🇵', region: 'Japan',       type: 'nth_weekday', month: 1,  week: 2, dow: 1 },
  { name: 'National Foundation Day (JP)', emoji: '🇯🇵', region: 'Japan', type: 'fixed', month: 2,  day: 11 },
  { name: 'Showa Day (JP)',          emoji: '🌸', region: 'Japan',         type: 'fixed', month: 4,  day: 29 },
  { name: 'Constitution Day (JP)',   emoji: '🇯🇵', region: 'Japan',       type: 'fixed', month: 5,  day: 3  },
  { name: 'Greenery Day (JP)',       emoji: '🌿', region: 'Japan',         type: 'fixed', month: 5,  day: 4  },
  { name: "Children's Day (JP)",     emoji: '🎏', region: 'Japan',         type: 'fixed', month: 5,  day: 5  },
  { name: 'Marine Day (JP)',         emoji: '🌊', region: 'Japan',         type: 'nth_weekday', month: 7,  week: 3, dow: 1 },
  { name: 'Mountain Day (JP)',       emoji: '⛰️', region: 'Japan',        type: 'fixed', month: 8,  day: 11 },
  { name: 'Respect-for-the-Aged Day (JP)', emoji: '🇯🇵', region: 'Japan', type: 'nth_weekday', month: 9, week: 3, dow: 1 },
  { name: 'Sports Day (JP)',         emoji: '🏅', region: 'Japan',         type: 'nth_weekday', month: 10, week: 2, dow: 1 },
  { name: 'Culture Day (JP)',        emoji: '🏯', region: 'Japan',         type: 'fixed', month: 11, day: 3  },
  { name: "Labor Thanksgiving Day (JP)", emoji: '🇯🇵', region: 'Japan',  type: 'fixed', month: 11, day: 23 },

  // ── South Korea ───────────────────────────────────────────────────────────
  { name: "Independence Movement Day (KR)", emoji: '🇰🇷', region: 'Korea', type: 'fixed', month: 3, day: 1  },
  { name: "Liberation Day (KR)",     emoji: '🇰🇷', region: 'Korea',       type: 'fixed', month: 8,  day: 15 },
  { name: "National Foundation Day (KR)", emoji: '🇰🇷', region: 'Korea', type: 'fixed', month: 10, day: 3  },
  { name: "Hangul Day (KR)",         emoji: '🇰🇷', region: 'Korea',       type: 'fixed', month: 10, day: 9  },

  // ── Australia ─────────────────────────────────────────────────────────────
  { name: 'Australia Day',           emoji: '🇦🇺', region: 'Australia',   type: 'fixed',       month: 1,  day: 26 },
  { name: 'Good Friday (AU)',        emoji: '✝️', region: 'Australia',    type: 'easter_offset', offset: -2 },
  { name: 'Easter Saturday (AU)',    emoji: '✝️', region: 'Australia',    type: 'easter_offset', offset: -1 },
  { name: 'Easter Monday (AU)',      emoji: '✝️', region: 'Australia',    type: 'easter_offset', offset: 1  },
  { name: 'Anzac Day (AU)',          emoji: '🌺', region: 'Australia',     type: 'fixed',       month: 4,  day: 25 },
  { name: "Queen's Birthday (AU)",   emoji: '👑', region: 'Australia',    type: 'nth_weekday', month: 6,  week: 2, dow: 1 },
  { name: 'Christmas Day (AU)',      emoji: '🎄', region: 'Australia',     type: 'fixed',       month: 12, day: 25 },
  { name: 'Boxing Day (AU)',         emoji: '🎁', region: 'Australia',     type: 'fixed',       month: 12, day: 26 },

  // ── New Zealand ───────────────────────────────────────────────────────────
  { name: 'Waitangi Day (NZ)',       emoji: '🇳🇿', region: 'New Zealand', type: 'fixed', month: 2,  day: 6  },
  { name: 'Matariki (NZ)',           emoji: '⭐', region: 'New Zealand',   type: 'nth_weekday', month: 6,  week: 3, dow: 5 },
  { name: 'Anzac Day (NZ)',          emoji: '🌺', region: 'New Zealand',   type: 'fixed', month: 4,  day: 25 },

  // ── Brazil ────────────────────────────────────────────────────────────────
  { name: 'Independência do Brasil', emoji: '🇧🇷', region: 'Brazil',      type: 'fixed',       month: 9,  day: 7  },
  { name: 'Tiradentes (BR)',         emoji: '🇧🇷', region: 'Brazil',      type: 'fixed',       month: 4,  day: 21 },
  { name: 'Nossa Senhora Aparecida', emoji: '🇧🇷', region: 'Brazil',      type: 'fixed',       month: 10, day: 12 },
  { name: 'Proclamação da República (BR)', emoji: '🇧🇷', region: 'Brazil', type: 'fixed',      month: 11, day: 15 },
  { name: 'Carnaval (BR)',           emoji: '🎭', region: 'Brazil',        type: 'easter_offset', offset: -47 },
  { name: 'Corpus Christi (BR)',     emoji: '✝️', region: 'Brazil',        type: 'easter_offset', offset: 60  },

  // ── Mexico ────────────────────────────────────────────────────────────────
  { name: 'Día de la Constitución (MX)', emoji: '🇲🇽', region: 'Mexico', type: 'nth_weekday', month: 2,  week: 1, dow: 1 },
  { name: 'Natalicio de Benito Juárez', emoji: '🇲🇽', region: 'Mexico',  type: 'nth_weekday', month: 3,  week: 3, dow: 1 },
  { name: 'Día del Trabajo (MX)',    emoji: '🇲🇽', region: 'Mexico',      type: 'fixed', month: 5,  day: 1  },
  { name: 'Día de la Independencia (MX)', emoji: '🇲🇽', region: 'Mexico', type: 'fixed', month: 9,  day: 16 },
  { name: 'Día de los Muertos',      emoji: '💀', region: 'Mexico',        type: 'fixed', month: 11, day: 1  },
  { name: 'Día de la Revolución (MX)', emoji: '🇲🇽', region: 'Mexico',   type: 'nth_weekday', month: 11, week: 3, dow: 1 },

  // ── Argentina ─────────────────────────────────────────────────────────────
  { name: 'Día de la Revolución de Mayo', emoji: '🇦🇷', region: 'Argentina', type: 'fixed', month: 5, day: 25 },
  { name: 'Independencia (AR)',      emoji: '🇦🇷', region: 'Argentina',   type: 'fixed', month: 7,  day: 9  },

  // ── Nigeria ───────────────────────────────────────────────────────────────
  { name: 'Independence Day (NG)',   emoji: '🇳🇬', region: 'Nigeria',     type: 'fixed', month: 10, day: 1  },
  { name: 'Democracy Day (NG)',      emoji: '🇳🇬', region: 'Nigeria',     type: 'fixed', month: 6,  day: 12 },

  // ── South Africa ─────────────────────────────────────────────────────────
  { name: 'Human Rights Day (ZA)',   emoji: '🇿🇦', region: 'South Africa', type: 'fixed', month: 3, day: 21 },
  { name: 'Freedom Day (ZA)',        emoji: '🇿🇦', region: 'South Africa', type: 'fixed', month: 4, day: 27 },
  { name: 'Youth Day (ZA)',          emoji: '🇿🇦', region: 'South Africa', type: 'fixed', month: 6, day: 16 },
  { name: "Women's Day (ZA)",        emoji: '♀️', region: 'South Africa',  type: 'fixed', month: 8, day: 9  },
  { name: 'Heritage Day (ZA)',       emoji: '🇿🇦', region: 'South Africa', type: 'fixed', month: 9, day: 24 },
  { name: 'Day of Reconciliation',   emoji: '🕊️', region: 'South Africa', type: 'fixed', month: 12, day: 16 },

  // ── Kenya ─────────────────────────────────────────────────────────────────
  { name: 'Mashujaa Day (KE)',       emoji: '🇰🇪', region: 'Kenya',       type: 'fixed', month: 10, day: 20 },
  { name: 'Jamhuri Day (KE)',        emoji: '🇰🇪', region: 'Kenya',       type: 'fixed', month: 12, day: 12 },
  { name: 'Madaraka Day (KE)',       emoji: '🇰🇪', region: 'Kenya',       type: 'fixed', month: 6,  day: 1  },

  // ── Ghana ─────────────────────────────────────────────────────────────────
  { name: 'Independence Day (GH)',   emoji: '🇬🇭', region: 'Ghana',       type: 'fixed', month: 3,  day: 6  },
  { name: "Republic Day (GH)",       emoji: '🇬🇭', region: 'Ghana',       type: 'fixed', month: 7,  day: 1  },

  // ── Egypt ─────────────────────────────────────────────────────────────────
  { name: 'Revolution Day (EG)',     emoji: '🇪🇬', region: 'Egypt',       type: 'fixed', month: 7,  day: 23 },
  { name: 'National Day (EG)',       emoji: '🇪🇬', region: 'Egypt',       type: 'fixed', month: 10, day: 6  },

  // ── Israel ────────────────────────────────────────────────────────────────
  { name: 'Yom Ha-Atzmaut (IL)',     emoji: '🇮🇱', region: 'Israel',      type: 'fixed', month: 5,  day: 14 },

  // ── UAE ───────────────────────────────────────────────────────────────────
  { name: 'UAE National Day',        emoji: '🇦🇪', region: 'UAE',         type: 'fixed', month: 12, day: 2  },
  { name: 'UAE Commemoration Day',   emoji: '🇦🇪', region: 'UAE',         type: 'fixed', month: 11, day: 30 },

  // ── Saudi Arabia ─────────────────────────────────────────────────────────
  { name: 'Saudi National Day',      emoji: '🇸🇦', region: 'Saudi Arabia', type: 'fixed', month: 9,  day: 23 },
  { name: 'Saudi Founding Day',      emoji: '🇸🇦', region: 'Saudi Arabia', type: 'fixed', month: 2,  day: 22 },

  // ── Turkey ────────────────────────────────────────────────────────────────
  { name: 'Cumhuriyet Bayramı (TR)',emoji: '🇹🇷', region: 'Turkey',       type: 'fixed', month: 10, day: 29 },
  { name: "Atatürk Anma (TR)",       emoji: '🇹🇷', region: 'Turkey',      type: 'fixed', month: 11, day: 10 },
  { name: 'Zafer Bayramı (TR)',      emoji: '🇹🇷', region: 'Turkey',       type: 'fixed', month: 8,  day: 30 },

  // ── Pakistan ─────────────────────────────────────────────────────────────
  { name: 'Pakistan Day',            emoji: '🇵🇰', region: 'Pakistan',    type: 'fixed', month: 3,  day: 23 },
  { name: 'Independence Day (PK)',   emoji: '🇵🇰', region: 'Pakistan',    type: 'fixed', month: 8,  day: 14 },

  // ── Philippines ───────────────────────────────────────────────────────────
  { name: 'Independence Day (PH)',   emoji: '🇵🇭', region: 'Philippines', type: 'fixed', month: 6,  day: 12 },
  { name: "Araw ng Kagitingan (PH)", emoji: '🇵🇭', region: 'Philippines', type: 'fixed', month: 4,  day: 9  },
  { name: "Bonifacio Day (PH)",      emoji: '🇵🇭', region: 'Philippines', type: 'fixed', month: 11, day: 30 },
  { name: "Rizal Day (PH)",          emoji: '🇵🇭', region: 'Philippines', type: 'fixed', month: 12, day: 30 },

  // ── Indonesia ─────────────────────────────────────────────────────────────
  { name: 'Hari Kemerdekaan (ID)',   emoji: '🇮🇩', region: 'Indonesia',   type: 'fixed', month: 8,  day: 17 },
  { name: 'Hari Pancasila (ID)',     emoji: '🇮🇩', region: 'Indonesia',   type: 'fixed', month: 6,  day: 1  },

  // ── Malaysia ──────────────────────────────────────────────────────────────
  { name: 'Hari Merdeka (MY)',       emoji: '🇲🇾', region: 'Malaysia',    type: 'fixed', month: 8,  day: 31 },
  { name: 'Malaysia Day',            emoji: '🇲🇾', region: 'Malaysia',    type: 'fixed', month: 9,  day: 16 },

  // ── Singapore ────────────────────────────────────────────────────────────
  { name: 'National Day (SG)',       emoji: '🇸🇬', region: 'Singapore',   type: 'fixed', month: 8,  day: 9  },

  // ── Thailand ──────────────────────────────────────────────────────────────
  { name: 'National Day (TH)',       emoji: '🇹🇭', region: 'Thailand',    type: 'fixed', month: 12, day: 5  },
  { name: 'Songkran Day (TH)',       emoji: '💦', region: 'Thailand',      type: 'fixed', month: 4,  day: 13 },

  // ── Vietnam ───────────────────────────────────────────────────────────────
  { name: 'Ngày thống nhất (VN)',    emoji: '🇻🇳', region: 'Vietnam',     type: 'fixed', month: 4,  day: 30 },
  { name: 'Quốc khánh (VN)',         emoji: '🇻🇳', region: 'Vietnam',     type: 'fixed', month: 9,  day: 2  },

  // ── International Religious / Cultural (Gregorian-fixed approximations) ───
  { name: "Valentine's Day",         emoji: '💝', region: 'Cultural',      type: 'fixed', month: 2,  day: 14 },
  { name: "St. Patrick's Day",       emoji: '☘️', region: 'Cultural',     type: 'fixed', month: 3,  day: 17 },
  { name: 'Halloween',               emoji: '🎃', region: 'Cultural',      type: 'fixed', month: 10, day: 31 },
  { name: "New Year's Eve",          emoji: '🥂', region: 'Cultural',      type: 'fixed', month: 12, day: 31 },
  { name: 'Christmas Eve',           emoji: '🎅', region: 'Cultural',      type: 'fixed', month: 12, day: 24 },
  { name: 'Easter Sunday',           emoji: '🐣', region: 'Cultural',      type: 'easter_offset', offset: 0  },
  { name: 'Good Friday',             emoji: '✝️', region: 'Cultural',      type: 'easter_offset', offset: -2 },
  { name: 'International Labour Day',emoji: '⚒️', region: 'Cultural',      type: 'fixed', month: 5,  day: 1  },
]

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns all holiday events for a given year (or the current ±1 years).
 * Each event has the same shape as a studyApi event object.
 */
export function getHolidayEvents(year) {
  const results = []
  for (const rule of RULES) {
    try {
      const d = resolveDate(year, rule)
      if (!d || isNaN(d.getTime())) continue
      const dateKey = toKey(d)
      results.push({
        id:       `hol_${year}_${rule.name.replace(/\s+/g, '_')}`,
        title:    `${rule.emoji} ${rule.name}`,
        date:     dateKey,
        start:    `${dateKey}T00:00:00.000Z`,
        end:      `${dateKey}T23:59:59.000Z`,
        day:      d.toLocaleDateString('en-US', { weekday: 'long' }),
        timeSlot: 'All day',
        type:     'holiday',
        source:   'holiday',
        region:   rule.region,
        allDay:   true,
      })
    } catch (_) {}
  }
  // Sort by date
  return results.sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * Convenience: returns holidays for the current year and next year merged,
 * de-duplicated by id.
 */
export function getUpcomingHolidays() {
  const now = new Date()
  const y = now.getFullYear()
  const all = [...getHolidayEvents(y), ...getHolidayEvents(y + 1)]
  const seen = new Set()
  return all.filter(h => { if (seen.has(h.id)) return false; seen.add(h.id); return true })
}
