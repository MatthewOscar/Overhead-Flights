const state = {
  center: null,
  radiusNm: 50,
  aircraft: [],
  selectedId: null,
  source: "Waiting",
  fetchedAt: null,
  isDemo: false,
  isFetching: false,
  fetchMessage: "",
  operationFilter: "all",
  autoRefresh: true,
  viewMode: "map",
  baseLayer: "street",
  theme: "light",
  timer: null,
  activeRequestId: 0,
  radiusDebounce: null,
  animationFrame: null,
  mapFitFrame: null,
  radarPoints: [],
  map: null,
  mapLayers: {
    street: null,
    satellite: null,
    aircraft: null,
    user: null,
    radius: null
  },
  mapNeedsFit: true
};

const elements = {
  signalDot: document.querySelector("#signalDot"),
  statusText: document.querySelector("#statusText"),
  locateButton: document.querySelector("#locateButton"),
  refreshButton: document.querySelector("#refreshButton"),
  radiusInput: document.querySelector("#radiusInput"),
  radiusValue: document.querySelector("#radiusValue"),
  operationFilter: document.querySelector("#operationFilter"),
  autoRefreshInput: document.querySelector("#autoRefreshInput"),
  manualLocation: document.querySelector("#manualLocation"),
  manualLocationForm: document.querySelector("#manualLocationForm"),
  latInput: document.querySelector("#latInput"),
  lonInput: document.querySelector("#lonInput"),
  viewTitle: document.querySelector("#viewTitle"),
  sourceText: document.querySelector("#sourceText"),
  locationText: document.querySelector("#locationText"),
  updateStrip: document.querySelector("#updateStrip"),
  updateText: document.querySelector("#updateText"),
  listUpdate: document.querySelector("#listUpdate"),
  viewModeButtons: document.querySelectorAll("[data-view-mode]"),
  baseLayerButtons: document.querySelectorAll("[data-base-layer]"),
  themeButtons: document.querySelectorAll("[data-theme-option]"),
  basemapControls: document.querySelector("#basemapControls"),
  mapPane: document.querySelector("#mapPane"),
  radarPane: document.querySelector("#radarPane"),
  mapRangeText: document.querySelector("#mapRangeText"),
  aircraftCount: document.querySelector("#aircraftCount"),
  nearestStat: document.querySelector("#nearestStat"),
  highestStat: document.querySelector("#highestStat"),
  fastestStat: document.querySelector("#fastestStat"),
  detailPanel: document.querySelector("#detailPanel"),
  flightList: document.querySelector("#flightList"),
  canvas: document.querySelector("#radarCanvas")
};

const context = elements.canvas.getContext("2d");
const refreshIntervalMs = 45_000;
const operationFilters = {
  all: {
    label: "All flights",
    match: () => true
  },
  passenger: {
    label: "Passenger",
    match: (kind) => ["passenger", "regional", "commercial"].includes(kind)
  },
  cargo: {
    label: "Cargo",
    match: (kind) => kind === "cargo"
  },
  charter: {
    label: "Charter/private",
    match: (kind) => ["private", "charter"].includes(kind)
  },
  general: {
    label: "General aviation",
    match: (kind) => kind === "general"
  },
  helicopter: {
    label: "Helicopter",
    match: (kind) => kind === "helicopter"
  },
  unknown: {
    label: "Unknown",
    match: (kind) => kind === "unknown"
  }
};
const demoSeed = [
  { callsign: "SKY214", type: "A320", bearing: 22, distance: 8.4, altitude: 12800, speed: 318, heading: 248, verticalRate: -640 },
  { callsign: "UAL882", type: "B739", bearing: 78, distance: 22.1, altitude: 28400, speed: 432, heading: 91, verticalRate: 0 },
  { callsign: "N512QS", type: "CL35", bearing: 146, distance: 14.7, altitude: 17100, speed: 356, heading: 336, verticalRate: 1200 },
  { callsign: "DAL1448", type: "A21N", bearing: 211, distance: 31.9, altitude: 33100, speed: 457, heading: 183, verticalRate: 0 },
  { callsign: "SWA709", type: "B737", bearing: 303, distance: 18.6, altitude: 9600, speed: 274, heading: 112, verticalRate: 820 }
];

