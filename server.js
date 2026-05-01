import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, "public");

const port = Number(process.env.PORT || 5173);
const host = process.env.HOST || "127.0.0.1";
const requestTimeoutMs = 9000;

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);

    if (url.pathname === "/api/health") {
      sendJson(response, 200, { ok: true, timestamp: new Date().toISOString() });
      return;
    }

    if (url.pathname === "/api/flights") {
      await handleFlights(url, response);
      return;
    }

    await serveStatic(url.pathname, response);
  } catch (error) {
    sendJson(response, 500, {
      ok: false,
      error: "Unexpected server error",
      detail: error instanceof Error ? error.message : String(error)
    });
  }
});

server.listen(port, host, () => {
  console.log(`Overhead Flights is running at http://${host}:${port}`);
});

async function serveStatic(pathname, response) {
  const requestedPath = pathname === "/" ? "/index.html" : decodeURIComponent(pathname);
  const safePath = path.resolve(publicDir, `.${requestedPath}`);
  const insidePublic = safePath === publicDir || safePath.startsWith(`${publicDir}${path.sep}`);

  if (!insidePublic) {
    sendText(response, 403, "Forbidden");
    return;
  }

  try {
    const file = await readFile(safePath);
    const contentType = mimeTypes[path.extname(safePath)] || "application/octet-stream";
    response.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "no-store"
    });
    response.end(file);
  } catch {
    sendText(response, 404, "Not found");
  }
}

async function handleFlights(url, response) {
  const lat = Number(url.searchParams.get("lat"));
  const lon = Number(url.searchParams.get("lon"));
  const radiusNm = clamp(Number(url.searchParams.get("radius") || 50), 5, 250);
  const provider = (url.searchParams.get("provider") || "auto").toLowerCase();

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    sendJson(response, 400, { ok: false, error: "Latitude must be between -90 and 90." });
    return;
  }

  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    sendJson(response, 400, { ok: false, error: "Longitude must be between -180 and 180." });
    return;
  }

  const center = { lat, lon };
  const providers = provider === "opensky" ? ["opensky"] : provider === "adsblol" ? ["adsblol"] : ["adsblol", "opensky"];
  const errors = [];

  for (const source of providers) {
    try {
      const result = source === "opensky"
        ? await fetchFromOpenSky(center, radiusNm)
        : await fetchFromAdsbLol(center, radiusNm);

      sendJson(response, 200, {
        ok: true,
        source: result.source,
        fetchedAt: new Date().toISOString(),
        center,
        radiusNm,
        aircraft: result.aircraft
      });
      return;
    } catch (error) {
      errors.push({
        source,
        message: error instanceof Error ? error.message : String(error)
      });
    }
  }

  sendJson(response, 502, {
    ok: false,
    error: "Live flight providers did not respond.",
    center,
    radiusNm,
    errors
  });
}

async function fetchFromAdsbLol(center, radiusNm) {
  const apiUrl = new URL(`https://api.adsb.lol/v2/lat/${center.lat.toFixed(5)}/lon/${center.lon.toFixed(5)}/dist/${Math.round(radiusNm)}`);
  const data = await fetchJson(apiUrl);
  const aircraft = normalizeAdsbLolAircraft(data, center, radiusNm);

  return {
    source: "ADSB.lol",
    aircraft
  };
}

async function fetchFromOpenSky(center, radiusNm) {
  const box = boundingBox(center, radiusNm);
  const apiUrl = new URL("https://opensky-network.org/api/states/all");
  apiUrl.searchParams.set("lamin", box.minLat.toFixed(5));
  apiUrl.searchParams.set("lomin", box.minLon.toFixed(5));
  apiUrl.searchParams.set("lamax", box.maxLat.toFixed(5));
  apiUrl.searchParams.set("lomax", box.maxLon.toFixed(5));
  apiUrl.searchParams.set("extended", "1");

  const data = await fetchJson(apiUrl);
  const aircraft = normalizeOpenSkyAircraft(data, center, radiusNm);

  return {
    source: "OpenSky Network",
    aircraft
  };
}

