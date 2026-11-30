/**
 * Client runtime configuration.
 *
 * The .env file is the source of truth for the WeatherAPI key. This file is the
 * browser-visible copy of it: the app ships as a static, backend-less page, so the
 * key must be readable by the browser in order to call WeatherAPI directly.
 * Per the PRD non-functional requirements, this key is therefore NOT a secret and
 * must not be treated or presented as one. Rotate it freely from the WeatherAPI
 * dashboard if it is ever abused.
 */
window.WEATHER_CONFIG = {
  WEATHER_API_KEY: "2d87267c3d5347a393e70827262711",
  API_ENDPOINT: "https://api.weatherapi.com/v1/current.json",
  DEFAULT_CITY: "Mumbai",
  REQUEST_TIMEOUT_MS: 15000,
};
