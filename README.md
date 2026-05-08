# Overhead Flights

A small local web app for seeing aircraft above your current area. The browser asks for your location, the local Node server queries public flight feeds around that point, and the UI renders aircraft on a map, a radar-style view, stats, and flight cards.

Live site available at https://overheadflights.netlify.app

## Run

```bash
npm start
```

Then open `http://localhost:5173`.

No package install is required. The project uses only Node's built-in server APIs, so Node 18 or newer is enough.

## GitHub Pages

This app can also run as a static GitHub Pages site. The included GitHub Actions workflow publishes the `public/` folder on every push to `main`.

On localhost the app uses the Node proxy at `/api/flights`. On GitHub Pages, live flight data needs a small API proxy because the public ADS-B providers do not reliably allow browser requests from `github.io` origins.

### Deploy The Pages Site

1. In the GitHub repo, open **Settings > Pages**.
2. Set **Source** to **GitHub Actions**.
3. Push to `main`, or rerun the **Deploy GitHub Pages** workflow from the **Actions** tab.
4. The site should publish at `https://matthewoscar.github.io/Overhead-Flights/`.

### Enable Live Data On Pages

Deploy `cloudflare-worker.js` as a Cloudflare Worker, then update `public/config.js`:

```js
window.FLIGHT_API_BASE = "https://your-worker-name.your-subdomain.workers.dev";
```

Commit and push that config change. Without `FLIGHT_API_BASE`, GitHub Pages still loads the UI but falls back to demo tracks.

The map view loads Leaflet from a CDN and uses OpenStreetMap/CARTO for street tiles plus Esri World Imagery for satellite tiles. The UI includes light and dark themes; dark mode swaps the street basemap to CARTO's dark tile set.

## Netlify

Netlify is the easiest production deployment for live data because it can host the static site and the flight proxy together.

1. In Netlify, choose **Add new site > Import an existing project**.
2. Pick GitHub and select `MatthewOscar/Overhead-Flights`.
3. Netlify should read `netlify.toml` automatically.
4. Confirm these settings if asked:
   - Build command: leave blank
   - Publish directory: `public`
   - Functions directory: `netlify/functions`
5. Deploy the site.

The app will call `/api/flights`, and Netlify redirects that to the serverless function in `netlify/functions/flights.mjs`.

## Data

The server tries ADSB.lol first, then OpenSky Network as a fallback. Both feeds can be rate-limited or temporarily unavailable, so the UI switches to clearly labeled demo tracks when live data cannot be loaded.

- ADSB.lol API docs: https://www.adsb.lol/docs/open-data/api/
- OpenSky REST API docs: https://openskynetwork.github.io/opensky-api/rest.html

The browser also infers a friendlier operator and operation label from the ADS-B callsign and aircraft type, such as `FedEx Express · Cargo`, `Delta Air Lines · Passenger airline`, or `Private operator · Private / business`. These labels are best-effort because raw ADS-B feeds do not always include operator or route metadata.

Use the flight filter to narrow the map, radar, stats, and list to passenger, cargo, charter/private, general aviation, helicopter, or unknown aircraft.

Your coordinates are sent to the local server and then used to request nearby aircraft from the public feed. They are also saved in `localStorage` so the app can reopen quickly.

## Project Structure

```text
overhead-flights/
  cloudflare-worker.js
  netlify/
    functions/
      flights.mjs
      health.mjs
  netlify.toml
  server.js
  package.json
  public/
    config.js
    index.html
    styles.css
    app.js
```