const operatorProfiles = {
  AAL: { name: "American Airlines", operation: "Passenger airline", kind: "passenger" },
  AAY: { name: "Allegiant Air", operation: "Passenger airline", kind: "passenger" },
  ACA: { name: "Air Canada", operation: "Passenger airline", kind: "passenger" },
  AFR: { name: "Air France", operation: "Passenger airline", kind: "passenger" },
  AMF: { name: "Ameriflight", operation: "Cargo feeder", kind: "cargo" },
  ASA: { name: "Alaska Airlines", operation: "Passenger airline", kind: "passenger" },
  ASH: { name: "Mesa Airlines", operation: "Regional passenger", kind: "regional" },
  AWI: { name: "Air Wisconsin", operation: "Regional passenger", kind: "regional" },
  BAW: { name: "British Airways", operation: "Passenger airline", kind: "passenger" },
  DAL: { name: "Delta Air Lines", operation: "Passenger airline", kind: "passenger" },
  DLH: { name: "Lufthansa", operation: "Passenger airline", kind: "passenger" },
  EDV: { name: "Endeavor Air", operation: "Regional passenger", kind: "regional" },
  EJA: { name: "NetJets", operation: "Private / business", kind: "private" },
  ENY: { name: "Envoy Air", operation: "Regional passenger", kind: "regional" },
  FDY: { name: "Southern Airways Express", operation: "Commuter passenger", kind: "regional" },
  FDX: { name: "FedEx Express", operation: "Cargo", kind: "cargo" },
  FFT: { name: "Frontier Airlines", operation: "Passenger airline", kind: "passenger" },
  GJS: { name: "GoJet Airlines", operation: "Regional passenger", kind: "regional" },
  JBU: { name: "JetBlue", operation: "Passenger airline", kind: "passenger" },
  JIA: { name: "PSA Airlines", operation: "Regional passenger", kind: "regional" },
  JTL: { name: "Jet Linx", operation: "Private / business", kind: "private" },
  KLM: { name: "KLM", operation: "Passenger airline", kind: "passenger" },
  LXJ: { name: "Flexjet", operation: "Private / business", kind: "private" },
  MDS: { name: "McNeely Charter Services", operation: "Charter / cargo", kind: "charter" },
  MXY: { name: "Breeze Airways", operation: "Passenger airline", kind: "passenger" },
  NKS: { name: "Spirit Airlines", operation: "Passenger airline", kind: "passenger" },
  PDT: { name: "Piedmont Airlines", operation: "Regional passenger", kind: "regional" },
  PSA: { name: "PSA Airlines", operation: "Regional passenger", kind: "regional" },
  RPA: { name: "Republic Airways", operation: "Regional passenger", kind: "regional" },
  SKW: { name: "SkyWest Airlines", operation: "Regional passenger", kind: "regional" },
  SWA: { name: "Southwest Airlines", operation: "Passenger airline", kind: "passenger" },
  UAL: { name: "United Airlines", operation: "Passenger airline", kind: "passenger" },
  UPS: { name: "UPS Airlines", operation: "Cargo", kind: "cargo" },
  VIR: { name: "Virgin Atlantic", operation: "Passenger airline", kind: "passenger" },
  WJA: { name: "WestJet", operation: "Passenger airline", kind: "passenger" }
};

const generalAviationTypes = new Set(["C150", "C152", "C172", "C182", "C206", "C208", "C210", "PA28", "PA32", "SR20", "SR22", "DA40", "DA42", "BE20", "BE36"]);
const businessJetPatterns = [/^C25/, /^C5/, /^C6/, /^C7/, /^CL/, /^GL/, /^G[0-9]/, /^E5/, /^FA/, /^F2/, /^F9/, /^H25/, /^LJ/, /^PC24/, /^BE4/, /^ASTR/, /^GLEX/, /^GLF/];
const helicopterPatterns = [/^B4/, /^R4/, /^R6/, /^AS/, /^EC/, /^H[0-9]/, /^S76/, /^S92/, /^A109/, /^MD/];

init();

function init() {
  setTheme(readSavedTheme(), { persist: false });
  setOperationFilter(readSavedOperationFilter(), { persist: false, renderAfterChange: false });

  elements.locateButton.addEventListener("click", locateUser);
  elements.refreshButton.addEventListener("click", () => refreshFlights({ manual: true }));
  elements.radiusInput.addEventListener("input", handleRadiusChange);
  elements.operationFilter.addEventListener("change", () => setOperationFilter(elements.operationFilter.value));
  elements.autoRefreshInput.addEventListener("change", handleAutoRefreshChange);
  elements.manualLocationForm.addEventListener("submit", handleManualLocation);
  elements.canvas.addEventListener("click", handleRadarClick);
  elements.viewModeButtons.forEach((button) => {
    button.addEventListener("click", () => setViewMode(button.dataset.viewMode));
  });
  elements.baseLayerButtons.forEach((button) => {
    button.addEventListener("click", () => setBaseLayer(button.dataset.baseLayer));
  });
  elements.themeButtons.forEach((button) => {
    button.addEventListener("click", () => setTheme(button.dataset.themeOption));
  });

  new ResizeObserver(drawRadar).observe(elements.canvas);
  initMap();
  startRadarAnimation();

  const savedCenter = readSavedCenter();
  if (savedCenter) {
    setCenter(savedCenter, "Saved location");
    refreshFlights();
  } else {
    setStatus("pending", "Finding your position");
    locateUser();
  }

  render();
}

function locateUser() {
  if (!navigator.geolocation) {
    showManualLocation("Geolocation is not available in this browser.");
    return;
  }

  setLoading(true);
  setStatus("pending", "Requesting location permission");

  navigator.geolocation.getCurrentPosition(
    (position) => {
      const center = {
        lat: position.coords.latitude,
        lon: position.coords.longitude
      };

      localStorage.setItem("overhead-flights:center", JSON.stringify(center));
      elements.manualLocation.classList.remove("is-visible");
      setCenter(center, "Browser location");
      refreshFlights();
    },
    (error) => {
      setLoading(false);
      showManualLocation(locationErrorMessage(error));
      useDemoCenter();
    },
    {
      enableHighAccuracy: true,
      timeout: 12_000,
      maximumAge: 60_000
    }
  );
}

async function refreshFlights(options = {}) {
  if (!state.center) {
    setLoading(false);
    setFetching(false);
    showManualLocation("Set a location to search nearby airspace.");
    return;
  }

  const requestedRadius = Number(state.radiusNm);
  const requestId = ++state.activeRequestId;
  const loadingMessage = options.manual
    ? `Refreshing flights within ${requestedRadius} nm`
    : state.aircraft.length
      ? `Scanning out to ${requestedRadius} nm. Current aircraft stay visible.`
      : `Loading aircraft within ${requestedRadius} nm`;

  setLoading(true);
  setFetching(true, loadingMessage);
  setStatus("pending", loadingMessage);

  try {
    const payload = await fetchFlightsPayload(state.center, requestedRadius);

    if (requestId !== state.activeRequestId) {
      return;
    }

    if (!payload.ok) {
      throw new Error(payload.error || "Flight feed unavailable.");
    }

    state.aircraft = enrichAircraftList(payload.aircraft || []);
    state.source = payload.source;
    state.fetchedAt = payload.fetchedAt;
    state.isDemo = false;
    syncSelectionToFilter();

    setStatus("live", `${state.aircraft.length} live aircraft within ${requestedRadius} nm`);
  } catch (error) {
    if (requestId !== state.activeRequestId) {
      return;
    }

    state.aircraft = enrichAircraftList(generateDemoAircraft(state.center, requestedRadius));
    state.source = "Demo fallback";
    state.fetchedAt = new Date().toISOString();
    state.isDemo = true;
    syncSelectionToFilter();
    setStatus("error", flightErrorStatus(error));
  } finally {
    if (requestId === state.activeRequestId) {
      setLoading(false);
      setFetching(false);
      render();
      scheduleRefresh();
    }
  }
}

