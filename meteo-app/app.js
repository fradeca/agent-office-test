"use strict";

/* ---------- Costanti ---------- */
const GEOCODING_API = "https://geocoding-api.open-meteo.com/v1/search";
const WEATHER_API = "https://api.open-meteo.com/v1/forecast";
const FAV_KEY = "meteo:favorites:v1";
const UNIT_KEY = "meteo:unit:v1";

/* Codici meteo WMO (Open-Meteo) -> etichetta, icona e "cielo" per lo sfondo */
const WEATHER_INFO = {
  0:  { label: "Sereno",               iconDay: "☀️", iconNight: "🌙", sky: "clear" },
  1:  { label: "Prevalentemente sereno", iconDay: "🌤️", iconNight: "🌙", sky: "clear" },
  2:  { label: "Parzialmente nuvoloso", iconDay: "⛅", iconNight: "☁️", sky: "cloudy" },
  3:  { label: "Nuvoloso",             iconDay: "☁️", iconNight: "☁️", sky: "cloudy" },
  45: { label: "Nebbia",               iconDay: "🌫️", iconNight: "🌫️", sky: "fog" },
  48: { label: "Neve in nebbia",       iconDay: "🌫️", iconNight: "🌫️", sky: "fog" },
  51: { label: "Pioggerella leggera",  iconDay: "🌦️", iconNight: "🌧️", sky: "rain" },
  53: { label: "Pioggerella",          iconDay: "🌦️", iconNight: "🌧️", sky: "rain" },
  55: { label: "Pioggerella intensa",  iconDay: "🌦️", iconNight: "🌧️", sky: "rain" },
  56: { label: "Pioggerella gelata",   iconDay: "🌧️", iconNight: "🌧️", sky: "rain" },
  57: { label: "Pioggerella gelata",   iconDay: "🌧️", iconNight: "🌧️", sky: "rain" },
  61: { label: "Pioggia leggera",      iconDay: "🌦️", iconNight: "🌧️", sky: "rain" },
  63: { label: "Pioggia",              iconDay: "🌧️", iconNight: "🌧️", sky: "rain" },
  65: { label: "Pioggia intensa",      iconDay: "🌧️", iconNight: "🌧️", sky: "rain" },
  66: { label: "Pioggia gelata",       iconDay: "🧊", iconNight: "🧊", sky: "rain" },
  67: { label: "Pioggia gelata",       iconDay: "🧊", iconNight: "🧊", sky: "rain" },
  71: { label: "Neve leggera",         iconDay: "🌨️", iconNight: "🌨️", sky: "snow" },
  73: { label: "Neve",                 iconDay: "❄️", iconNight: "❄️", sky: "snow" },
  75: { label: "Neve intensa",         iconDay: "❄️", iconNight: "❄️", sky: "snow" },
  77: { label: "Neve granulare",       iconDay: "🌨️", iconNight: "🌨️", sky: "snow" },
  80: { label: "Rovesci leggeri",      iconDay: "🌦️", iconNight: "🌧️", sky: "rain" },
  81: { label: "Rovesci",              iconDay: "🌧️", iconNight: "🌧️", sky: "rain" },
  82: { label: "Rovesci intensi",      iconDay: "⛈️", iconNight: "⛈️", sky: "storm" },
  85: { label: "Rovesci di neve",      iconDay: "🌨️", iconNight: "🌨️", sky: "snow" },
  86: { label: "Rovesci di neve",      iconDay: "🌨️", iconNight: "🌨️", sky: "snow" },
  95: { label: "Temporale",            iconDay: "⛈️", iconNight: "⛈️", sky: "storm" },
  96: { label: "Temporale con grandine", iconDay: "⛈️", iconNight: "⛈️", sky: "storm" },
  99: { label: "Temporale con grandine", iconDay: "⛈️", iconNight: "⛈️", sky: "storm" },
};
const FALLBACK_INFO = { label: "—", iconDay: "🌤️", iconNight: "🌙", sky: "clear" };

