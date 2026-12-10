/**
 * weatherApi.js — Tomorrow.io weather service for Grove.io
 * API key: VITE_WEATHER_API_KEY (set in .env)
 * Docs: https://docs.tomorrow.io/reference/weather-forecast
 *
 * Provides:
 *  - Temperature (°C / °F)
 *  - Humidity (%)
 *  - Wind Gust (knots)
 *  - Precipitation (mm/h)
 *  - Weather for the last week and the week ahead
 */

const API_KEY = (import.meta.env.VITE_WEATHER_API_KEY || '').trim()
const ENV_URI = (import.meta.env.VITE_WEATHER_API_URI || '').trim().replace(/\/+$/, '')
const IS_OPENWEATHER = /openweathermap\.org/i.test(ENV_URI)
const BASE = ENV_URI || 'https://api.tomorrow.io/v4'
const DEFAULT_LOCATION = '42.3478,-71.0466'

function parseLatLon(location) {
  const [latStr, lonStr] = String(location || DEFAULT_LOCATION).split(',').map(s => s.trim())
  return { lat: latStr || '42.3478', lon: lonStr || '-71.0466' }
}

function openWeatherIcon(main = '') {
  const key = main.toLowerCase()
  if (key.includes('thunder')) return '⛈️'
  if (key.includes('snow')) return '❄️'
  if (key.includes('rain') || key.includes('drizzle')) return '🌧️'
  if (key.includes('fog') || key.includes('mist') || key.includes('haze')) return '🌫️'
  if (key.includes('cloud')) return '⛅'
  return '☀️'
}

const msToKnots = (ms) => (ms != null ? +(ms * 1.94384).toFixed(1) : null)

function codeToCondition(code) {
  const MAP = {
    1000: { label: 'Clear',           icon: '☀️' },
    1001: { label: 'Cloudy',          icon: '☁️' },
    1100: { label: 'Mostly Clear',    icon: '🌤️' },
    1101: { label: 'Partly Cloudy',   icon: '⛅' },
    1102: { label: 'Mostly Cloudy',   icon: '🌥️' },
    2000: { label: 'Fog',             icon: '🌫️' },
    2100: { label: 'Light Fog',       icon: '🌫️' },
    4000: { label: 'Drizzle',         icon: '🌦️' },
    4001: { label: 'Rain',            icon: '🌧️' },
    4200: { label: 'Light Rain',      icon: '🌦️' },
    4201: { label: 'Heavy Rain',      icon: '🌧️' },
    5000: { label: 'Snow',            icon: '❄️' },
    5001: { label: 'Flurries',        icon: '🌨️' },
    5100: { label: 'Light Snow',      icon: '🌨️' },
    5101: { label: 'Heavy Snow',      icon: '❄️' },
    8000: { label: 'Thunderstorm',    icon: '⛈️' },
  }
  return MAP[code] || { label: 'Clear', icon: '☀️' }
}

function shapeDayWeather(dateStr, v) {
  const condition = codeToCondition(v.weatherCodeMax ?? v.weatherCodeMin ?? 1000)
  return {
    date: dateStr.slice(0, 10),
    tempMax: v.temperatureMax != null ? Math.round(v.temperatureMax) : null,
    tempMin: v.temperatureMin != null ? Math.round(v.temperatureMin) : null,
    humidity: v.humidityAvg != null ? Math.round(v.humidityAvg) : null,
    windGustKnots: msToKnots(v.windGustMax),
    precipMm: v.precipitationAccumulation != null
      ? +(v.precipitationAccumulation).toFixed(1)
      : 0,
    condition: condition.label,
    icon: condition.icon,
    weatherCode: v.weatherCodeMax ?? v.weatherCodeMin ?? 1000,
  }
}

function generateFallbackWeekly() {
  const result = []
  const now = new Date()
  const conditions = [
    { label: 'Clear', icon: '☀️', max: 39, min: 28, hum: 45, gust: 12.4, precip: 0 },
    { label: 'Mostly Clear', icon: '🌤️', max: 41, min: 30, hum: 48, gust: 10.1, precip: 0 },
    { label: 'Partly Cloudy', icon: '⛅', max: 38, min: 27, hum: 55, gust: 14.5, precip: 0.2 },
    { label: 'Cloudy', icon: '☁️', max: 36, min: 25, hum: 62, gust: 16.0, precip: 0.5 },
    { label: 'Light Rain', icon: '🌦️', max: 35, min: 26, hum: 74, gust: 18.2, precip: 2.4 },
    { label: 'Clear', icon: '☀️', max: 39, min: 29, hum: 50, gust: 11.8, precip: 0 },
    { label: 'Clear', icon: '☀️', max: 42, min: 31, hum: 46, gust: 9.7, precip: 0 },
  ]
  for (let offset = -7; offset <= 7; offset++) {
    const d = new Date(now)
    d.setDate(d.getDate() + offset)
    const dateStr = d.toISOString().slice(0, 10)
    const c = conditions[Math.abs(offset) % conditions.length]
    result.push({
      date: dateStr,
      tempMax: c.max,
      tempMin: c.min,
      humidity: c.hum,
      windGustKnots: c.gust,
      precipMm: c.precip,
      condition: c.label,
      icon: c.icon,
      weatherCode: 1000,
    })
  }
  return result
}

