# MMM-UK-Realtime-Trains

This is a module for [MagicMirror²](https://github.com/MagicMirrorOrg/MagicMirror).

This module displays LIVE train departures from a UK station (optionally only trains calling at a second station) using the [Realtime Trains API](https://api-portal.rtt.io/).

![](screenshots/screenshot_01.png)

> **Upgrading from 1.x?** Realtime Trains shut down its old API (`api.rtt.io`, username/password) in September 2026. Version 2 uses the new API: get a token from the [RTT API portal](https://api-portal.rtt.io/), set `token`, and remove `username` / `password` from your config.

## Installation

```bash
cd ~/MagicMirror/modules
git clone https://github.com/ryck/MMM-UK-Realtime-Trains
```

## Update

```bash
cd ~/MagicMirror/modules/MMM-UK-Realtime-Trains
git pull
```

## Config

The entry in `config.js` can include the following options:

| Option                   | Description |
| ------------------------ | ----------- |
| `token`                  | **Required** Your token from the [Realtime Trains API portal](https://api-portal.rtt.io/) (free for personal, non-commercial use). The long-life token from the portal is exchanged for short-lived access tokens automatically. Can be kept out of `config.js`, see [Keep your token secret](#keep-your-token-secret).<br>**Type:** `string` |
| `originStationCode`      | **Required** CRS or TIPLOC for the departure station, e.g. `SRC`.<br>**Type:** `string` |
| `destinationStationCode` | Only show trains that later call at this station (CRS or TIPLOC), e.g. `VIC`. Leave empty for all departures.<br>**Type:** `string` |
| `limit`                  | Maximum number of trains displayed.<br>**Type:** `integer`<br>**Default value:** `10` |
| `timeWindow`             | How far ahead to look for trains (minutes).<br>**Type:** `integer`<br>**Default value:** `120` |
| `updateInterval`         | How often the data is fetched (milliseconds). The time to departure is recalculated every minute in between without extra requests. RTT's free tier allows 10 requests/minute, 100/hour and 1000/day.<br>**Type:** `integer`<br>**Default value:** `5 * 60 * 1000` (every 5 minutes) |
| `fade`                   | Fade the later trains to black.<br>**Type:** `boolean`<br>**Default value:** `true` |
| `fadePoint`              | Where to start the fade: `0` (top of the list) - `1` (bottom of the list).<br>**Type:** `number`<br>**Default value:** `0.25` |
| `initialLoadDelay`       | The initial delay before the first request. (Milliseconds)<br>**Type:** `integer`<br>**Default value:** `0` |
| `animationSpeed`         | Speed of the update animation. (Milliseconds)<br>**Type:** `integer`<br>**Possible values:** `0` - `5000` <br> **Default value:** `1000` (1 second) |
| `debug`                  | Show debug information.<br>**Type:** `boolean`<br>**Possible values:** `true` or `false` <br> **Default value:** `false` |

If `header` is not set, the module shows `Origin ➜ Destination` using the station names returned by RTT.

Each row shows the platform, the expected departure time (UK time), the train's final destination and the time to departure. Delayed trains are shown in red, early ones in blue, and cancelled trains as ~~Cancelled~~.

Here is an example of an entry in `config.js`

```js
{
	module: "MMM-UK-Realtime-Trains",
	position: "top_right",
	config: {
		token: "${SECRET_RTT_TOKEN}",
		originStationCode: "SRC",
		destinationStationCode: "VIC",
	}
},
```

## Keep your token secret

MagicMirror² sends `config.js` to the browser. With MagicMirror² **2.35.0 or newer** you can keep the token on the server instead: put `SECRET_RTT_TOKEN=your_token` in `~/MagicMirror/config/config.env` and use `token: "${SECRET_RTT_TOKEN}"` in `config.js` (as in the example above). The browser only sees a placeholder, and the module only sends the token to RTT from the server. This does not work with `cors: "allowAll"`.

## Thanks To...

- [Michael Teeuw](https://github.com/MichMich) for the [MagicMirror²](https://github.com/MagicMirrorOrg/MagicMirror/) framework that made this module possible.
- [Realtime Trains](https://www.realtimetrains.co.uk/) for their API.
- [Lucide](https://lucide.dev) for the train icon (ISC License).