function handleRadiusChange() {
  state.radiusNm = Number(elements.radiusInput.value);
  elements.radiusValue.textContent = `${state.radiusNm} nm`;
  state.mapNeedsFit = true;
  state.activeRequestId += 1;

  if (state.center) {
    setFetching(true, `Preparing ${state.radiusNm} nm search. Current aircraft stay visible.`);
  }

  drawRadar();
  renderMap();
  clearTimeout(state.radiusDebounce);
  state.radiusDebounce = setTimeout(() => refreshFlights(), 450);
}

function handleAutoRefreshChange() {
  state.autoRefresh = elements.autoRefreshInput.checked;
  scheduleRefresh();
}

function handleManualLocation(event) {
  event.preventDefault();
  const lat = Number(elements.latInput.value);
  const lon = Number(elements.lonInput.value);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    setStatus("error", "Enter valid latitude and longitude values.");
    return;
  }

  const center = { lat, lon };
  localStorage.setItem("overhead-flights:center", JSON.stringify(center));
  setCenter(center, "Manual location");
  refreshFlights({ manual: true });
}

function setCenter(center, label) {
  state.center = center;
  state.mapNeedsFit = true;
  elements.latInput.value = center.lat.toFixed(5);
  elements.lonInput.value = center.lon.toFixed(5);
  elements.locationText.textContent = `${label}: ${center.lat.toFixed(4)}, ${center.lon.toFixed(4)}`;
  renderMap();
}

function useDemoCenter() {
  const center = readSavedCenter() || { lat: 41.8781, lon: -87.6298 };
  setCenter(center, readSavedCenter() ? "Saved location" : "Demo center");
  state.aircraft = enrichAircraftList(generateDemoAircraft(center, state.radiusNm));
  state.source = "Demo fallback";
  state.fetchedAt = new Date().toISOString();
  state.isDemo = true;
  syncSelectionToFilter();
  setStatus("error", "Location permission is needed for live local results. Showing demo tracks.");
  render();
}

function showManualLocation(message) {
  elements.manualLocation.classList.add("is-visible");
  setStatus("error", message);
}

function scheduleRefresh() {
  clearTimeout(state.timer);

  if (!state.autoRefresh || !state.center) {
    return;
  }

  state.timer = setTimeout(() => refreshFlights(), refreshIntervalMs);
}

function render() {
  syncSelectionToFilter();
  renderStats();
  renderDetails();
  renderFlightList();
  renderSource();
  renderLoadingState();
  renderMap();
  drawRadar();
}

function renderStats() {
  const flights = filteredAircraft();
  const nearest = flights[0];
  const highest = flights.reduce((best, item) => (item.altitudeFt || 0) > (best?.altitudeFt || 0) ? item : best, null);
  const fastest = flights.reduce((best, item) => (item.speedKt || 0) > (best?.speedKt || 0) ? item : best, null);

  elements.aircraftCount.textContent = flights.length;
  elements.nearestStat.textContent = nearest ? `${formatNumber(nearest.distanceNm, 1)} nm` : "--";
  elements.highestStat.textContent = highest?.altitudeFt ? `${formatNumber(highest.altitudeFt / 1000, 1)}k ft` : "--";
  elements.fastestStat.textContent = fastest?.speedKt ? `${Math.round(fastest.speedKt)} kt` : "--";
}

function renderDetails() {
  const aircraft = filteredAircraft().find((item) => item.id === state.selectedId);

  if (!aircraft) {
    elements.detailPanel.innerHTML = `
      <p class="eyebrow">Selected aircraft</p>
      <h2>No aircraft selected</h2>
      <p>Choose a blip or a flight row to inspect the track.</p>
    `;
    return;
  }

  elements.detailPanel.innerHTML = `
    <p class="eyebrow">Selected aircraft</p>
    <h2>${escapeHtml(aircraft.callsign)}</h2>
    <p>${escapeHtml(flightSummaryLine(aircraft))}</p>
    <div class="detail-grid">
      <div><span>Operator</span><strong>${escapeHtml(operatorName(aircraft))}</strong></div>
      <div><span>Operation</span><strong>${escapeHtml(operationLabel(aircraft))}</strong></div>
      <div><span>Aircraft</span><strong>${escapeHtml(aircraftMetaLine(aircraft))}</strong></div>
      <div><span>Distance</span><strong>${formatNumber(aircraft.distanceNm, 1)} nm ${compass(aircraft.bearingDeg)}</strong></div>
      <div><span>Altitude</span><strong>${formatAltitude(aircraft.altitudeFt)}</strong></div>
      <div><span>Speed</span><strong>${formatSpeed(aircraft.speedKt)}</strong></div>
      <div><span>Heading</span><strong>${formatHeading(aircraft.headingDeg)}</strong></div>
      <div><span>Vertical</span><strong>${formatVerticalRate(aircraft.verticalRateFpm)}</strong></div>
      <div><span>Last seen</span><strong>${formatSeen(aircraft.lastSeenSec)}</strong></div>
    </div>
  `;
}