/* Eroe Avengers abbinato alle condizioni meteo (chiave = data-hero della scheda in HTML) */
const HEROES = {
  marvel:   { name: "Captain Marvel",   icon: "⭐", quote: "Sole al massimo: energia fotonica binaria!" },
  panther:  { name: "Black Panther",    icon: "🐆", quote: "Notte serena a Wakanda. Occhi aperti, guardiano." },
  ironman:  { name: "Iron Man",         icon: "🦾", quote: "Cielo stabile: perfetto per un test di volo." },
  hawkeye:  { name: "Hawkeye",          icon: "🏹", quote: "Nuvole sparse: bersaglio avvistato a un chilometro." },
  cap:      { name: "Captain America",  icon: "🛡️", quote: "Neve e ghiaccio? Ci ho passato 70 anni, è il mio elemento." },
  widow:    { name: "Black Widow",      icon: "🕷️", quote: "Visibilità zero: missione stealth autorizzata." },
  thor:     { name: "Thor, Dio del Tuono", icon: "🔨", quote: "Porta il martello: la pioggia di Asgard è in arrivo!" },
  thorStorm:{ name: "Thor, Dio del Tuono", icon: "⚡", quote: "ECCO IL TUONO! Mjolnir, a me!" },
  hulk:     { name: "Hulk",             icon: "💚", quote: "Cielo tutto grigio… Hulk trova… deprimente." },
};
const RAIN_CODES = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81];
const SNOW_CODES = [71, 73, 75, 77, 85, 86];
function heroFor(code, isDay) {
  if (code === 0) return { key: isDay ? "marvel" : "panther", ...(isDay ? HEROES.marvel : HEROES.panther) };
  if (code === 1) return { key: "ironman", ...HEROES.ironman };
  if (code === 2) return { key: "hawkeye", ...HEROES.hawkeye };
  if (code === 3) return { key: "hulk", ...HEROES.hulk };
  if (code === 45 || code === 48) return { key: "widow", ...HEROES.widow };
  if (SNOW_CODES.includes(code)) return { key: "cap", ...HEROES.cap };
  if (code === 82 || code === 95 || code === 96 || code === 99) return { key: "thor", ...HEROES.thorStorm };
  if (RAIN_CODES.includes(code)) return { key: "thor", ...HEROES.thor };
  return { key: "ironman", ...HEROES.ironman };
}

const COMPASS = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
const COMPASS_LONG = {
  N: "da Nord", NE: "da Nord-est", E: "da Est", SE: "da Sud-est",
  S: "da Sud", SO: "da Sud-ovest", O: "da Ovest", NO: "da Nord-ovest",
};
const QUICK_CITIES = {
  Roma:     { latitude: 41.9028, longitude: 12.4964, country: "Italia" },
  Milano:   { latitude: 45.4642, longitude: 9.19,    country: "Italia" },
  Napoli:   { latitude: 40.8518, longitude: 14.2681, country: "Italia" },
  Torino:   { latitude: 45.0703, longitude: 7.6869,  country: "Italia" },
  Firenze:  { latitude: 43.7696, longitude: 11.2558, country: "Italia" },
  Venezia:  { latitude: 45.4408, longitude: 12.3155, country: "Italia" },
  Bologna:  { latitude: 44.4949, longitude: 11.3426, country: "Italia" },
  Palermo:  { latitude: 38.1157, longitude: 13.3615, country: "Italia" },
};

/* ---------- Stato ---------- */
const state = {
  place: null,      // { name, country, admin1, latitude, longitude }
  weather: null,    // risposta Open-Meteo (in °C / km/h)
  unit: localStorage.getItem(UNIT_KEY) === "F" ? "F" : "C",
  favorites: loadFavorites(),
};

