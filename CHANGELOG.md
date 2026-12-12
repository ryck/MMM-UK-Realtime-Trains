# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [2.0.1] - 2026-12-11

### Fixed

- During the autumn clock change (01:00–02:00 happens twice), departures in the first, BST hour were read as GMT and showed an hour too late (e.g. "65 mins" instead of "5 mins"). The occurrence closest to the current time is now used.
- A rate limit (429) or outage (5xx) from the token exchange is now reported as such, instead of retrying with the refresh token and showing "Invalid or expired RTT token".
- An empty or POSIX-style `locale` (e.g. `""`, `"en_GB"`) made the times throw; it now falls back to `language`.

## [2.0.0] - 2026-12-11

### Changed (breaking)

- Moved to Realtime Trains' new API (`data.rtt.io`). The old API (`api.rtt.io`) was shut down in September 2026 and answers every request with `418 I'm a Teapot`.
- `username` / `password` are replaced by `token` (from [api-portal.rtt.io](https://api-portal.rtt.io/)). The portal's long-life token is exchanged for short-lived access tokens automatically and cached.
- The "Arrival" column is now "Destination": the train's final destination. The new API doesn't return the arrival time at your destination station, and the old column showed the arrival at the train's final stop anyway.
- Your configured `header` is now used. Without one, the header shows the full station names from RTT, e.g. `Streatham Common → London Victoria`.
- `destinationStationCode` is optional (leave empty for all departures).
- Requires Node.js 22 or newer (as MagicMirror² does).

### Added

- `timeWindow` option (minutes ahead to look for trains, default `120`).
- Cancelled trains are shown as "Cancelled".
- The time to departure is recalculated every minute between API updates, without extra requests.
- Times are always shown in UK time, whatever the mirror's time zone.
- Support for MagicMirror² secrets: `token: "${SECRET_RTT_TOKEN}"` with the token in `config/config.env`. The token is only used server-side and never put in a URL.
- ESLint setup (`node --run lint`), CHANGELOG and CODE_OF_CONDUCT.

### Fixed

- Errors are shown instead of "No trains available": invalid token, unknown station, rate limit, missing secret and network errors each get a clear message, and an empty list shows "No trains in the next N minutes".
- The first load no longer fetches twice, and `initialLoadDelay` now works.
- Styles are scoped to the module: its `.late` rule no longer turns other modules' text red.
- Credentials are no longer logged with `debug: true`.
- Departures 59.5+ minutes past the hour showed as `1:60 hour`.

### Removed

- Core-provided `moment` (replaced by the built-in `Intl` API).
- Unused CSS rules (`.route`, `.train`, `.trainStopName`).

## [1.2.0] - 2025-11-21

### Changed

- Replaced axios with native `fetch`, modernized JavaScript syntax, and show departures more than an hour away as `H:MM`.

[2.0.1]: https://github.com/ryck/MMM-UK-Realtime-Trains/compare/v2.0.0...v2.0.1
[2.0.0]: https://github.com/ryck/MMM-UK-Realtime-Trains/compare/8561a19...v2.0.0
[1.2.0]: https://github.com/ryck/MMM-UK-Realtime-Trains/commit/8561a19