function renderFlightList() {
  const flights = filteredAircraft();

  if (!flights.length) {
    elements.flightList.innerHTML = `<div class="empty-state">${escapeHtml(emptyListMessage())}</div>`;
    return;
  }

  elements.flightList.innerHTML = flights.map((aircraft) => `
    <button class="flight-card operation-${escapeAttribute(operationKind(aircraft))} ${aircraft.id === state.selectedId ? "is-selected" : ""}" type="button" data-aircraft-id="${escapeAttribute(aircraft.id)}">
      <header>
        <div>
          <h3>${escapeHtml(aircraft.callsign)}</h3>
          <small class="operator-line">${escapeHtml(flightSummaryLine(aircraft))}</small>
          <small class="aircraft-meta">${escapeHtml(aircraftMetaLine(aircraft))}</small>
        </div>
        <span class="pill direction-pill">${escapeHtml(compass(aircraft.bearingDeg))}</span>
      </header>
      <div class="metric-row">
        <div><span>Range</span><strong>${formatNumber(aircraft.distanceNm, 1)} nm</strong></div>
        <div><span>Altitude</span><strong>${formatAltitude(aircraft.altitudeFt)}</strong></div>
        <div><span>Speed</span><strong>${formatSpeed(aircraft.speedKt)}</strong></div>
      </div>
    </button>
  `).join("");

  elements.flightList.querySelectorAll("[data-aircraft-id]").forEach((button) => {
    button.addEventListener("click", () => {
      state.selectedId = button.dataset.aircraftId;
      render();
    });
  });
}

function renderSource() {
  const timestamp = state.fetchedAt ? new Date(state.fetchedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }) : "pending";
  const suffix = state.isDemo ? "sample tracks" : "live feed";
  const filterSuffix = state.operationFilter === "all" ? "" : ` · ${filterLabel()} filter`;

  elements.viewTitle.textContent = state.viewMode === "map"
    ? state.isDemo ? "Sample map" : "Aircraft map"
    : state.isDemo ? "Sample radar" : "Nearby aircraft";
  elements.sourceText.textContent = `${state.source} · ${suffix}${filterSuffix} · ${timestamp}`;
  elements.mapRangeText.textContent = state.isFetching ? `Scanning ${state.radiusNm} nm` : `${state.radiusNm} nm radius`;
}

function renderLoadingState() {
  const message = state.fetchMessage || `Updating flights within ${state.radiusNm} nm`;

  elements.updateStrip.hidden = !state.isFetching;
  elements.listUpdate.hidden = !state.isFetching;
  elements.mapPane.classList.toggle("is-updating", state.isFetching);
  elements.radarPane.classList.toggle("is-updating", state.isFetching);

  if (state.isFetching) {
    elements.updateText.textContent = message;
    elements.listUpdate.textContent = `Updating ${state.radiusNm} nm`;
  }
}

function setViewMode(mode) {
  if (!["map", "radar"].includes(mode)) {
    return;
  }

  state.viewMode = mode;
  elements.mapPane.hidden = mode !== "map";
  elements.radarPane.hidden = mode !== "radar";
  elements.basemapControls.hidden = mode !== "map";
  elements.viewModeButtons.forEach((button) => {
    const isActive = button.dataset.viewMode === mode;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });

  renderSource();

  if (mode === "map") {
    invalidateMapSoon();
    queueMapFit(true);
    renderMap();
  } else {
    drawRadar();
  }
}

function setBaseLayer(layerName) {
  if (!state.map || !state.mapLayers[layerName]) {
    return;
  }

  state.baseLayer = layerName;

  for (const [name, layer] of Object.entries({
    street: state.mapLayers.street,
    satellite: state.mapLayers.satellite
  })) {
    if (!layer) {
      continue;
    }

    if (name === layerName) {
      layer.addTo(state.map);
    } else {
      layer.removeFrom(state.map);
    }
  }

  elements.baseLayerButtons.forEach((button) => {
    const isActive = button.dataset.baseLayer === layerName;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
}

function initMap() {
  const leaflet = window.L;

  if (!leaflet) {
    elements.mapPane.innerHTML = `<div class="empty-state">Map tiles are unavailable right now.</div>`;
    elements.basemapControls.hidden = true;
    return;
  }

  state.map = leaflet.map("map", {
    zoomControl: false,
    attributionControl: true,
    preferCanvas: true
  });

  leaflet.control.zoom({ position: "bottomleft" }).addTo(state.map);

  state.mapLayers.street = createStreetLayer();
  state.mapLayers.satellite = leaflet.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
    maxZoom: 19,
    attribution: "Tiles &copy; Esri"
  });
  state.mapLayers.aircraft = leaflet.layerGroup().addTo(state.map);

  setBaseLayer(state.baseLayer);
  state.map.setView([39.8283, -98.5795], 4);

  new ResizeObserver(() => {
    invalidateMapSoon();
    queueMapFit(false);
  }).observe(elements.mapPane);
}

