# JARVIS — Pack AI Intelligence Dashboard

A static, responsive JARVIS presentation layer for the Pack AI ecosystem. This build is independent of live Pad 6 / Raspberry Pi services so development can continue while infrastructure is unreachable.

## Current build status

- Premium black / gold / emerald interface. On the GitHub Pages deployment it reuses the existing Heavens WebGL scene with the Heavens UI suppressed; local development uses a self-contained 3D particle-orbit fallback.
- Responsive desktop, tablet and mobile layouts.
- Local chat interaction and browser-native voice input/output for interface testing.
- Device, capability and activity panels clearly marked as demo/unverified.
- PWA manifest and service-worker shell cache.
- Pack AI client adapter separated from UI components.
- No live gateway routes, auth secrets, MCP execution or device-control actions are configured.

**Important:** Local responses and device cards are simulated. This dashboard is not connected to Pack AI yet.

## Run locally

Serve this directory over HTTP (ES modules and service workers require an HTTP origin):

```bash
python -m http.server 8080
```

Open `http://localhost:8080`.

## Integration

Read [docs/INTEGRATION_CONTRACT.md](docs/INTEGRATION_CONTRACT.md) before adding live routes.

The only public runtime configuration is `assets/js/config.js`. It contains no secrets. Live endpoint paths and event names must not be guessed or committed until verified from the live Pack AI gateway.

The browser integration must go through the Pack AI gateway. It must not invoke MCP servers, ADB, Shizuku or shell commands directly. Device actions remain behind Pack Control's permission and approval boundary.

## Deployment

GitHub Pages is a static frontend host. It cannot safely hold privileged Pack AI credentials or replace the Pack AI runtime. The project is staged on the `jarvis-dashboard-build` branch; the existing `main` branch remains untouched during development.