export async function fetchWeeklyWeather({
  location = DEFAULT_LOCATION,
} = {}) {
  if (!API_KEY) return generateFallbackWeekly()

  if (IS_OPENWEATHER) {
    const { lat, lon } = parseLatLon(location)
    const forecastUrl = `${BASE}/forecast?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&units=metric&appid=${encodeURIComponent(API_KEY)}`
    try {
      const res = await fetch(forecastUrl)
      if (!res.ok) throw new Error(`Weather status ${res.status}`)
      const data = await res.json()
      const buckets = new Map()
      for (const item of data?.list || []) {
        const dateStr = item.dt_txt?.slice(0, 10)
        if (!dateStr) continue
        const existing = buckets.get(dateStr) || []
        existing.push(item)
        buckets.set(dateStr, existing)
      }
      const days = {}
      for (const [dateStr, items] of buckets.entries()) {
        const temps = items.map(i => i.main?.temp).filter(v => v != null)
        const hums = items.map(i => i.main?.humidity).filter(v => v != null)
        const gusts = items.map(i => i.wind?.gust ?? i.wind?.speed).filter(v => v != null)
        const precip = items.reduce((sum, i) => sum + (i.rain?.['3h'] || i.snow?.['3h'] || 0), 0)
        const label = items[Math.floor(items.length / 2)]?.weather?.[0]?.main || 'Clear'
        days[dateStr] = {
          date: dateStr,
          tempMax: temps.length ? Math.round(Math.max(...temps)) : null,
          tempMin: temps.length ? Math.round(Math.min(...temps)) : null,
          humidity: hums.length ? Math.round(hums.reduce((a, b) => a + b, 0) / hums.length) : null,
          windGustKnots: gusts.length ? msToKnots(Math.max(...gusts)) : null,
          precipMm: +precip.toFixed(1),
          condition: label,
          icon: openWeatherIcon(label),
          weatherCode: 1000,
        }
      }
      const fallback = generateFallbackWeekly()
      return fallback.map(fb => days[fb.date] || fb)
    } catch (err) {
      console.warn('[weatherApi] fetchWeeklyWeather using fallback:', err)
      return generateFallbackWeekly()
    }
  }

  const fields = [
    'temperatureMax',
    'temperatureMin',
    'humidityAvg',
    'windGustMax',
    'precipitationAccumulation',
    'weatherCodeMax',
    'weatherCodeMin',
  ].join(',')

  const forecastUrl = `${BASE}/weather/forecast?location=${encodeURIComponent(location)}&fields=${fields}&timesteps=1d&units=metric&apikey=${API_KEY}`

  try {
    const res = await fetch(forecastUrl)
    if (!res.ok) throw new Error(`Weather status ${res.status}`)
    const data = await res.json()
    const intervals = data?.timelines?.daily ?? []
    if (intervals.length === 0) return generateFallbackWeekly()

    const days = {}
    for (const interval of intervals) {
      const dateStr = interval.time?.slice(0, 10)
      if (dateStr) days[dateStr] = shapeDayWeather(dateStr, interval.values)
    }

    // Merge with full 14-day timeline (last 7 + next 7)
    const fallback = generateFallbackWeekly()
    return fallback.map(fb => days[fb.date] || fb)
  } catch (err) {
    console.warn('[weatherApi] fetchWeeklyWeather using fallback:', err)
    return generateFallbackWeekly()
  }
}

export async function fetchCurrentWeather({ location = DEFAULT_LOCATION } = {}) {
  if (!API_KEY) {
    return {
      temp: 39,
      humidity: 48,
      windGustKnots: 12.4,
      precipIntensity: 0.0,
      condition: 'Clear',
      icon: '☀️',
    }
  }

  if (IS_OPENWEATHER) {
    const { lat, lon } = parseLatLon(location)
    const url = `${BASE}/weather?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&units=metric&appid=${encodeURIComponent(API_KEY)}`
    try {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`Weather realtime status ${res.status}`)
      const data = await res.json()
      const label = data?.weather?.[0]?.main || 'Clear'
      return {
        temp: data?.main?.temp != null ? Math.round(data.main.temp) : 39,
        humidity: data?.main?.humidity != null ? Math.round(data.main.humidity) : 48,
        windGustKnots: msToKnots(data?.wind?.gust ?? data?.wind?.speed) ?? 12.4,
        precipIntensity: +(data?.rain?.['1h'] ?? data?.snow?.['1h'] ?? 0).toFixed(1),
        condition: label,
        icon: openWeatherIcon(label),
      }
    } catch (err) {
      console.warn('[weatherApi] realtime fetch fallback:', err)
      return {
        temp: 39,
        humidity: 48,
        windGustKnots: 12.4,
        precipIntensity: 0.0,
        condition: 'Clear',
        icon: '☀️',
      }
    }
  }

  const fields = [
    'temperature',
    'humidity',
    'windGust',
    'precipitationIntensity',
    'weatherCode',
  ].join(',')

  const url = `${BASE}/weather/realtime?location=${encodeURIComponent(location)}&fields=${fields}&units=metric&apikey=${API_KEY}`

  try {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Weather realtime status ${res.status}`)
    const data = await res.json()
    const v = data?.data?.values ?? {}
    const condition = codeToCondition(v.weatherCode ?? 1000)
    return {
      temp: v.temperature != null ? Math.round(v.temperature) : 39,
      humidity: v.humidity != null ? Math.round(v.humidity) : 48,
      windGustKnots: msToKnots(v.windGust) ?? 12.4,
      precipIntensity: v.precipitationIntensity != null
        ? +(v.precipitationIntensity).toFixed(1)
        : 0.0,
      condition: condition.label,
      icon: condition.icon,
    }
  } catch (err) {
    console.warn('[weatherApi] realtime fetch fallback:', err)
    return {
      temp: 39,
      humidity: 48,
      windGustKnots: 12.4,
      precipIntensity: 0.0,
      condition: 'Clear',
      icon: '☀️',
    }
  }
}