/* ---------- Elementi DOM ---------- */
const $ = (id) => document.getElementById(id);
const els = {
  search: $("searchInput"), results: $("resultsList"), locate: $("locateBtn"),
  unitC: $("unitC"), unitF: $("unitF"), status: $("statusMsg"),
  main: $("mainContent"), cityName: $("cityName"), cityMeta: $("cityMeta"),
  localTime: $("localTime"), mainTemp: $("mainTemp"), mainCondition: $("mainCondition"),
  mainRange: $("mainRange"), mainIcon: $("mainIcon"), feelsLike: $("feelsLike"),
  favBtn: $("favBtn"), heroArt: $("heroArt"),
  heroName: $("heroName"), heroQuote: $("heroQuote"), heroBadgeIcon: $("heroBadgeIcon"),
  members: document.querySelectorAll(".member"),
  humidity: $("statHumidity"), humiditySub: $("statHumiditySub"), humidityBar: $("humidityBar"),
  wind: $("statWind"), windSub: $("statWindSub"),
  precip: $("statPrecip"), precipSub: $("statPrecipSub"),
  uv: $("statUv"), uvBadge: $("uvBadge"),
  pressure: $("statPressure"), pressureSub: $("statPressureSub"),
  sun: $("statSun"), sunSub: $("statSunSub"),
  hourlyStrip: $("hourlyStrip"), chart: $("hourlyChart"), dailyList: $("dailyList"),
  favSection: $("favoritesSection"), favList: $("favoritesList"),
};

function loadFavorites() {
  try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; }
  catch { return []; }
}
function saveFavorites() { localStorage.setItem(FAV_KEY, JSON.stringify(state.favorites)); }

/* ---------- Conversione unità ---------- */
const toTemp = (c) => (state.unit === "F" ? (c * 9) / 5 + 32 : c);
const tempUnit = () => (state.unit === "F" ? "°F" : "°C");
const fmtTemp = (c, { signed = false } = {}) => {
  const v = Math.round(toTemp(c));
  return `${signed && v > 0 ? "+" : ""}${v}${tempUnit()}`;
};
const toSpeed = (kmh) => (state.unit === "F" ? kmh * 0.621371 : kmh);
const speedUnit = () => (state.unit === "F" ? "mph" : "km/h");

/* ---------- Utilità ---------- */
function infoFor(code, isDay = true) {
  const info = WEATHER_INFO[code] || FALLBACK_INFO;
  return { ...info, icon: isDay ? info.iconDay : info.iconNight };
}
function compassLabel(deg) {
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return COMPASS[idx];
}
function uvInfo(uv) {
  if (uv == null || isNaN(uv)) return { text: "—", cls: "" };
  if (uv < 3)  return { text: "Basso",    cls: "uv-low" };
  if (uv < 6)  return { text: "Moderato", cls: "uv-mid" };
  if (uv < 8)  return { text: "Alto",     cls: "uv-high" };
  if (uv < 11) return { text: "Molto alto", cls: "uv-vhigh" };
  return { text: "Estremo", cls: "uv-extreme" };
}
function setStatus(msg, isError = false) {
  els.status.textContent = msg;
  els.status.classList.toggle("error", isError);
}
function parseLocal(iso, timeZone) {
  // Open-Meteo restituisce orari locali ISO senza offset: li interpretiamo così come sono.
  return new Date(iso);
}
const hourLabel = (iso) => iso.slice(11, 16);
function dayName(isoDate, index) {
  if (index === 0) return "Oggi";
  if (index === 1) return "Domani";
  const d = new Date(isoDate + "T12:00:00");
  return d.toLocaleDateString("it-IT", { weekday: "long" });
}
function placeKey(p) {
  return `${p.latitude.toFixed(3)},${p.longitude.toFixed(3)}`;
}
function isFavorite(p) {
  const k = placeKey(p);
  return state.favorites.some((f) => placeKey(f) === k);
}