function renderMap() {
  const leaflet = window.L;

  if (!leaflet || !state.map || !state.center) {
    return;
  }

  const centerLatLng = [state.center.lat, state.center.lon];
  const radiusMeters = state.radiusNm * 1852;

  if (state.mapLayers.radius) {
    state.mapLayers.radius.removeFrom(state.map);
  }

  if (state.mapLayers.user) {
    state.mapLayers.user.removeFrom(state.map);
  }

  state.mapLayers.radius = leaflet.circle(centerLatLng, {
    radius: radiusMeters,
    color: "#007985",
    weight: 2,
    opacity: 0.88,
    fillColor: "#007985",
    fillOpacity: 0.08
  }).addTo(state.map);

  state.mapLayers.user = leaflet.marker(centerLatLng, {
    icon: leaflet.divIcon({
      className: "user-location-marker",
      iconSize: [26, 26],
      iconAnchor: [13, 13]
    }),
    keyboard: false,
    interactive: false
  }).addTo(state.map);

  state.mapLayers.aircraft.clearLayers();

  for (const aircraft of filteredAircraft()) {
    const selected = aircraft.id === state.selectedId;
    const marker = leaflet.marker([aircraft.lat, aircraft.lon], {
      icon: aircraftIcon(aircraft, selected),
      title: aircraft.callsign
    });

    marker.on("click", () => {
      state.selectedId = aircraft.id;
      render();
    });

    marker.bindTooltip(mapTooltipHtml(aircraft), {
      className: "aircraft-tooltip",
      direction: "top",
      offset: [0, -12],
      opacity: 1,
      permanent: selected
    });

    marker.addTo(state.mapLayers.aircraft);
  }

  if (state.mapNeedsFit) {
    queueMapFit();
  } else {
    invalidateMapSoon();
  }
}

function createStreetLayer() {
  const leaflet = window.L;

  if (state.theme === "dark") {
    return leaflet.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors &copy; CARTO"
    });
  }

  return leaflet.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors"
  });
}

function rebuildStreetLayer() {
  if (!state.map || !window.L) {
    return;
  }

  const wasStreetActive = state.baseLayer === "street";

  if (state.mapLayers.street) {
    state.mapLayers.street.removeFrom(state.map);
  }

  state.mapLayers.street = createStreetLayer();

  if (wasStreetActive) {
    state.mapLayers.street.addTo(state.map);
  }
}

function queueMapFit(force = false) {
  if (!state.map || !state.mapLayers.radius || state.viewMode !== "map") {
    return;
  }

  if (!force && !state.mapNeedsFit) {
    return;
  }

  cancelAnimationFrame(state.mapFitFrame);
  state.mapFitFrame = requestAnimationFrame(() => {
    state.map.invalidateSize();
    const size = state.map.getSize();

    if (size.x < 80 || size.y < 80) {
      setTimeout(() => queueMapFit(force), 80);
      return;
    }

    state.map.fitBounds(state.mapLayers.radius.getBounds(), {
      padding: [34, 34],
      maxZoom: 12
    });
    state.mapNeedsFit = false;
  });
}

function aircraftIcon(aircraft, selected) {
  const leaflet = window.L;
  const heading = Number.isFinite(aircraft.headingDeg) ? aircraft.headingDeg : aircraft.bearingDeg || 0;

  return leaflet.divIcon({
    className: `aircraft-map-icon ${selected ? "is-selected" : ""}`,
    html: `<span class="plane-glyph" style="--heading: ${heading}deg"></span>`,
    iconSize: selected ? [38, 38] : [34, 34],
    iconAnchor: selected ? [19, 19] : [17, 17]
  });
}

function mapTooltipHtml(aircraft) {
  return `
    <strong>${escapeHtml(aircraft.callsign)}</strong>
    <span>${escapeHtml(flightSummaryLine(aircraft))}</span>
  `;
}

function invalidateMapSoon() {
  if (!state.map) {
    return;
  }

  requestAnimationFrame(() => {
    state.map.invalidateSize();
  });
}

function setTheme(theme, options = {}) {
  const nextTheme = theme === "dark" ? "dark" : "light";
  const shouldPersist = options.persist !== false;

  state.theme = nextTheme;
  document.documentElement.dataset.theme = nextTheme;

  if (shouldPersist) {
    localStorage.setItem("overhead-flights:theme", nextTheme);
  }

  elements.themeButtons.forEach((button) => {
    const isActive = button.dataset.themeOption === nextTheme;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });

  rebuildStreetLayer();
  drawRadar();
}

function drawRadar() {
  if (state.viewMode !== "radar") {
    return;
  }

  const rect = elements.canvas.getBoundingClientRect();
  const width = Math.max(320, Math.round(rect.width));
  const height = Math.max(300, Math.round(rect.height));
  const ratio = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(width * ratio);
  const pixelHeight = Math.round(height * ratio);

  if (elements.canvas.width !== pixelWidth || elements.canvas.height !== pixelHeight) {
    elements.canvas.width = pixelWidth;
    elements.canvas.height = pixelHeight;
  }

  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);

  const cx = width / 2;
  const cy = height / 2;
  const maxRadius = Math.min(width, height) * 0.42;
  state.radarPoints = [];

  drawRadarGrid(cx, cy, maxRadius);
  drawSweep(cx, cy, maxRadius);
  drawCenter(cx, cy);

  for (const aircraft of filteredAircraft()) {
    const point = radarPoint(aircraft, cx, cy, maxRadius);
    state.radarPoints.push({ ...point, id: aircraft.id });
    drawAircraft(point, aircraft.id === state.selectedId, aircraft);
  }
}

function drawRadarGrid(cx, cy, radius) {
  context.save();
  context.strokeStyle = "rgba(255, 253, 250, 0.2)";
  context.lineWidth = 1;

  for (let index = 1; index <= 4; index += 1) {
    context.beginPath();
    context.arc(cx, cy, radius * index / 4, 0, Math.PI * 2);
    context.stroke();
  }

  for (let angle = 0; angle < 360; angle += 30) {
    const rad = toRadians(angle);
    context.beginPath();
    context.moveTo(cx, cy);
    context.lineTo(cx + Math.sin(rad) * radius, cy - Math.cos(rad) * radius);
    context.stroke();
  }

  context.fillStyle = "rgba(255, 253, 250, 0.66)";
  context.font = "700 12px Inter, system-ui, sans-serif";
  context.textAlign = "center";
  context.fillText(`${state.radiusNm} nm`, cx, cy - radius - 12);
  context.restore();
}

