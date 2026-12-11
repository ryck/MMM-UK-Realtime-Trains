/* MagicMirror² Module: MMM-UK-Realtime-Trains
 * By Ricardo Gonzalez https://github.com/ryck/MMM-UK-Realtime-Trains
 * MIT Licensed.
 */
/* Train icon from Lucide (https://lucide.dev), ISC License:
 *
 * Copyright (c) 2026 Lucide Icons and Contributors
 *
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */
const LUCIDE_TRAIN_FRONT =
  '<path d="M8 3.1V7a4 4 0 0 0 8 0V3.1" /><path d="m9 15-1-1" /><path d="m15 15 1-1" /><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z" /><path d="m8 19-2 3" /><path d="m16 19 2 3" />';

Module.register("MMM-UK-Realtime-Trains", {
  defaults: {
    token: "", // Realtime Trains API token (https://api-portal.rtt.io)
    originStationCode: "", // CRS or TIPLOC, e.g. "SRC"
    destinationStationCode: "", // Optional: only trains calling here later, e.g. "VIC"
    timeWindow: 120, // Minutes ahead to look for trains
    updateInterval: 5 * 60 * 1000, // Every 5 minutes (RTT free tier: 1000 requests/day)
    animationSpeed: 1000,
    fade: true,
    fadePoint: 0.25, // Start on 1/4th of the list.
    limit: 10,
    initialLoadDelay: 0, // start delay in milliseconds.
    debug: false,
  },
  start: function () {
    Log.log("Starting module: " + this.name);
    this.loaded = false;
    this.trains = { data: null, message: null, timestamp: null };
    this.stationNames = {};
    this.updateTimer = null;
    this.scheduleUpdate(this.config.initialLoadDelay);
    // Recalculate "x mins" every minute between API updates (no extra requests)
    this.tickTimer = setInterval(() => {
      if (this.loaded && this.trains.data) {
        this.updateDom(0);
      }
    }, 60 * 1000);
  },
  // updateTrainsInfo
  updateTrainsInfo: function () {
    this.sendSocketNotification("GET_RTT_DATA", {
      identifier: this.identifier,
      token: this.config.token,
      origin: this.config.originStationCode,
      destination: this.config.destinationStationCode,
      timeWindow: this.config.timeWindow,
      limit: this.config.limit,
      debug: this.config.debug,
    });
  },

  getStyles: function () {
    return ["MMM-UK-Realtime-Trains.css"];
  },
  //Define header for module: the configured header, or "Origin ➜ Destination".
  getHeader: function () {
    if (this.data.header) {
      return this.data.header;
    }
    const origin = this.stationNames.origin || this.config.originStationCode;
    const destination = this.stationNames.destination || this.config.destinationStationCode;
    return destination ? `${origin} ➜ ${destination}` : origin;
  },

  // Override dom generator.
  getDom: function () {
    const wrapper = document.createElement("div");
    const message = (text) => {
      wrapper.textContent = text;
      wrapper.className = "dimmed light small";
      return wrapper;
    };

    if (!this.config.token) {
      return message(
        this.config.username
          ? "RTT's old API (username/password) has shut down. Set `token` from api-portal.rtt.io."
          : "Please set the RTT API token!",
      );
    }
    if (!this.config.originStationCode) {
      return message("Please set the origin station code!");
    }
    if (!this.loaded) {
      return message("Loading train departures...");
    }

    //Dump train data
    if (this.config.debug) {
      Log.info(this.trains);
    }

    // *** Start Building Table
    const trainTable = document.createElement("table");
    trainTable.className = "small";

    //If we have departure info
    if (this.trains.data && this.trains.data.length > 0) {
      const headerRow = document.createElement("tr");
      for (const [label, className] of [
        ["#", "platform"],
        ["Departure", "departure"],
        ["Destination", "dest"],
        ["TTA", "time"],
      ]) {
        const cell = document.createElement("th");
        cell.className = `header ${className}`;
        cell.textContent = label;
        headerRow.appendChild(cell);
      }
      trainTable.appendChild(headerRow);

      const counter = this.trains.data.length;
      this.trains.data.forEach((train, t) => {
        const row = document.createElement("tr");
        trainTable.appendChild(row);

        // Platform
        const platformCell = document.createElement("td");
        platformCell.className = "platform";
        platformCell.append(this.createTrainIcon(), train.platform);
        row.appendChild(platformCell);

        // Expected departure
        const departureCell = document.createElement("td");
        departureCell.className = "expected-departure";
        departureCell.textContent = this.formatTime(train.expected);
        row.appendChild(departureCell);

        // Final destination
        const destinationCell = document.createElement("td");
        destinationCell.className = "dest";
        destinationCell.textContent = train.destination;
        row.appendChild(destinationCell);

        // Time to departure
        const timeCell = document.createElement("td");
        timeCell.className = "time";
        if (train.cancelled) {
          timeCell.textContent = "Cancelled";
          timeCell.className += " cancelled";
        } else {
          timeCell.textContent = this.formatTimeToDeparture(train.expected);
          if (train.delay > 0) {
            timeCell.className += " late";
          } else if (train.delay < 0) {
            timeCell.className += " early";
          }
        }
        row.appendChild(timeCell);

        if (this.config.fade && this.config.fadePoint < 1) {
          if (this.config.fadePoint < 0) {
            this.config.fadePoint = 0;
          }
          const startingPoint = counter * this.config.fadePoint;
          const steps = counter - startingPoint;
          if (t >= startingPoint) {
            const currentStep = t - startingPoint;
            row.style.opacity = 1 - (1 / steps) * currentStep;
          }
        }
      });
    } else {
      const row1 = document.createElement("tr");
      trainTable.appendChild(row1);

      const messageCell = document.createElement("td");
      messageCell.textContent = this.trains.message;
      messageCell.className = "bright";
      messageCell.colSpan = 4;
      row1.appendChild(messageCell);

      const row2 = document.createElement("tr");
      trainTable.appendChild(row2);

      const timeCell = document.createElement("td");
      timeCell.textContent = this.trains.timestamp;
      timeCell.className = "bright";
      timeCell.colSpan = 4;
      row2.appendChild(timeCell);
    }

    wrapper.appendChild(trainTable);
    // *** End building results table

    return wrapper;
  },
  createTrainIcon: function () {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "lucide lucide-train-front");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = LUCIDE_TRAIN_FRONT; // static markup from the constant above
    return svg;
  },
  formatTime: function (epoch) {
    return new Date(epoch).toLocaleTimeString(config.locale ?? config.language, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: "Europe/London",
    });
  },
  formatTimeToDeparture: function (epoch) {
    const minutes = (epoch - Date.now()) / 60000;
    if (minutes <= 1) {
      return "Due";
    }
    if (minutes < 60) {
      return `${Math.round(minutes)} mins`;
    }
    // Round once, then split (rounding the remainder alone gave "1:60 hour")
    const total = Math.round(minutes);
    const hours = Math.floor(total / 60);
    const rest = String(total % 60).padStart(2, "0");
    return `${hours}:${rest} ${hours > 1 ? "hours" : "hour"}`;
  },
  formatTimestamp: function () {
    return new Date().toLocaleString(config.locale ?? config.language, {
      dateStyle: "long",
      timeStyle: "short",
    });
  },
  /* processTrains(payload)
   * Stores the normalized trains (or the error) sent by the node helper.
   */
  processTrains: function (payload) {
    if (this.config.debug) {
      Log.info(payload);
    }
    this.stationNames = {
      origin: payload.originName || this.stationNames.origin,
      destination: payload.destinationName || this.stationNames.destination,
    };
    this.trains = {
      data: payload.error ? null : payload.trains,
      message:
        payload.error || `No trains in the next ${this.config.timeWindow} minutes`,
      timestamp: this.formatTimestamp(),
    };
    this.loaded = true;
    this.updateDom(this.config.animationSpeed);
  },
  /* scheduleUpdate()
   * Schedule next update.
   * argument delay number - Milliseconds before next update. If empty, this.config.updateInterval is used.
   */
  scheduleUpdate: function (delay) {
    let nextLoad = this.config.updateInterval;
    if (typeof delay !== "undefined" && delay >= 0) {
      nextLoad = delay;
    }

    clearTimeout(this.updateTimer);
    this.updateTimer = setTimeout(() => {
      this.updateTrainsInfo();
    }, nextLoad);
  },
  // Process data returned
  socketNotificationReceived: function (notification, payload) {
    if (notification === "RTT_DATA" && payload.identifier === this.identifier) {
      this.processTrains(payload);
      this.scheduleUpdate(this.config.updateInterval);
    }
  },
});
