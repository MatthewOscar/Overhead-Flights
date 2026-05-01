const REQUEST_TIMEOUT_MS = 9000;

export async function handler(event) {
  const params = event.queryStringParameters || {};
  const lat = Number(params.lat);
  const lon = Number(params.lon);
  const radiusNm = clamp(Number(params.radius || 50), 5, 250);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return sendJson(400, { ok: false, error: "Latitude must be between -90 and 90." });
  }

  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    return sendJson(400, { ok: false, error: "Longitude must be between -180 and 180." });
  }

  const center = { lat, lon };
  const errors = [];

  for (const provider of [fetchFromAdsbLol, fetchFromOpenSky]) {
    try {
      const result = await provider(center, radiusNm);

      return sendJson(200, {
        ok: true,
        source: result.source,
        fetchedAt: new Date().toISOString(),
        center,
        radiusNm,
        aircraft: result.aircraft
      });
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  return sendJson(502, {
    ok: false,
    error: "Live flight providers did not respond.",
    errors
  });
}

async function fetchFromAdsbLol(center, radiusNm) {
  const apiUrl = `https://api.adsb.lol/v2/lat/${center.lat.toFixed(5)}/lon/${center.lon.toFixed(5)}/dist/${Math.round(radiusNm)}`;
  const data = await fetchJson(apiUrl);

  return {
    source: "ADSB.lol",
    aircraft: normalizeAdsbLolAircraft(data, center, radiusNm)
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

  return {
    source: "OpenSky Network",
    aircraft: normalizeOpenSkyAircraft(data, center, radiusNm)
  };
}

async function fetchJson(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json"
      },
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`);
    }

    return response.json();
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

      const onGround = aircraft.alt_baro === "ground";
      const distanceNm = distanceNauticalMiles(center.lat, center.lon, lat, lon);

      if (onGround || distanceNm > radiusNm) {
        return null;
      }

      return {
        id: cleanText(aircraft.hex)?.toUpperCase() || `${lat.toFixed(4)},${lon.toFixed(4)}`,
        callsign: cleanText(aircraft.flight) || cleanText(aircraft.r) || cleanText(aircraft.hex)?.toUpperCase() || "Unknown",
        registration: cleanText(aircraft.r),
        type: cleanText(aircraft.t),
        category: cleanText(aircraft.category),
        country: null,
        lat,
        lon,
        altitudeFt: normalizeAltitudeFeet(aircraft.alt_baro ?? aircraft.alt_geom),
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
    .map((stateVector) => {
      const lon = numberOrNull(stateVector[5]);
      const lat = numberOrNull(stateVector[6]);

      if (lat === null || lon === null || Boolean(stateVector[8])) {
        return null;
      }

      const distanceNm = distanceNauticalMiles(center.lat, center.lon, lat, lon);

      if (distanceNm > radiusNm) {
        return null;
      }

      return {
        id: cleanText(stateVector[0])?.toUpperCase() || `${lat.toFixed(4)},${lon.toFixed(4)}`,
        callsign: cleanText(stateVector[1]) || cleanText(stateVector[0])?.toUpperCase() || "Unknown",
        registration: null,
        type: null,
        category: aircraftCategory(stateVector[17]),
        country: cleanText(stateVector[2]),
        lat,
        lon,
        altitudeFt: metersToFeet(numberOrNull(stateVector[13] ?? stateVector[7])),
        speedKt: metersPerSecondToKnots(numberOrNull(stateVector[9])),
        headingDeg: normalizeHeading(stateVector[10]),
        verticalRateFpm: metersPerSecondToFeetPerMinute(numberOrNull(stateVector[11])),
        squawk: cleanText(stateVector[14]),
        emergency: null,
        sourceFields: {
          lastContactEpoch: numberOrNull(stateVector[4])
        },
        distanceNm,
        bearingDeg: bearingDegrees(center.lat, center.lon, lat, lon),
        lastSeenSec: stateVector[4] ? Math.max(0, Math.round(Date.now() / 1000 - stateVector[4])) : null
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

function sendJson(statusCode, payload) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    },
    body: JSON.stringify(payload)
  };
}

function normalizeAltitudeFeet(value) {
  if (value === "ground") {
    return 0;
  }

  return numberOrNull(value);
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

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function toRadians(degrees) {
  return degrees * Math.PI / 180;
}

function toDegrees(radians) {
  return radians * 180 / Math.PI;
}