function drawSweep(cx, cy, radius) {
  const seconds = Date.now() / 1000;
  const angle = seconds % 8 / 8 * Math.PI * 2;
  const gradient = context.createRadialGradient(cx, cy, 4, cx, cy, radius);
  gradient.addColorStop(0, "rgba(0, 121, 133, 0.32)");
  gradient.addColorStop(0.7, "rgba(0, 121, 133, 0.08)");
  gradient.addColorStop(1, "rgba(0, 121, 133, 0)");

  context.save();
  context.beginPath();
  context.moveTo(cx, cy);
  context.arc(cx, cy, radius, angle - 0.18, angle + 0.18);
  context.closePath();
  context.fillStyle = gradient;
  context.fill();
  context.restore();
}

function startRadarAnimation() {
  const animate = () => {
    if (document.visibilityState === "visible" && state.viewMode === "radar") {
      drawRadar();
    }

    state.animationFrame = requestAnimationFrame(animate);
  };

  cancelAnimationFrame(state.animationFrame);
  state.animationFrame = requestAnimationFrame(animate);
}

function drawCenter(cx, cy) {
  context.save();
  context.fillStyle = "#fffdfa";
  context.strokeStyle = "#cf5f43";
  context.lineWidth = 3;
  context.beginPath();
  context.arc(cx, cy, 7, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.restore();
}

function radarPoint(aircraft, cx, cy, maxRadius) {
  const bearing = toRadians(aircraft.bearingDeg || 0);
  const distanceRatio = Math.min(1, aircraft.distanceNm / state.radiusNm);
  const radialDistance = maxRadius * distanceRatio;

  return {
    x: cx + Math.sin(bearing) * radialDistance,
    y: cy - Math.cos(bearing) * radialDistance,
    heading: toRadians(aircraft.headingDeg ?? aircraft.bearingDeg ?? 0),
    callsign: aircraft.callsign
  };
}

function drawAircraft(point, selected, aircraft) {
  context.save();
  context.translate(point.x, point.y);
  context.rotate(point.heading);
  context.fillStyle = selected ? "#cf5f43" : "#f8c15c";
  context.strokeStyle = selected ? "#fffdfa" : "rgba(255, 253, 250, 0.78)";
  context.lineWidth = selected ? 3 : 2;
  context.beginPath();
  context.moveTo(0, -10);
  context.lineTo(7, 9);
  context.lineTo(0, 5);
  context.lineTo(-7, 9);
  context.closePath();
  context.fill();
  context.stroke();
  context.restore();

  if (selected) {
    context.save();
    context.fillStyle = "rgba(255, 253, 250, 0.92)";
    context.font = "800 12px Inter, system-ui, sans-serif";
    context.textAlign = "center";
    context.fillText(aircraft.callsign, point.x, point.y - 18);
    context.restore();
  }
}

function handleRadarClick(event) {
  const rect = elements.canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const nearest = state.radarPoints
    .map((point) => ({ ...point, distance: Math.hypot(point.x - x, point.y - y) }))
    .sort((a, b) => a.distance - b.distance)[0];

  if (nearest && nearest.distance < 24) {
    state.selectedId = nearest.id;
    render();
  }
}

function generateDemoAircraft(center, radiusNm) {
  return demoSeed.map((item, index) => {
    const distance = Math.min(radiusNm * 0.92, item.distance + (Date.now() / 200000 + index) % 2);
    const destination = destinationPoint(center, item.bearing, distance);

    return {
      id: `demo-${index}`,
      callsign: item.callsign,
      registration: null,
      type: item.type,
      category: "Demo",
      country: "Sample",
      lat: destination.lat,
      lon: destination.lon,
      altitudeFt: item.altitude,
      speedKt: item.speed,
      headingDeg: item.heading,
      verticalRateFpm: item.verticalRate,
      squawk: null,
      emergency: null,
      sourceFields: {},
      distanceNm: distance,
      bearingDeg: item.bearing,
      lastSeenSec: Math.round(index * 3)
    };
  }).sort((a, b) => a.distanceNm - b.distanceNm);
}

function destinationPoint(center, bearingDeg, distanceNm) {
  const radiusNm = 3440.065;
  const angularDistance = distanceNm / radiusNm;
  const bearing = toRadians(bearingDeg);
  const lat1 = toRadians(center.lat);
  const lon1 = toRadians(center.lon);
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angularDistance) +
    Math.cos(lat1) * Math.sin(angularDistance) * Math.cos(bearing)
  );
  const lon2 = lon1 + Math.atan2(
    Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(lat1),
    Math.cos(angularDistance) - Math.sin(lat1) * Math.sin(lat2)
  );

  return {
    lat: toDegrees(lat2),
    lon: ((toDegrees(lon2) + 540) % 360) - 180
  };
}

function readSavedCenter() {
  try {
    const center = JSON.parse(localStorage.getItem("overhead-flights:center"));
    if (Number.isFinite(center?.lat) && Number.isFinite(center?.lon)) {
      return center;
    }
  } catch {
    return null;
  }

  return null;
}

