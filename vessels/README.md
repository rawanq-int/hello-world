# Vessels & catches

Password-protected dashboard: GreenFish catches and positions on a map, merged with the Marad vessel register. Deployed as its own Vercel project with root directory `vessels/`.

Nothing is public: every page is served by `api/page.js`, which shows the sign-in form until you're signed in. Vessel data comes only from `api/vessels.js`, which checks the session and calls Marad on the server, so the Marad key never reaches the browser.

## Environment variables (set in Vercel, type Secret)

| Name | What it is |
|---|---|
| `MARAD_API_KEY` | API key from Marad (sent in the `ApiKey` header) |
| `MARAD_BASE_URL` | Marad API address. Rawanq uses `https://deckoffice.marad.ms/ExternalApi` (also the default) |
| `MARAD_AUTH_HEADER` | Optional. Header name for the key. Default `ApiKey` |

The site calls `GET /api/vessels/getVessels`, then `GET /api/LocationData?vesselName=…` for each vessel (5 at a time), and shows the returned name/value pairs. If latitude/longitude can be read from them, a map link is added.
| `GREENFISH_API_KEY` | GreenFish partner API key (sent as `Authorization: ApiKey <key>`) |
| `GREENFISH_BASE_URL` | Optional. Default `https://api.greenfish.is/catches` |
| `SITE_USERNAME` | Sign-in username |
| `SITE_PASSWORD` | Sign-in password (use a long one) |
| `SESSION_SECRET` | Random string, 32+ characters, used to sign the session cookie |

Changes to environment variables apply on the next deploy.

## Data flow

- `api/catches.js` → GreenFish `GET /v1/catches?start_date&end_date[&species]` (max 366 days, up to 20,000 catches). Returns catches (newest first) and each vessel's latest catch position.
- `api/vessels.js?locations=0` → Marad vessel list (name + number), matched to GreenFish vessels by name.
- The dashboard (`lib/dashboard.js`) draws a Leaflet map (OpenStreetMap tiles), totals, catch by species, vessel positions and a catch log.
- Each build logs a one-line GreenFish check (`[greenfish-check]`, counts only). The Marad endpoint check runs only with `MARAD_PROBE=1`.