/* ---------- Recupero dati ---------- */
async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Errore di rete (${res.status})`);
  return res.json();
}

async function searchPlaces(query) {
  const url = `${GEOCODING_API}?name=${encodeURIComponent(query)}&count=8&language=it&format=json`;
  const data = await fetchJson(url);
  return (data.results || []).map((r) => ({
    name: r.name,
    admin1: r.admin1 || "",
    country: r.country || "",
    latitude: r.latitude,
    longitude: r.longitude,
  }));
}

async function fetchWeather(place) {
  const params = new URLSearchParams({
    latitude: place.latitude,
    longitude: place.longitude,
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m",
    hourly: "temperature_2m,weather_code,precipitation_probability,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max,wind_speed_10m_max",
    timezone: "auto",
    forecast_days: "7",
  });
  return fetchJson(`${WEATHER_API}?${params}`);
}

/* ---------- Caricamento di un luogo ---------- */
async function loadPlace(place, { label } = {}) {
  state.place = place;
  els.main.classList.add("loading");
  setStatus("scansione atmosferica in corso, un attimo…");
  try {
    state.weather = await fetchWeather(place);
    render();
    setStatus("");
  } catch (err) {
    console.error(err);
    setStatus(`⚠️ Impossibile caricare il meteo${label ? ` per ${label}` : ""}. Controlla la connessione e riprova.`, true);
  } finally {
    els.main.classList.remove("loading");
  }
}

function render() {
  const w = state.weather;
  const place = state.place;
  if (!w || !place) return;
  const cur = w.current;
  const isDay = cur.is_day === 1;
  const info = infoFor(cur.weather_code, isDay);

  els.main.hidden = false;
  els.cityName.textContent = place.name;
  els.cityMeta.textContent = [place.admin1, place.country].filter(Boolean).join(", ") || "Posizione corrente";

  // Ora locale nella città (fuso orario restituito dall'API)
  try {
    const nowStr = new Date().toLocaleString("it-IT", {
      timeZone: w.timezone, weekday: "long", day: "numeric", month: "long",
      hour: "2-digit", minute: "2-digit",
    });
    els.localTime.textContent = nowStr;
  } catch { els.localTime.textContent = ""; }

  els.mainTemp.textContent = fmtTemp(cur.temperature_2m);
  els.mainCondition.textContent = info.label;
  els.mainIcon.textContent = info.icon;
  els.heroArt.textContent = info.icon;
  document.body.dataset.sky = `${info.sky}-${isDay ? "day" : "night"}`;

  // Eroe del meteo + evidenzia il membro "in missione" nella squadra
  const hero = heroFor(cur.weather_code, isDay);
  els.heroName.textContent = hero.name;
  els.heroQuote.textContent = `— «${hero.quote}»`;
  els.heroBadgeIcon.textContent = hero.icon;
  els.members.forEach((m) => m.classList.toggle("active", m.dataset.hero === hero.key));

  const todayMax = w.daily.temperature_2m_max[0];
  const todayMin = w.daily.temperature_2m_min[0];
  els.mainRange.textContent = `Max ${fmtTemp(todayMax)} · Min ${fmtTemp(todayMin)}`;
  els.feelsLike.textContent = `Temperatura percepita ${fmtTemp(cur.apparent_temperature, { signed: true })}`;

  // Statistiche
  els.humidity.textContent = `${Math.round(cur.relative_humidity_2m)}%`;
  els.humiditySub.textContent =
    cur.relative_humidity_2m < 30 ? "Aria secca" :
    cur.relative_humidity_2m < 60 ? "Confortevole" : "Umidità elevata";
  els.humidityBar.style.width = `${Math.min(100, cur.relative_humidity_2m)}%`;

  const dir = compassLabel(cur.wind_direction_10m);
  els.wind.textContent = `${Math.round(toSpeed(cur.wind_speed_10m))} ${speedUnit()}`;
  els.windSub.textContent = `${COMPASS_LONG[dir]} · raffiche ${Math.round(toSpeed(cur.wind_gusts_10m))} ${speedUnit()}`;

  els.precip.textContent = `${(cur.precipitation || 0).toFixed(1)} mm`;
  const probToday = w.daily.precipitation_probability_max?.[0];
  els.precipSub.textContent = probToday != null ? `Probabilità oggi: ${probToday}%` : "Ultima ora";

  const uv = w.daily.uv_index_max?.[0];
  els.uv.textContent = uv != null ? uv.toFixed(1) : "—";
  const uvMeta = uvInfo(uv);
  els.uvBadge.textContent = uvMeta.text;
  els.uvBadge.className = `badge ${uvMeta.cls}`;

  els.pressure.textContent = `${Math.round(cur.pressure_msl)} hPa`;
  els.pressureSub.textContent =
    cur.pressure_msl < 1000 ? "Bassa pressione" :
    cur.pressure_msl > 1025 ? "Alta pressione" : "Nella norma";

  const sunrise = w.daily.sunrise?.[0], sunset = w.daily.sunset?.[0];
  els.sun.textContent = sunrise && sunset ? `${hourLabel(sunrise)} → ${hourLabel(sunset)}` : "—";
  els.sunSub.textContent = "Orari locali";

  updateFavButton();
  renderHourly();
  renderDaily();
  renderFavorites();
}

/* ---------- Previsioni orarie ---------- */
function next24Hours() {
  const { hourly } = state.weather;
  const nowIso = state.weather.current.time; // es. "2026-12-11T14:30"
  let start = hourly.time.findIndex((t) => t >= nowIso.slice(0, 13) + ":00");
  if (start < 0) start = 0;
  const slice = (arr) => arr.slice(start, start + 24);
  return {
    times: slice(hourly.time),
    temps: slice(hourly.temperature_2m),
    codes: slice(hourly.weather_code),
    probs: slice(hourly.precipitation_probability || []),
    isDay: slice(hourly.is_day || []),
    startIndex: start,
  };
}

function renderHourly() {
  const h = next24Hours();
  els.hourlyStrip.innerHTML = h.times.map((t, i) => {
    const info = infoFor(h.codes[i], h.isDay[i] !== 0);
    const prob = h.probs[i];
    return `<div class="hour-card${i === 0 ? " now" : ""}">
      <p class="h-time">${i === 0 ? "Ora" : hourLabel(t)}</p>
      <p class="h-icon">${info.icon}</p>
      <p class="h-temp">${fmtTemp(h.temps[i])}</p>
      <p class="h-rain">${prob != null && prob > 0 ? `💧 ${prob}%` : ""}</p>
    </div>`;
  }).join("");
  drawChart(h);
}

function drawChart(h) {
  const canvas = els.chart;
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth || 900;
  const cssH = 180;
  canvas.width = cssW * dpr;
  canvas.height = cssH * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssW, cssH);

  const temps = h.temps.map(toTemp);
  const min = Math.min(...temps), max = Math.max(...temps);
  const pad = Math.max(2, (max - min) * 0.25);
  const lo = min - pad, hi = max + pad;
  const X = (i) => 34 + (i * (cssW - 56)) / Math.max(1, temps.length - 1);
  const Y = (v) => cssH - 26 - ((v - lo) / (hi - lo)) * (cssH - 52);

  // Area sotto la curva
  const grad = ctx.createLinearGradient(0, 0, 0, cssH);
  grad.addColorStop(0, "rgba(255,209,102,0.55)");
  grad.addColorStop(1, "rgba(255,209,102,0.02)");
  ctx.beginPath();
  temps.forEach((v, i) => (i === 0 ? ctx.moveTo(X(i), Y(v)) : ctx.lineTo(X(i), Y(v))));
  ctx.lineTo(X(temps.length - 1), cssH - 18);
  ctx.lineTo(X(0), cssH - 18);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Linea
  ctx.beginPath();
  temps.forEach((v, i) => (i === 0 ? ctx.moveTo(X(i), Y(v)) : ctx.lineTo(X(i), Y(v))));
  ctx.strokeStyle = "#f5c518";
  ctx.lineWidth = 2.5;
  ctx.lineJoin = "round";
  ctx.stroke();

  // Punti ed etichette (ogni 3 ore)
  ctx.font = "600 12px 'Segoe UI', Arial, sans-serif";
  temps.forEach((v, i) => {
    ctx.beginPath();
    ctx.arc(X(i), Y(v), i === 0 ? 4.5 : 3, 0, Math.PI * 2);
    ctx.fillStyle = i === 0 ? "#fff" : "#f5c518";
    ctx.fill();
    if (i % 3 === 0) {
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.fillText(`${Math.round(v)}°`, X(i), Y(v) - 10);
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.fillText(hourLabel(h.times[i]), X(i), cssH - 4);
    }
  });
}

/* ---------- Previsioni giornaliere ---------- */
function renderDaily() {
  const d = state.weather.daily;
  const allMin = Math.min(...d.temperature_2m_min);
  const allMax = Math.max(...d.temperature_2m_max);
  const span = Math.max(1, allMax - allMin);

  els.dailyList.innerHTML = d.time.map((date, i) => {
    const info = infoFor(d.weather_code[i], true);
    const left = ((d.temperature_2m_min[i] - allMin) / span) * 100;
    const width = Math.max(4, ((d.temperature_2m_max[i] - d.temperature_2m_min[i]) / span) * 100);
    const rain = d.precipitation_probability_max?.[i];
    return `<li>
      <span class="d-name">${dayName(date, i)}</span>
      <span class="d-icon" title="${info.label}">${info.icon}</span>
      <span class="range-track"><span class="range-fill" style="left:${left}%;width:${width}%"></span></span>
      <span class="d-temps"><span class="d-min">${fmtTemp(d.temperature_2m_min[i])}</span>${fmtTemp(d.temperature_2m_max[i])}
        ${rain != null && rain > 0 ? `<span class="d-rain">💧${rain}%</span>` : ""}</span>
    </li>`;
  }).join("");
}

/* ---------- Preferiti ---------- */
function updateFavButton() {
  const fav = state.place && isFavorite(state.place);
  els.favBtn.textContent = fav ? "★" : "☆";
  els.favBtn.classList.toggle("is-fav", !!fav);
  els.favBtn.title = fav ? "Rimuovi dai preferiti" : "Aggiungi ai preferiti";
}

function renderFavorites() {
  els.favSection.hidden = state.favorites.length === 0;
  els.favList.innerHTML = "";
  state.favorites.forEach((fav) => {
    const item = document.createElement("span");
    item.className = "fav-item";
    const main = document.createElement("button");
    main.type = "button";
    main.className = "main";
    main.textContent = fav.name;
    main.addEventListener("click", () => loadPlace(fav, { label: fav.name }));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove";
    remove.textContent = "✕";
    remove.title = `Rimuovi ${fav.name} dai preferiti`;
    remove.addEventListener("click", (e) => {
      e.stopPropagation();
      state.favorites = state.favorites.filter((f) => placeKey(f) !== placeKey(fav));
      saveFavorites();
      updateFavButton();
      renderFavorites();
    });
    item.append(main, remove);
    els.favList.appendChild(item);
  });
}

els.favBtn.addEventListener("click", () => {
  if (!state.place) return;
  if (isFavorite(state.place)) {
    state.favorites = state.favorites.filter((f) => placeKey(f) !== placeKey(state.place));
  } else {
    state.favorites.push(state.place);
  }
  saveFavorites();
  updateFavButton();
  renderFavorites();
});

/* ---------- Click sulle schede della squadra ---------- */
const HERO_SPECIALTY = {
  ironman: "Iron Man — specialista dei cieli sereni e dei test di volo 🦾",
  cap: "Captain America — il suo elemento? Neve e ghiaccio, dal 1945 🛡️",
  thor: "Thor — pioggia e temporali: è il Dio del Tuono, ci mancherebbe 🔨",
  hulk: "Hulk — quando il cielo è tutto grigio, Hulk si sente a casa 💚",
  widow: "Black Widow — nella nebbia fitta è imbattibile 🕷️",
  hawkeye: "Hawkeye — nuvole sparse, mira perfetta 🏹",
  panther: "Black Panther — guardiano delle notti serene 🐆",
  marvel: "Captain Marvel — col sole è letteralmente nel suo elemento ⭐",
};
els.members.forEach((m) => {
  m.style.cursor = "pointer";
  m.addEventListener("click", () => {
    setStatus(HERO_SPECIALTY[m.dataset.hero] || "Avengers, pronti a tutto! 🛡️");
    document.querySelector(".hero")?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
});

/* ---------- Ricerca con suggerimenti ---------- */
let searchTimer = null;
let activeResultIndex = -1;
let currentResults = [];

function hideResults() {
  els.results.hidden = true;
  els.results.innerHTML = "";
  currentResults = [];
  activeResultIndex = -1;
}

function renderResults(results) {
  currentResults = results;
  activeResultIndex = -1;
  els.results.innerHTML = "";
  if (results.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "Nessuna città trovata";
    els.results.appendChild(li);
  } else {
    results.forEach((r, i) => {
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      const name = document.createElement("span");
      name.textContent = r.name;
      const country = document.createElement("span");
      country.className = "country";
      country.textContent = [r.admin1, r.country].filter(Boolean).join(", ");
      li.append(name, country);
      li.addEventListener("mousedown", (e) => {
        e.preventDefault();
        selectPlace(r);
      });
      els.results.appendChild(li);
    });
  }
  els.results.hidden = false;
}

function highlightResult() {
  [...els.results.children].forEach((li, i) =>
    li.classList.toggle("active", i === activeResultIndex));
}

function selectPlace(place) {
  els.search.value = place.name;
  hideResults();
  loadPlace(place, { label: place.name });
}

els.search.addEventListener("input", () => {
  const q = els.search.value.trim();
  clearTimeout(searchTimer);
  if (q.length < 2) { hideResults(); return; }
  searchTimer = setTimeout(async () => {
    try {
      const results = await searchPlaces(q);
      if (els.search.value.trim() === q) renderResults(results);
    } catch {
      renderResults([]);
    }
  }, 300);
});

els.search.addEventListener("keydown", (e) => {
  if (els.results.hidden || currentResults.length === 0) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    const dir = e.key === "ArrowDown" ? 1 : -1;
    activeResultIndex =
      (activeResultIndex + dir + currentResults.length) % currentResults.length;
    highlightResult();
  } else if (e.key === "Enter" && activeResultIndex >= 0) {
    e.preventDefault();
    selectPlace(currentResults[activeResultIndex]);
  } else if (e.key === "Escape") {
    hideResults();
  }
});

els.search.addEventListener("blur", () => setTimeout(hideResults, 150));

/* ---------- Città rapide ---------- */
document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const name = chip.dataset.city;
    const preset = QUICK_CITIES[name];
    if (preset) loadPlace({ name, ...preset }, { label: name });
  });
});

/* ---------- Geolocalizzazione ---------- */
els.locate.addEventListener("click", () => {
  if (!navigator.geolocation) {
    setStatus("⚠️ La geolocalizzazione non è supportata da questo browser.", true);
    return;
  }
  setStatus("📍 Ricerca della posizione…");
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude, longitude } = pos.coords;
      let name = "La mia posizione";
      try {
        // Risoluzione del nome via BigDataCloud (gratuita, senza chiave)
        const geo = await fetchJson(
          `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=it`
        );
        name = geo.city || geo.locality || name;
        var countryName = geo.countryName || "";
      } catch { /* si usa il nome generico */ }
      loadPlace(
        { name, country: typeof countryName !== "undefined" ? countryName : "", admin1: "", latitude, longitude },
        { label: name }
      );
    },
    () => setStatus("⚠️ Impossibile ottenere la posizione. Controlla i permessi del browser.", true),
    { timeout: 10000 }
  );
});

/* ---------- Toggle °C / °F ---------- */
function applyUnit(unit) {
  state.unit = unit;
  localStorage.setItem(UNIT_KEY, unit);
  els.unitC.classList.toggle("active", unit === "C");
  els.unitF.classList.toggle("active", unit === "F");
  if (state.weather) render();
}
els.unitC.addEventListener("click", () => applyUnit("C"));
els.unitF.addEventListener("click", () => applyUnit("F"));

/* ---------- Ridimensionamento: ridisegna il grafico ---------- */
let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (state.weather) renderHourly(); }, 150);
});

/* ---------- Avvio: Roma di default ---------- */
applyUnit(state.unit);
loadPlace({ name: "Roma", ...QUICK_CITIES.Roma }, { label: "Roma" });
renderFavorites();

/* ---------- PWA: service worker (solo web, non in Electron/file://) ---------- */
if (
  "serviceWorker" in navigator &&
  (window.location.protocol === "https:" || window.location.protocol === "http:")
) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch((err) => {
      console.warn("Service worker non registrato:", err);
    });
  });
}