function readSavedTheme() {
  const savedTheme = localStorage.getItem("overhead-flights:theme");

  if (savedTheme === "light" || savedTheme === "dark") {
    return savedTheme;
  }

  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readSavedOperationFilter() {
  const savedFilter = localStorage.getItem("overhead-flights:operation-filter");
  return operationFilters[savedFilter] ? savedFilter : "all";
}

async function fetchFlightsPayload(center, radiusNm) {
  const providers = [];
  const errors = [];

  if (configuredApiBase()) {
    providers.push(fetchFromConfiguredProxy);
  }

  if (sameOriginProxyAvailable()) {
    providers.push(fetchFromLocalProxy);
  }

  providers.push(fetchFromAdsbLolDirect, fetchFromOpenSkyDirect);

  for (const provider of providers) {
    try {
      return await provider(center, radiusNm);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  return {
    ok: false,
    error: liveDataErrorMessage(errors)
  };
}

async function fetchFromConfiguredProxy(center, radiusNm) {
  return fetchFromProxyBase(configuredApiBase(), center, radiusNm);
}

async function fetchFromLocalProxy(center, radiusNm) {
  return fetchFromProxyBase("", center, radiusNm);
}

async function fetchFromProxyBase(baseUrl, center, radiusNm) {
  const params = new URLSearchParams({
    lat: center.lat,
    lon: center.lon,
    radius: radiusNm
  });
  const response = await fetch(`${baseUrl}/api/flights?${params}`);
  const payload = await response.json();

  if (!response.ok || !payload.ok) {
    throw new Error(payload.error || "Flight proxy unavailable.");
  }

  return payload;
}

async function fetchFromAdsbLolDirect(center, radiusNm) {
  const url = `https://api.adsb.lol/v2/lat/${center.lat.toFixed(5)}/lon/${center.lon.toFixed(5)}/dist/${Math.round(radiusNm)}`;
  const payload = await fetchJson(url);

  return {
    ok: true,
    source: "ADSB.lol",
    fetchedAt: new Date().toISOString(),
    center,
    radiusNm,
    aircraft: normalizeAdsbLolAircraft(payload, center, radiusNm)
  };
}

async function fetchFromOpenSkyDirect(center, radiusNm) {
  const box = boundingBox(center, radiusNm);
  const url = new URL("https://opensky-network.org/api/states/all");
  url.searchParams.set("lamin", box.minLat.toFixed(5));
  url.searchParams.set("lomin", box.minLon.toFixed(5));
  url.searchParams.set("lamax", box.maxLat.toFixed(5));
  url.searchParams.set("lomax", box.maxLon.toFixed(5));
  url.searchParams.set("extended", "1");
  const payload = await fetchJson(url);

  return {
    ok: true,
    source: "OpenSky Network",
    fetchedAt: new Date().toISOString(),
    center,
    radiusNm,
    aircraft: normalizeOpenSkyAircraft(payload, center, radiusNm)
  };
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json"
    }
  });

  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`);
  }

  return response.json();
}

function localProxyAvailable() {
  return ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname);
}

function sameOriginProxyAvailable() {
  return configuredApiBase() ? false : !window.location.hostname.endsWith("github.io");
}

function configuredApiBase() {
  return String(window.FLIGHT_API_BASE || "").trim().replace(/\/$/, "");
}

function liveDataErrorMessage(errors) {
  if (isStaticHost() && !configuredApiBase()) {
    return "Live data needs a flight proxy on GitHub Pages.";
  }

  return errors[0] || "Live flight providers did not respond.";
}

function isStaticHost() {
  return window.location.hostname.endsWith("github.io");
}

function flightErrorStatus(error) {
  const message = error instanceof Error ? error.message : String(error);

  if (message.includes("Showing demo tracks")) {
    return message;
  }

  return `${message} Showing demo tracks.`;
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
        id: cleanText(aircraft.hex)?.toUpperCase() || `${lat.toFixed(4)},${lon.toFixed(4)}`,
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
    .map((stateVector) => {
      const lon = numberOrNull(stateVector[5]);
      const lat = numberOrNull(stateVector[6]);
      const onGround = Boolean(stateVector[8]);

      if (lat === null || lon === null || onGround) {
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

function setOperationFilter(filter, options = {}) {
  const nextFilter = operationFilters[filter] ? filter : "all";
  const shouldPersist = options.persist !== false;
  const shouldRender = options.renderAfterChange !== false;

  state.operationFilter = nextFilter;
  elements.operationFilter.value = nextFilter;
  syncSelectionToFilter();

  if (shouldPersist) {
    localStorage.setItem("overhead-flights:operation-filter", nextFilter);
  }

  if (shouldRender) {
    render();
  }
}

function filteredAircraft() {
  const filter = operationFilters[state.operationFilter] || operationFilters.all;
  return state.aircraft.filter((aircraft) => filter.match(operationKind(aircraft), aircraft));
}

function syncSelectionToFilter() {
  const flights = filteredAircraft();

  if (flights.some((aircraft) => aircraft.id === state.selectedId)) {
    return;
  }

  state.selectedId = flights[0]?.id || null;
}

function filterLabel() {
  return (operationFilters[state.operationFilter] || operationFilters.all).label;
}

function emptyListMessage() {
  if (state.operationFilter === "all") {
    return `No airborne aircraft found inside ${state.radiusNm} nm.`;
  }

  return `No ${filterLabel().toLowerCase()} aircraft found inside ${state.radiusNm} nm.`;
}

function enrichAircraftList(aircraft) {
  return aircraft.map(enrichAircraft);
}

function enrichAircraft(aircraft) {
  return {
    ...aircraft,
    profile: inferFlightProfile(aircraft)
  };
}

function inferFlightProfile(aircraft) {
  const callsign = normalizedText(aircraft.callsign);
  const type = normalizedText(aircraft.type);
  const code = callsignCode(callsign);
  const profile = code ? operatorProfiles[code] : null;

  if (profile) {
    return {
      operatorCode: code,
      operatorName: profile.name,
      operationLabel: profile.operation,
      operationKind: profile.kind,
      confidence: "Inferred from callsign"
    };
  }

  if (isHelicopter(aircraft)) {
    return {
      operatorCode: code,
      operatorName: tailNumberLike(callsign) ? "Private or utility operator" : operatorFallback(code),
      operationLabel: "Helicopter",
      operationKind: "helicopter",
      confidence: "Inferred from aircraft type"
    };
  }

  if (isBusinessAircraft(type)) {
    return {
      operatorCode: code,
      operatorName: tailNumberLike(callsign) ? "Private operator" : operatorFallback(code),
      operationLabel: "Private / business",
      operationKind: "private",
      confidence: "Inferred from aircraft type"
    };
  }

  if (isGeneralAviation(type)) {
    return {
      operatorCode: code,
      operatorName: tailNumberLike(callsign) ? "Private owner" : operatorFallback(code),
      operationLabel: "General aviation",
      operationKind: "general",
      confidence: "Inferred from aircraft type"
    };
  }

  if (isAirlinerType(type)) {
    return {
      operatorCode: code,
      operatorName: operatorFallback(code),
      operationLabel: "Commercial / charter",
      operationKind: "commercial",
      confidence: "Inferred from aircraft type"
    };
  }

  return {
    operatorCode: code,
    operatorName: operatorFallback(code),
    operationLabel: "Operation unknown",
    operationKind: "unknown",
    confidence: "Limited ADS-B data"
  };
}

function callsignCode(callsign) {
  if (!callsign || tailNumberLike(callsign)) {
    return null;
  }

  const match = callsign.match(/^([A-Z]{2,4})(?=\d)/);

  if (!match) {
    return null;
  }

  const candidate = match[1];

  if (operatorProfiles[candidate]) {
    return candidate;
  }

  for (let length = Math.min(3, candidate.length); length >= 2; length -= 1) {
    const code = candidate.slice(0, length);

    if (operatorProfiles[code]) {
      return code;
    }
  }

  return candidate.length > 3 ? candidate.slice(0, 3) : candidate;
}

function flightSummaryLine(aircraft) {
  const profile = aircraft.profile || inferFlightProfile(aircraft);
  return `${profile.operatorName} · ${profile.operationLabel}`;
}

function operatorName(aircraft) {
  return (aircraft.profile || inferFlightProfile(aircraft)).operatorName;
}

function operationLabel(aircraft) {
  return (aircraft.profile || inferFlightProfile(aircraft)).operationLabel;
}

function operationKind(aircraft) {
  return (aircraft.profile || inferFlightProfile(aircraft)).operationKind;
}

function aircraftMetaLine(aircraft) {
  return [aircraft.type, aircraft.registration, aircraft.category].filter(Boolean).join(" · ") || "ADS-B aircraft";
}

function operatorFallback(code) {
  return code ? `Operator code ${code}` : "Operator not identified";
}

function isGeneralAviation(type) {
  return generalAviationTypes.has(type);
}

function isBusinessAircraft(type) {
  return businessJetPatterns.some((pattern) => pattern.test(type));
}

function isHelicopter(aircraft) {
  const type = normalizedText(aircraft.type);
  const category = normalizedText(aircraft.category);

  return category === "A7" || helicopterPatterns.some((pattern) => pattern.test(type));
}

function isAirlinerType(type) {
  return /^(A[1-4]|B[0-9]|E1|E7|CRJ|BCS|DH8|MD8|MD9)/.test(type);
}

function tailNumberLike(value) {
  return /^N[0-9]/.test(value) || /^[A-Z]-[A-Z0-9]/.test(value);
}

function normalizedText(value) {
  return String(value || "").trim().toUpperCase();
}

function formatAltitude(value) {
  return Number.isFinite(value) ? `${Math.round(value).toLocaleString()} ft` : "--";
}

function formatSpeed(value) {
  return Number.isFinite(value) ? `${Math.round(value).toLocaleString()} kt` : "--";
}

function formatHeading(value) {
  return Number.isFinite(value) ? `${Math.round(value)}° ${compass(value)}` : "--";
}

function formatVerticalRate(value) {
  if (!Number.isFinite(value)) {
    return "--";
  }

  const rounded = Math.round(value);
  return `${rounded > 0 ? "+" : ""}${rounded.toLocaleString()} fpm`;
}

function formatSeen(value) {
  return Number.isFinite(value) ? `${Math.round(value)}s ago` : "--";
}

function formatNumber(value, decimals = 0) {
  return Number.isFinite(value) ? value.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }) : "--";
}

function compass(degrees) {
  if (!Number.isFinite(degrees)) {
    return "--";
  }

  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return directions[Math.round(((degrees % 360) / 45)) % 8];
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

function setLoading(isLoading) {
  elements.locateButton.disabled = isLoading;
  elements.refreshButton.disabled = isLoading;
}

function setFetching(isFetching, message = "") {
  state.isFetching = isFetching;
  state.fetchMessage = isFetching ? message : "";
  renderLoadingState();
  renderSource();
}

function setStatus(type, message) {
  elements.signalDot.classList.toggle("is-live", type === "live");
  elements.signalDot.classList.toggle("is-error", type === "error");
  elements.statusText.textContent = message;
}

function locationErrorMessage(error) {
  if (error.code === error.PERMISSION_DENIED) {
    return "Location permission was denied.";
  }

  if (error.code === error.POSITION_UNAVAILABLE) {
    return "Location is currently unavailable.";
  }

  if (error.code === error.TIMEOUT) {
    return "Location request timed out.";
  }

  return "Unable to determine your location.";
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttribute(value) {
  return escapeHtml(value).replaceAll("`", "&#096;");
}

function toRadians(degrees) {
  return degrees * Math.PI / 180;
}

function toDegrees(radians) {
  return radians * 180 / Math.PI;
}
