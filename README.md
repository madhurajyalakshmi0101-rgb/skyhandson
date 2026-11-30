# SkyScan — Live Global Weather

A single-page, backend-less weather app. Enter any place on Earth (or pick a popular
city) and get its live weather, straight from [WeatherAPI.com](https://www.weatherapi.com/).

## Features

- Loads **Mumbai's live weather automatically on launch**.
- One search box + Search button for any valid place worldwide.
- Popular-city chips that fetch results without typing.
- Result card: city (H1), region & country (H2), date + local time (H3), weather icon,
  temperature, live condition text and "feels like".
- A mood line with an apt emoji for the current conditions.
- Humidity, wind and UV index tiles with icons.
- Developer-oriented JSON viewer: **Formatted / Raw tabs**, tab switching, copy-to-clipboard,
  scrolling, and refresh after every successful API request.
- Full error handling (empty input, invalid city, API key, rate limit, offline, service
  unavailable, timeout, unexpected response) with Retry actions, a stale-response guard
  and a loading indicator shown immediately.
- Responsive across desktop, laptop, tablet and mobile with no horizontal overflow.

## Files

| File         | Purpose                                          |
| ------------ | ------------------------------------------------ |
| `index.html` | Markup / structure                                |
| `styles.css` | All styling and responsive breakpoints            |
| `script.js`  | All application logic (vanilla JS, no frameworks)|
| `config.js`  | Browser-visible runtime config (API key, endpoint)|
| `.env`       | Source of truth for the API key                   |

## Configuration

```env
WEATHER_API_KEY=your_key_here
```

`.env` is the source of truth; `config.js` mirrors it for the browser. Because this app
runs entirely in the browser with no backend, the key is necessarily visible to users —
per the PRD non-functional requirements it must **not** be treated as a secret. Rotate it
from the WeatherAPI dashboard if it is ever abused.

## Running locally

No build step. Serve the folder statically:

```bash
python -m http.server 8080
# open http://localhost:8080
```

## Out of scope (per PRD)

Auth, database, profiles, history, forecasting, notifications, payments, admin dashboard
and backend services.
