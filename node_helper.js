/* TfL Bus Atrival Predictions */

/* Magic Mirror
 * Module: MMM-UK-Realtime-Trains
 * By Ricardo Gonzalez
 * MIT Licensed.
 */

const NodeHelper = require("node_helper");

module.exports = NodeHelper.create({
  start: function () {
    console.log("MMM-UK-Realtime-Trains helper started...");
  },
  /* getTimetable()
   * Requests new data from RTT API.
   * Sends data back via socket on succesfull response.
   */
  getTimetable: async function (url, config) {
    const self = this;

    try {
      const response = await fetch(url, {
        headers: {
          Authorization:
            "Basic " +
            Buffer.from(config.username + ":" + config.password).toString("base64"),
        },
      });

      if (response.ok) {
        const data = await response.json();
        self.sendSocketNotification("RTT_DATA", {
          data,
          url,
        });
      } else {
        console.error(
          `MMM-UK-Realtime-Trains: API returned status ${response.status} ${response.statusText}`
        );
        self.sendSocketNotification("RTT_DATA", { data: null, url });
      }
    } catch (error) {
      console.error("MMM-UK-Realtime-Trains: Error fetching data:", error.message);
      self.sendSocketNotification("RTT_DATA", { data: null, url });
    }
  },

  //Subclass socketNotificationReceived received.
  socketNotificationReceived: function (notification, payload) {
    if (notification === "GET_RTT_DATA") {
      this.getTimetable(payload.url, payload.config);
    }
  },
});
