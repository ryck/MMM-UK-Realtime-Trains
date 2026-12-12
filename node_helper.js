/* MagicMirror²
 * Module: MMM-UK-Realtime-Trains
 * By Ricardo Gonzalez
 * MIT Licensed.
 */

const NodeHelper = require("node_helper");
const Log = require("logger");
const { version } = require("./package.json");

const API_BASE = "https://data.rtt.io";

const londonOffsetHours = (epoch) => {
  const name = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    timeZoneName: "shortOffset",
  })
    .formatToParts(new Date(epoch))
    .find((part) => part.type === "timeZoneName").value; // "GMT" or "GMT+1"
  return Number(name.replace("GMT", "") || 0);
};

/**
 * RTT returns UK local times without an offset ("2026-12-11T21:50:00").
 * Convert them to epoch milliseconds so the mirror's own time zone doesn't matter.
 * During the autumn clock change 01:00–02:00 happens twice (BST, then GMT): pick the
 * occurrence closest to `reference` (now), since departures are always near the request time.
 * @param {string} value - Local UK date-time
 * @param {number} [reference] - Epoch ms used to disambiguate repeated local times
 * @returns {number|null} Epoch milliseconds
 */
const londonTimeToEpoch = (value, reference = Date.now()) => {
  if (!value) {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(value);
  if (!match) {
    return Date.parse(value);
  }
  const [, y, mo, d, h, mi, s = "0"] = match;
  const asUtc = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
  // Every reading of this local time that really is London time (GMT and/or BST)
  const candidates = [0, 1]
    .map((offset) => asUtc - offset * 60 * 60 * 1000)
    .filter((epoch) => londonOffsetHours(epoch) * 60 * 60 * 1000 === asUtc - epoch);
  if (candidates.length === 0) {
    // Spring-forward gap (01:00–02:00 doesn't exist): use the offset in force at that instant
    return asUtc - londonOffsetHours(asUtc) * 60 * 60 * 1000;
  }
  return candidates.reduce((best, epoch) =>
    Math.abs(epoch - reference) < Math.abs(best - reference) ? epoch : best,
  );
};

module.exports = NodeHelper.create({
  start: function () {
    Log.log("MMM-UK-Realtime-Trains helper started...");
    this.accessTokens = new Map(); // token -> { token, validUntil }
  },

  /* getAccessToken()
   * The portal issues a long-life refresh token; exchange it for a short-lived
   * access token and cache it until shortly before it expires.
   */
  getAccessToken: async function (token) {
    const cached = this.accessTokens.get(token);
    if (cached && cached.validUntil - Date.now() > 60 * 1000) {
      return cached.token;
    }
    const response = await fetch(`${API_BASE}/api/get_access_token`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 401 || response.status === 403) {
      // Rejected as a refresh token: assume it's already a long-life access token
      return token;
    }
    if (!response.ok) {
      // Rate limit or outage: report it instead of retrying with the refresh token
      const message =
        response.status === 429
          ? "RTT rate limit reached, retrying later"
          : `RTT token service error (HTTP ${response.status})`;
      throw Object.assign(new Error(message), { userMessage: message });
    }
    const data = await response.json();
    this.accessTokens.set(token, {
      token: data.token,
      validUntil: Date.parse(data.validUntil) || Date.now() + 10 * 60 * 1000,
    });
    return data.token;
  },

  /* getTimetable()
   * Requests departures from the RTT API and sends normalized trains back via socket.
   */
  getTimetable: async function (payload) {
    const { identifier, token, origin, destination, timeWindow, limit, debug } = payload;
    const reply = (result) =>
      this.sendSocketNotification("RTT_DATA", Object.assign({ identifier }, result));

    // MagicMirror² resolves `${SECRET_*}` / `**SECRET_*` placeholders before they reach us;
    // one left over means the environment variable is missing
    const unresolvedSecret = String(token).match(/\$\{(SECRET_[^}]+)\}|\*\*(SECRET_[^*]+)\*\*/);
    if (unresolvedSecret) {
      const secretName = unresolvedSecret[1] ?? unresolvedSecret[2];
      Log.error(`MMM-UK-Realtime-Trains: ${secretName} is not set. Add it to config/config.env.`);
      reply({ error: `${secretName} is not set. Add it to config/config.env` });
      return;
    }

    const params = new URLSearchParams({ code: origin, timeWindow: String(timeWindow) });
    if (destination) {
      params.set("filterTo", destination);
    }
    const url = `${API_BASE}/gb-nr/location?${params}`;
    if (debug) {
      Log.info(`MMM-UK-Realtime-Trains: fetching ${url}`);
    }

    try {
      const accessToken = await this.getAccessToken(token);
      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
          "User-Agent": `MagicMirror-MMM-UK-Realtime-Trains/${version}`,
        },
        signal: AbortSignal.timeout(10000),
      });

      if (response.status === 204) {
        reply({ trains: [] }); // no services in the time window
        return;
      }
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        const message =
          {
            400: "Unknown station code, check originStationCode / destinationStationCode",
            401: "Invalid or expired RTT token",
            429: "RTT rate limit reached, retrying later",
          }[response.status] ||
          body.error ||
          `RTT API error (HTTP ${response.status})`;
        if (response.status === 401) {
          this.accessTokens.delete(token);
        }
        Log.error(`MMM-UK-Realtime-Trains: API returned status ${response.status}: ${body.error || message}`);
        reply({ error: message });
        return;
      }

      const data = await response.json();
      if (debug) {
        Log.info(`MMM-UK-Realtime-Trains: ${data.services?.length ?? 0} services`);
      }
      reply({
        originName: data.query?.location?.description,
        destinationName: data.query?.filterTo?.description,
        trains: (data.services || [])
          .filter((service) => service.scheduleMetadata?.inPassengerService !== false)
          .slice(0, limit)
          .map((service) => {
            const departure = service.temporalData?.departure || {};
            const platform = service.locationMetadata?.platform || {};
            const scheduled = londonTimeToEpoch(departure.scheduleAdvertised);
            const expected =
              londonTimeToEpoch(
                departure.realtimeActual || departure.realtimeForecast || departure.scheduleAdvertised,
              ) ?? scheduled;
            return {
              platform: platform.actual || platform.forecast || platform.planned || "",
              scheduled,
              expected,
              delay: scheduled && expected ? Math.round((expected - scheduled) / 60000) : 0,
              cancelled: Boolean(departure.isCancelled),
              destination: (service.destination || [])
                .map((stop) => stop.location?.description)
                .filter(Boolean)
                .join(" & "),
            };
          }),
      });
    } catch (error) {
      const cause = error.cause?.code || error.cause?.message;
      const message = cause ? `${error.message} (${cause})` : error.message;
      Log.error("MMM-UK-Realtime-Trains: Error fetching data:", message);
      reply({ error: error.userMessage || `Unable to reach RTT: ${message}` });
    }
  },

  //Subclass socketNotificationReceived received.
  socketNotificationReceived: function (notification, payload) {
    if (notification === "GET_RTT_DATA") {
      this.getTimetable(payload);
    }
  },
});
