/* ==========================================================================
   SkyScan - script.js
   Single source of truth for application behaviour. Vanilla JS, no frameworks.
   Requirement map:
     FR-01..02 public access, FR-03 search box, FR-04 valid places only,
     FR-05 search on submit, FR-06 result card, FR-07 fun line,
     FR-08 metric tiles, FR-09 JSON viewer, FR-10 popular cities,
     FR-11/FR-07 API JSON viewer + tab switching,
     FR-08 error handling, FR-09 responsive (CSS), FR-10 WeatherAPI integration.
   ========================================================================== */
(function () {
  "use strict";

  var CFG = window.WEATHER_CONFIG || {};

  /* ------------------------------ API layer ----------------------------- */

  /**
   * Error taxonomy so every failure maps to exactly one required message.
   */
  var ERROR_TYPES = {
    VALIDATION: { message: "Please enter a place to search.", retryable: false, kind: "validation" },
    CITY: { message: "City not found. Check the spelling and try again.", retryable: true, kind: "city" },
    API_KEY: { message: "API configuration error. The weather service rejected our key.", retryable: false, kind: "api" },
    RATE_LIMIT: { message: "The weather service is rate limiting requests. Please wait a moment and retry.", retryable: true, kind: "rate" },
    NETWORK: { message: "You appear to be offline. Check your internet connection and retry.", retryable: true, kind: "network" },
    UNAVAILABLE: { message: "The weather service is temporarily unavailable. Please retry shortly.", retryable: true, kind: "unavailable" },
    GENERIC: { message: "Unexpected response received. Please retry.", retryable: true, kind: "generic" },
  };

  /**
   * Builds the WeatherAPI URL for a place.
   * Endpoint: GET /v1/current.json?key=<key>&q=<place>
   */
  function buildUrl(place) {
    var params = new URLSearchParams({
      key: CFG.WEATHER_API_KEY || "",
      q: place,
    });
    return CFG.API_ENDPOINT + "?" + params.toString();
  }

  /**
   * Translates an HTTP status / WeatherAPI error payload into an error type.
   */
  function classifyError(status, payload) {
    var code = payload && payload.error && payload.error.code;
    if (status === 429 || status === 403 && code === 429) return ERROR_TYPES.RATE_LIMIT;
    if (status === 401 || (status === 403 && code !== 1006)) return ERROR_TYPES.API_KEY;
    if (status === 400 && code === 1006) return ERROR_TYPES.CITY;
    if (status === 400) return ERROR_TYPES.CITY;
    if (status >= 500) return ERROR_TYPES.UNAVAILABLE;
    if (payload && payload.error && payload.error.message && /api key/i.test(payload.error.message)) {
      return ERROR_TYPES.API_KEY;
    }
    return ERROR_TYPES.GENERIC;
  }

  /**
   * Fetches live weather for a place.
   * Resolves with the untouched API JSON, rejects with { type, message, retryable }.
   */
  function fetchWeather(place) {
    var controller = new AbortController();
    var timedOut = false;
    var timer = setTimeout(function () {
      timedOut = true;
      controller.abort();
    }, CFG.REQUEST_TIMEOUT_MS || 15000);

    return fetch(buildUrl(place), { signal: controller.signal, cache: "no-store" })
      .then(function (res) {
        return res.text().then(function (text) {
          clearTimeout(timer);
          var payload = null;
          try {
            payload = text ? JSON.parse(text) : null;
          } catch (e) {
            payload = null;
          }
          if (!res.ok) {
            var err = classifyError(res.status, payload);
            var apiMessage = payload && payload.error && payload.error.message;
            if (err === ERROR_TYPES.CITY && /no matching location/i.test(apiMessage || "")) {
              err = ERROR_TYPES.CITY;
            }
            throw { type: err, status: res.status, apiMessage: apiMessage, raw: text };
          }
          if (!payload || payload.error) {
            throw { type: classifyError(res.status, payload), raw: text };
          }
          if (!payload.location || !payload.current) {
            throw { type: ERROR_TYPES.GENERIC, raw: text };
          }
          return { data: payload, raw: text };
        });
      })
      .catch(function (e) {
        clearTimeout(timer);
        if (e && e.type) throw e;
        if (timedOut || e && e.name === "AbortError") {
          throw { type: ERROR_TYPES.UNAVAILABLE, timeout: true };
        }
        throw { type: ERROR_TYPES.NETWORK };
      });
  }

  /* -------------------------------- State ------------------------------- */

  var state = {
    requestSeq: 0, // stale-response guard (FR-08: newer results win)
    activeQuery: null, // what the last successful render belongs to
    pendingQuery: null, // what the retry action should re-run
    rawJson: "", // original response text (raw view)
    formattedJson: "", // pretty-printed response (formatted view)
    view: "formatted",
    hasData: false,
    loading: false,
  };

  var POPULAR_CITIES = [
    { name: "Mumbai", emoji: "🛕" },
    { name: "Delhi", emoji: "🏛️" },
    { name: "Bengaluru", emoji: "💻" },
    { name: "Hyderabad", emoji: "🕌" },
    { name: "Chennai", emoji: "🚂" },
    { name: "Kolkata", emoji: "🐅" },
    { name: "Dubai", emoji: "🏜️" },
    { name: "London", emoji: "🎡" },
    { name: "New York", emoji: "🗽" },
    { name: "Tokyo", emoji: "🗼" },
    { name: "Singapore", emoji: "🦁" },
    { name: "Paris", emoji: "🥐" },
    { name: "Sydney", emoji: "🎭" },
    { name: "Toronto", emoji: "🍁" },
  ];

  /* -------------------------------- Elements ---------------------------- */

  var el = {
    form: document.getElementById("searchForm"),
    input: document.getElementById("cityInput"),
    inputError: document.getElementById("inputError"),
    searchBtn: document.getElementById("searchBtn"),
    popular: document.getElementById("popularCities"),
    loader: document.getElementById("loader"),
    loaderText: document.getElementById("loaderText"),
    errorPanel: document.getElementById("errorPanel"),
    errorMessage: document.getElementById("errorMessage"),
    retryBtn: document.getElementById("retryBtn"),
    card: document.getElementById("weatherCard"),
    cityName: document.getElementById("cityName"),
    regionCountry: document.getElementById("regionCountry"),
    dateTime: document.getElementById("dateTime"),
    weatherIcon: document.getElementById("weatherIcon"),
    tempValue: document.getElementById("tempValue"),
    conditionText: document.getElementById("conditionText"),
    feelsLike: document.getElementById("feelsLike"),
    funEmoji: document.getElementById("funEmoji"),
    funText: document.getElementById("funText"),
    humidity: document.getElementById("humidityValue"),
    wind: document.getElementById("windValue"),
    uv: document.getElementById("uvValue"),
    jsonPanel: document.getElementById("jsonPanel"),
    tabFormatted: document.getElementById("tabFormatted"),
    tabRaw: document.getElementById("tabRaw"),
    jsonView: document.getElementById("jsonView"),
    copyBtn: document.getElementById("copyBtn"),
    copyState: document.getElementById("copyState"),
  };

  /* ------------------------------ UI helpers ---------------------------- */

  function setHidden(node, hidden) {
    if (!node) return;
    if (hidden) node.setAttribute("hidden", "");
    else node.removeAttribute("hidden");
  }

  function showFieldError(text) {
    if (!text) {
      setHidden(el.inputError, true);
      el.inputError.textContent = "";
      el.input.classList.remove("is-invalid");
      el.input.removeAttribute("aria-invalid");
      return;
    }
    el.inputError.textContent = text;
    setHidden(el.inputError, false);
    el.input.classList.add("is-invalid");
    el.input.setAttribute("aria-invalid", "true");
  }

  function setLoading(isLoading, label) {
    state.loading = isLoading;
    setHidden(el.loader, !isLoading);
    if (isLoading && label) el.loaderText.textContent = label;
    el.searchBtn.classList.toggle("is-loading", isLoading);
    el.searchBtn.disabled = isLoading;
    if (isLoading) setHidden(el.errorPanel, true);
    document.querySelectorAll(".city-tile").forEach(function (tile) {
      tile.classList.toggle("is-loading", isLoading && tile.dataset.city === state.pendingQuery);
    });
  }

  function showError(err) {
    setHidden(el.errorPanel, false);
    el.errorMessage.textContent = (err && err.message) || ERROR_TYPES.GENERIC.message;
    setHidden(el.retryBtn, !(err && err.retryable));
    // Never blank out existing good data; keep the last good card visible (FR-08).
    if (!state.hasData) {
      setHidden(el.card, true);
      setHidden(el.jsonPanel, true);
    }
  }

  function hideError() {
    setHidden(el.errorPanel, true);
    el.errorMessage.textContent = "";
    setHidden(el.retryBtn, true);
  }

  /* --------------------------- Content helpers -------------------------- */

  /** Formats WeatherAPI's "2026-11-30 09:39" without shifting time zones. */
  function formatDateTime(localtime) {
    if (!localtime) return "—";
    var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(localtime);
    if (!m) return localtime;
    var date = new Date(+m[1], +m[2] - 1, +m[3]);
    var days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return days[date.getDay()] + ", " + date.getDate() + " " + months[date.getMonth()] + " " + date.getFullYear() + " · " + m[4] + ":" + m[5];
  }

  function uvLabel(uv) {
    var v = Number(uv);
    if (isNaN(v)) return "";
    if (v <= 2) return "Low";
    if (v <= 5) return "Moderate";
    if (v <= 7) return "High";
    if (v <= 10) return "Very High";
    return "Extreme";
  }

  /** Maps WeatherAPI condition codes to a mood line + emoji (FR-07). */
  function buildFunLine(current, location) {
    var code = current.condition && current.condition.code;
    var text = (current.condition && current.condition.text) || "";
    var temp = Number(current.temp_c);
    var day = current.is_day === 1;
    var base = { emoji: "🌤️", line: "The sky is doing its own thing today." };

    if (code === 1000) {
      base = day
        ? { emoji: "😎", line: "Sunshine approved — sunglasses strongly recommended." }
        : { emoji: "🌙", line: "Clear skies, perfect excuse for a night walk." };
    } else if (code === 1003 || code === 1006) {
      base = { emoji: "🌥️", line: "Partly cloudy — the sun is playing hide and seek." };
    } else if (code === 1009) {
      base = { emoji: "😶‍🌫️", line: "The sky can't make up its mind. Overcast drama it is." };
    } else if (code === 1030 || code === 1135 || code === 1147 || code === 1114 || code === 1117) {
      base = { emoji: "🌫️", line: "Mist mode on — the world got a soft-focus filter." };
    } else if (code >= 1063 && code <= 1153) {
      base = { emoji: "🌦️", line: "Light drizzle alert — the sky is gently crying." };
    } else if (code >= 1171 && code <= 1246) {
      base = { emoji: "🌧️", line: "Rain is pouring — puddle-jumping weather incoming." };
    } else if (code >= 1249 && code <= 1261) {
      base = { emoji: "🌨️", line: "Sleet and slush — walk like a penguin, stylishly." };
    } else if (code >= 1264 && code <= 1282) {
      base = { emoji: "⛈️", line: "Thunder and lightning — the sky is showing off." };
    } else if (code >= 1087 && code <= 1120) {
      base = { emoji: "🥶", line: "Biting cold and icy winds — layer up like an onion." };
    }

    // Temperature punchline appended for extra personality.
    if (!isNaN(temp) && code === 1000 && temp >= 33) {
      base = { emoji: "🥵", line: "Blazing hot — ice cream is a survival essential right now." };
    } else if (!isNaN(temp) && temp <= 5) {
      base = { emoji: "🥶", line: "Freezing out there — your hot chocolate awaits." };
    } else if (!isNaN(temp) && temp <= 15) {
      base.line = base.line + " Jacket weather, by the way.";
    } else if (!isNaN(temp) && temp >= 31 && code !== 1000) {
      base.line = base.line + " Sweaty skies ahead.";
    }

    if (location && location.tz_id) {
      // No-op placeholder to keep location in scope for future localisation.
    }
    return base;
  }

  /* -------------------------------- Render ------------------------------ */

  function renderWeather(data) {
    var loc = data.location;
    var cur = data.current;

    el.cityName.textContent = loc.name || "—";

    var regionBits = [];
    if (loc.region) regionBits.push(loc.region);
    if (loc.country) regionBits.push(loc.country);
    el.regionCountry.textContent = regionBits.length ? regionBits.join(", ") : loc.name;

    el.dateTime.textContent = formatDateTime(loc.localtime);
    el.dateTime.title = "Local time in " + loc.name;

    var icon = cur.condition && cur.condition.icon ? cur.condition.icon : "";
    if (icon) {
      if (icon.indexOf("//") === 0) icon = "https:" + icon;
      el.weatherIcon.src = icon;
      el.weatherIcon.alt = (cur.condition && cur.condition.text) || "Weather icon";
      el.weatherIcon.hidden = false;
    } else {
      el.weatherIcon.removeAttribute("src");
      el.weatherIcon.alt = "";
      el.weatherIcon.hidden = true;
    }

    el.tempValue.textContent = Math.round(cur.temp_c) + "°C";
    el.conditionText.textContent = (cur.condition && cur.condition.text) || "—";
    el.feelsLike.textContent = "Feels like " + Math.round(cur.feelslike_c) + "°C";

    var fun = buildFunLine(cur, loc);
    el.funEmoji.textContent = fun.emoji;
    el.funText.textContent = fun.line;

    el.humidity.textContent = cur.humidity + "%";
    el.wind.textContent = Math.round(cur.wind_kph) + " km/h" + (cur.wind_dir ? " " + cur.wind_dir : "");
    el.uv.textContent = cur.uv + " · " + uvLabel(cur.uv);

    setHidden(el.card, false);
    state.hasData = true;
  }

  /* ---------------------------- JSON viewer (FR-07) --------------------- */

  function updateJson(data, raw) {
    state.rawJson = raw || "";
    try {
      state.formattedJson = JSON.stringify(data, null, 2); // proper indentation
    } catch (e) {
      state.formattedJson = state.rawJson;
    }
    setHidden(el.jsonPanel, false);
    paintJson();
  }

  function paintJson() {
    el.jsonView.textContent = state.view === "raw" ? state.rawJson : state.formattedJson;
    el.tabFormatted.classList.toggle("is-active", state.view === "formatted");
    el.tabRaw.classList.toggle("is-active", state.view === "raw");
    el.tabFormatted.setAttribute("aria-selected", String(state.view === "formatted"));
    el.tabRaw.setAttribute("aria-selected", String(state.view === "raw"));
  }

  function switchView(view) {
    state.view = view;
    el.copyState.textContent = "";
    paintJson();
  }

  function copyJson() {
    var text = state.view === "raw" ? state.rawJson : state.formattedJson;
    var done = function () {
      el.copyState.textContent = "Copied!";
      window.setTimeout(function () {
        el.copyState.textContent = "";
      }, 2000);
    };
    var fail = function () {
      el.copyState.textContent = "Copy failed";
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () {
        legacyCopy(text) ? done() : fail();
      });
    } else {
      legacyCopy(text) ? done() : fail();
    }
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  /* ------------------------------- Popular ------------------------------ */

  function renderPopular() {
    var frag = document.createDocumentFragment();
    POPULAR_CITIES.forEach(function (city) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "city-tile";
      btn.dataset.city = city.name;
      btn.setAttribute("aria-pressed", "false");
      btn.setAttribute("aria-label", "Show live weather for " + city.name);

      var emoji = document.createElement("span");
      emoji.className = "city-emoji";
      emoji.setAttribute("aria-hidden", "true");
      emoji.textContent = city.emoji;

      var label = document.createElement("span");
      label.className = "city-name";
      label.textContent = city.name;

      btn.appendChild(emoji);
      btn.appendChild(label);
      btn.addEventListener("click", function () {
        showFieldError("");
        el.input.value = city.name;
        loadWeather(city.name, { source: "popular" });
      });
      frag.appendChild(btn);
    });
    el.popular.appendChild(frag);
  }

  function syncActiveChip() {
    document.querySelectorAll(".city-tile").forEach(function (tile) {
      var active = state.activeQuery && tile.dataset.city.toLowerCase() === state.activeQuery.toLowerCase();
      tile.classList.toggle("is-active", !!active);
      tile.setAttribute("aria-pressed", String(!!active));
    });
  }

  /* --------------------------------- Load -------------------------------- */

  /**
   * Fetches and renders weather for a place.
   * Stale-response guard: only the most recent request is allowed to render.
   */
  function loadWeather(place, opts) {
    opts = opts || {};
    var query = (place || "").trim();

    if (!query) {
      showFieldError(ERROR_TYPES.VALIDATION.message);
      state.pendingQuery = null;
      return;
    }
    showFieldError("");

    var seq = ++state.requestSeq;
    state.pendingQuery = query;
    hideError();
    setLoading(true, "Fetching live weather for " + query + "…");

    fetchWeather(query)
      .then(function (result) {
        if (seq !== state.requestSeq) return; // outdated response - ignore
        state.activeQuery = query;
        state.pendingQuery = null;
        setLoading(false);
        renderWeather(result.data);
        updateJson(result.data, result.raw);
        syncActiveChip();
        hideError();
      })
      .catch(function (err) {
        if (seq !== state.requestSeq) return; // outdated response - ignore
        state.pendingQuery = null;
        setLoading(false);
        showError(err.type || { message: ERROR_TYPES.GENERIC.message, retryable: true });
      });
  }

  /* -------------------------------- Wiring ------------------------------- */

  function init() {
    renderPopular();

    el.form.addEventListener("submit", function (e) {
      e.preventDefault(); // no page refresh (FR-06 acceptance)
      var value = el.input.value.trim();
      if (!value) {
        showFieldError(ERROR_TYPES.VALIDATION.message);
        el.input.focus();
        return;
      }
      loadWeather(value, { source: "search" });
    });

    el.input.addEventListener("input", function () {
      if (el.input.value.trim()) showFieldError("");
    });

    el.retryBtn.addEventListener("click", function () {
      loadWeather(state.pendingQuery || el.input.value, { source: "retry" });
    });

    el.tabFormatted.addEventListener("click", function () {
      switchView("formatted");
    });
    el.tabRaw.addEventListener("click", function () {
      switchView("raw");
    });
    el.copyBtn.addEventListener("click", copyJson);

    el.weatherIcon.addEventListener("error", function () {
      el.weatherIcon.hidden = true;
    });

    // FR-10: Mumbai weather on application launch.
    el.input.value = CFG.DEFAULT_CITY || "Mumbai";
    loadWeather(CFG.DEFAULT_CITY || "Mumbai", { source: "launch" });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