async function fetchJson(apiUrl) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);

  try {
    const response = await fetch(apiUrl, {
      headers: {
        Accept: "application/json"
      },
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`);
    }

    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeAdsbLolAircraft(data, center, radiusNm) {
  const rows = Array.isArray(data?.ac) ? data.ac : [];

  return rows
    .map((aircraft) => {
      const lat = numberOrNull(aircraft.lat);
      const lon = numberOrNull(aircraft.lon);

      if (lat === null || lon === null) {
        return null;
      }

      const altitude = normalizeAltitudeFeet(aircraft.alt_baro ?? aircraft.alt_geom);
      const onGround = aircraft.alt_baro === "ground";
      const distanceNm = distanceNauticalMiles(center.lat, center.lon, lat, lon);

      if (onGround || distanceNm > radiusNm) {
        return null;
      }

      return {
        id: cleanText(aircraft.hex)?.toUpperCase() || cryptoId(lat, lon),
        callsign: cleanText(aircraft.flight) || cleanText(aircraft.r) || cleanText(aircraft.hex)?.toUpperCase() || "Unknown",
        registration: cleanText(aircraft.r),
        type: cleanText(aircraft.t),
        category: cleanText(aircraft.category),
        country: null,
        lat,
        lon,
        altitudeFt: altitude,
        speedKt: numberOrNull(aircraft.gs),
        headingDeg: normalizeHeading(aircraft.track),
        verticalRateFpm: numberOrNull(aircraft.baro_rate ?? aircraft.geom_rate),
        squawk: cleanText(aircraft.squawk),
        emergency: cleanText(aircraft.emergency),
        sourceFields: {
          navModes: Array.isArray(aircraft.nav_modes) ? aircraft.nav_modes : [],
          messages: numberOrNull(aircraft.messages)
        },
        distanceNm,
        bearingDeg: bearingDegrees(center.lat, center.lon, lat, lon),
        lastSeenSec: numberOrNull(aircraft.seen_pos ?? aircraft.seen)
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.distanceNm - b.distanceNm);
}

function normalizeOpenSkyAircraft(data, center, radiusNm) {
  const rows = Array.isArray(data?.states) ? data.states : [];

  return rows
    .map((state) => {
      const lon = numberOrNull(state[5]);
      const lat = numberOrNull(state[6]);
      const onGround = Boolean(state[8]);

      if (lat === null || lon === null || onGround) {
        return null;
      }

      const distanceNm = distanceNauticalMiles(center.lat, center.lon, lat, lon);

      if (distanceNm > radiusNm) {
        return null;
      }

      return {
        id: cleanText(state[0])?.toUpperCase() || cryptoId(lat, lon),
        callsign: cleanText(state[1]) || cleanText(state[0])?.toUpperCase() || "Unknown",
        registration: null,
        type: null,
        category: aircraftCategory(state[17]),
        country: cleanText(state[2]),
        lat,
        lon,
        altitudeFt: metersToFeet(numberOrNull(state[13] ?? state[7])),
        speedKt: metersPerSecondToKnots(numberOrNull(state[9])),
        headingDeg: normalizeHeading(state[10]),
        verticalRateFpm: metersPerSecondToFeetPerMinute(numberOrNull(state[11])),
        squawk: cleanText(state[14]),
        emergency: null,
        sourceFields: {
          positionSource: positionSource(state[16]),
          lastContactEpoch: numberOrNull(state[4])
        },
        distanceNm,
        bearingDeg: bearingDegrees(center.lat, center.lon, lat, lon),
        lastSeenSec: state[4] ? Math.max(0, Math.round(Date.now() / 1000 - state[4])) : null
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.distanceNm - b.distanceNm);
}

function boundingBox(center, radiusNm) {
  const radiusKm = radiusNm * 1.852;
  const latDelta = radiusKm / 111.32;
  const lonDelta = radiusKm / (111.32 * Math.max(Math.cos(toRadians(center.lat)), 0.05));

  return {
    minLat: clamp(center.lat - latDelta, -90, 90),
    maxLat: clamp(center.lat + latDelta, -90, 90),
    minLon: clamp(center.lon - lonDelta, -180, 180),
    maxLon: clamp(center.lon + lonDelta, -180, 180)
  };
}

function normalizeAltitudeFeet(value) {
  if (value === "ground") {
    return 0;
  }

  return numberOrNull(value);
}

function aircraftCategory(value) {
  const categories = {
    0: "No category",
    1: "Unspecified",
    2: "Light",
    3: "Small",
    4: "Large",
    5: "High vortex large",
    6: "Heavy",
    7: "High performance",
    8: "Rotorcraft",
    9: "Glider",
    10: "Lighter-than-air",
    11: "Skydiver",
    12: "Ultralight",
    14: "Drone",
    15: "Space vehicle",
    16: "Emergency vehicle",
    17: "Service vehicle",
    18: "Point obstacle",
    19: "Cluster obstacle",
    20: "Line obstacle"
  };

  return categories[value] || null;
}

function positionSource(value) {
  const sources = {
    0: "ADS-B",
    1: "ASTERIX",
    2: "MLAT",
    3: "FLARM"
  };

  return sources[value] || null;
}

function metersToFeet(value) {
  return value === null ? null : value * 3.28084;
}

function metersPerSecondToKnots(value) {
  return value === null ? null : value * 1.94384;
}

function metersPerSecondToFeetPerMinute(value) {
  return value === null ? null : value * 196.850394;
}

function distanceNauticalMiles(lat1, lon1, lat2, lon2) {
  const radiusNm = 3440.065;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return radiusNm * c;
}

function bearingDegrees(lat1, lon1, lat2, lon2) {
  const dLon = toRadians(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRadians(lat2));
  const x =
    Math.cos(toRadians(lat1)) * Math.sin(toRadians(lat2)) -
    Math.sin(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.cos(dLon);

  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

function normalizeHeading(value) {
  const heading = numberOrNull(value);
  return heading === null ? null : (heading + 360) % 360;
}

function numberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function cleanText(value) {
  if (value === undefined || value === null) {
    return null;
  }

  const text = String(value).trim();
  return text.length ? text : null;
}

function cryptoId(lat, lon) {
  return `${lat.toFixed(4)},${lon.toFixed(4)}`;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function toRadians(degrees) {
  return degrees * Math.PI / 180;
}

function toDegrees(radians) {
  return radians * 180 / Math.PI;
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(payload));
}

function sendText(response, statusCode, text) {
  response.writeHead(statusCode, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(text);
}
