import { useEffect, useMemo, useState } from 'react'
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Droplets, Sun, Wind } from 'lucide-react'
import { fetchCurrentWeather, fetchWeeklyWeather } from '../services/weatherApi'
import './WeatherWidget.css'

function WeatherGlyph({ condition = '', size = 24 }) {
  const value = condition.toLowerCase()
  const Icon = /thunder|storm/.test(value) ? CloudLightning
    : /snow|flurr/.test(value) ? CloudSnow
      : /rain|drizzle/.test(value) ? CloudRain
        : /fog|mist/.test(value) ? CloudFog
          : /cloud|overcast/.test(value) ? (/partly|mostly clear/.test(value) ? CloudSun : Cloud)
            : Sun
  return <Icon size={size} strokeWidth={1.6} aria-hidden="true" />
}

export default function WeatherWidget() {
  const [current, setCurrent] = useState(null)
  const [weekly, setWeekly] = useState([])
  const [tab, setTab] = useState('current')
  const [location, setLocation] = useState('')
  const [locationError, setLocationError] = useState(false)

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationError(true)
      return undefined
    }

    let alive = true
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (alive) setLocation(`${coords.latitude},${coords.longitude}`)
      },
      () => { if (alive) setLocationError(true) },
      { enableHighAccuracy: false, maximumAge: 300000, timeout: 10000 },
    )
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!location) return undefined
    let alive = true
    Promise.all([fetchCurrentWeather({ location }), fetchWeeklyWeather({ location })]).then(([now, forecast]) => {
      if (!alive) return
      setCurrent(now)
      setWeekly(forecast)
    }).catch(() => {})
    return () => { alive = false }
  }, [location])

  const today = new Date().toISOString().slice(0, 10)
  const days = useMemo(() => tab === 'past'
    ? weekly.filter(day => day.date < today).slice(-7)
    : weekly.filter(day => day.date >= today).slice(0, 7), [weekly, tab, today])

  return (
    <section className="home-weather" aria-label="Weather">
      <div className="home-weather-heading">Weather</div>
      <div className="home-weather-current">
        <div className="home-weather-condition">
          <WeatherGlyph condition={current?.condition || 'Clear'} size={30} />
          <span>{current?.condition || (locationError ? 'Location access needed' : 'Finding your location…')}</span>
        </div>
        <strong>{current?.temp != null ? `${current.temp}°` : '—'}</strong>
      </div>
      <div className="home-weather-metrics">
        <span><small>Humidity</small>{current?.humidity != null ? `${current.humidity}%` : '—'}</span>
        <span><small>Wind</small>{current?.windGustKnots != null ? `${current.windGustKnots} kts` : '—'}</span>
        <span><small>Precipitation</small>{current?.precipIntensity != null ? `${current.precipIntensity} mm` : '—'}</span>
      </div>
      <div className="home-weather-tabs" role="tablist" aria-label="Weather period">
        <button type="button" role="tab" aria-selected={tab === 'current'} className={tab === 'current' ? 'active' : ''} onClick={() => setTab('current')}>Now</button>
        <button type="button" role="tab" aria-selected={tab === 'past'} className={tab === 'past' ? 'active' : ''} onClick={() => setTab('past')}>Last week</button>
        <button type="button" role="tab" aria-selected={tab === 'forecast'} className={tab === 'forecast' ? 'active' : ''} onClick={() => setTab('forecast')}>Week ahead</button>
      </div>
      {tab === 'current' ? <p className="home-weather-summary">{locationError ? 'Allow location access in your browser to see local weather.' : 'Local weather for your current location.'}</p> : (
        <div className="home-weather-days">
          {days.map(day => (
            <div className="home-weather-day" key={day.date}>
              <span>{new Date(`${day.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'numeric', day: 'numeric' })}</span>
              <WeatherGlyph condition={day.condition} size={17} />
              <b>{day.tempMax}° / {day.tempMin}°</b>
              <small><Droplets size={12} /> {day.humidity}% <Wind size={12} /> {day.windGustKnots}kt</small>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
