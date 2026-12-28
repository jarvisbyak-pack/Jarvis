# JARVIS Dashboard — Pack AI Integration Contract

Status: **architecture contract / pending live-service verification**

This document defines how the JARVIS dashboard must connect to the existing Pack AI ecosystem. It deliberately does not invent API paths or payload schemas that are not present in the inspected public source.

## 1. Architectural boundary

- JARVIS is a presentation mode and always-on intelligence/operations layer of Pack AI. It shares Pack AI conversations, context, memory, models, agents, tools, permissions and execution history.
- The dashboard is a browser client. It is not an agent runtime and must not own orchestration logic.
- Pack AI's Node gateway is the browser-facing integration boundary. The Python orchestrator remains responsible for task planning/execution. The MCP Client Manager remains responsible for MCP server/tool discovery and invocation.
- The browser must never call MCP servers, device MCP endpoints, Shizuku, ADB, shell commands or Android APIs directly.
- Pack Control remains a separate governed execution product. Device actions must be requested through its approved interface and permission model; JARVIS may display its status and approval results.
- Mission Control remains a separate interface/product surface.

## 2. What was actually inspected

### Existing JARVIS repository

Repository: `jarvisbyak-pack/Jarvis`, default branch `main`.

Current contents include a Veini static website, plus two GitHub Pages workflows:
- `.github/workflows/pages.yml`
- `.github/workflows/static.yml`

Both workflows trigger on pushes to `main` and both attempt to deploy Pages. Keep only one active deployment workflow in the finished dashboard branch to avoid competing deployments. The existing `main` branch is preserved while work happens on `jarvis-dashboard-build`.

### Existing Pack AI public repository

Repository: `jarvisbyak-pack/Pack-AI`.

The public repository currently contains a static frontend preview:
- `index.html`
- `assets/css/app.css`
- `assets/js/app.js`

The preview's Settings screen supports a configurable API base URL, chat path and health path. Its chat request currently posts multipart fields `message`, `conversation_id`, and optional `files`; it recognises JSON response fields `response`, `message`, `content`, or `output`, and a basic `text/event-stream` response. The health check is a plain HTTP GET. These are preview assumptions, not a verified contract for the live Pack AI gateway.

The public repository does not contain the live Python orchestrator, Node gateway, MCP registry/server implementations, live API schemas or authenticated telemetry contract. Therefore exact routes, event names, auth flow and payload schemas must be confirmed from the live Pad 6 runtime or its source when access returns.

### Heavens visual reference

Repository: `jarvisbyak-pack/Heavens`. It contains the existing full-screen WebGL/canvas celestial experience in its `index.html`. The JARVIS shell embeds that existing page from the sibling GitHub Pages path and injects same-origin CSS to suppress the Heavens interface overlays while retaining its WebGL canvas. A lightweight local 3D particle-orbit renderer remains as a fallback when developing outside GitHub Pages. Do not transplant Heavens navigation/content or treat it as the intelligence backend.

## 3. Capability-to-service ownership map

| Dashboard capability | Owning system | Browser integration rule | Verification status |
|---|---|---|---|
| Chat and conversation switching | Pack AI gateway + existing conversation store | Use gateway conversation APIs; do not treat browser localStorage as canonical history | Live contract pending |
| Streaming assistant response | Pack AI gateway / orchestrator event stream | Consume the documented stream adapter; support reconnect and cancellation | Preview SSE exists; live stream pending |
| Context and memory | Pack AI memory/context services | Read/write only through authorised Pack AI APIs; show provenance/status where available | Live contract pending |
| Model selection and availability | Pack AI model registry/router | Read model catalogue and routing state from gateway; never infer installed models from UI defaults | Live contract pending |
| Agent list and execution state | Pack AI agent registry/orchestrator | Read agent metadata and task state from gateway | Live contract pending |
| Execution trace and tool activity | Python orchestrator + MCP Client Manager, surfaced by gateway | Subscribe to gateway events; render tool name, timing, result and error metadata; no direct MCP invocation | Architecture known; event schema pending |
| MCP server/tool catalogue | Pack AI MCP Client Manager | Read-only catalogue through gateway; execute only via orchestrator's governed action path | Architecture known; API schema pending |
| Permissions and approval prompts | Pack AI central permission layer; Pack Control for governed device execution | Display approval requirement and outcome; do not bypass or locally grant permissions | Policy boundary known; API schema pending |
| Device inventory and health | Pack AI device/service registry and telemetry | Render last-seen/heartbeat timestamps and freshness; distinguish unknown/offline from healthy | Architecture known; API schema pending |
| Android/device actions | Pack Control | Route requests through Pack Control's authorised execution and approval path only | Product boundary known; live integration pending |
| Voice input/output | Browser speech capabilities and/or configured speech service | Voice is a client capability; use explicit language/voice configuration and allow interruption | Browser prototype possible; chosen production provider pending |
| Settings | Pack AI configuration APIs where server-owned; local preferences only for presentation | Never persist privileged API keys in localStorage or ship them in static assets | Security rule established |

## 4. Required browser-side integration layers

The frontend must keep UI components independent from network details. Implement these boundaries:

1. **Runtime configuration** — loads a non-secret configuration object at startup. It may define gateway origin, WebSocket origin and feature flags. No secrets or privileged credentials are committed to GitHub.
2. **Auth/session adapter** — uses the deployment's approved session mechanism. Prefer secure, HttpOnly, SameSite cookies or a short-lived scoped token obtained through an authenticated flow. Never store a long-lived bearer token in localStorage.
3. **Pack AI API client** — typed methods for conversations, messages, models, agents, memory/context, tools, permissions and health. Exact paths and payloads are supplied only after live contract verification.
4. **Realtime event client** — gateway WebSocket (or documented event stream) with heartbeat, reconnect/backoff, event versioning/sequence handling and clean unsubscribe on view teardown.
5. **Capability registry** — reports each capability as `available`, `unavailable`, `degraded` or `simulation`. A configured URL alone must never mean connected.
6. **Pack Control adapter** — separate client boundary for governed device operations. No raw ADB/MCP calls from dashboard code.
7. **Voice adapter** — speech recognition and speech synthesis behind an interface so browser-native and server-side providers can be swapped without changing UI components.

## 5. Connection lifecycle and truthful status

Use distinct states:
- `not-configured`: no service origin/session configured.
- `connecting`: request or socket handshake in progress.
- `connected`: authenticated handshake and a valid health/capability response succeeded.
- `degraded`: service responds but required capabilities or realtime stream are missing.
- `disconnected`: previously connected service is unreachable.
- `simulation`: local demo data is active; no live request is being represented.

A dashboard must not display a green/live state merely because an endpoint URL exists. Device telemetry must include a source timestamp and freshness indicator. If telemetry is stale, show stale/unknown rather than silently retaining a healthy state.

## 6. Security and operational constraints

- Static GitHub Pages is a frontend host only. It must not contain Pack AI secrets, Gemini keys, database credentials, privileged MCP tokens or device-control credentials.
- Browser-to-gateway traffic must use HTTPS/WSS with valid TLS. A Tailscale-only hostname is usable only when the viewing device is on the authorised tailnet and browser TLS/CORS/session requirements are satisfied.
- CORS must allow only the intended dashboard origin(s); do not solve CORS by allowing every origin with credentials.
- Enforce authentication, authorisation, scope and approval server-side for every protected action.
- Do not send shell commands or arbitrary tool payloads from UI components.
- Treat all remote event and tool output as untrusted display data; render text safely.
- Do not store canonical conversations, memory or execution history only in browser storage.
- Include request IDs, timestamps and error correlation metadata in diagnostic views, but never expose secrets.

## 7. Live verification checklist before enabling real integrations

When Pad 6 / gateway access is available, capture and verify:
- Exact gateway origin and TLS route from each intended client network.
- Authentication/session handshake and expiry/refresh behaviour.
- Health response schema and service identity.
- Conversation list/create/read/send/retry/stop contracts and attachment limits.
- Streaming protocol, event envelope, event names, sequence IDs and reconnect/resume behaviour.
- Model and agent registry schemas and refresh semantics.
- Memory/context read/write scopes and provenance fields.
- MCP catalogue read path and the approved orchestrator execution path.
- Permission evaluation, approval request, approval result and audit-event schemas.
- Device/service telemetry event names, timestamps, heartbeat intervals and stale thresholds.
- Pack Control device action request/approval/result contract.
- Voice provider, Malayalam/English language configuration and interrupt behaviour, if server-side voice is used.
- CORS, CSP, rate limits, payload limits and error responses.

Do not turn on a capability until its contract and permission behaviour have been verified.

## 8. Build-time behaviour while infrastructure is unavailable

- The dashboard may use clearly labelled local simulation data for layout and interaction testing.
- Simulation must be isolated behind the same client interfaces as live services.
- Every simulated card, device, agent, model and event must visibly carry a DEMO/SIMULATED label.
- Simulation actions must never send requests to Pack AI or Pack Control.
- The app must remain useful as a saved frontend without pretending it is connected to the ecosystem.

## 9. Deployment notes

The target repository is `jarvisbyak-pack/Jarvis`. Work is staged on `jarvis-dashboard-build` so the current `main`/Veini Pages deployment remains unchanged during development. Before the final merge or main-branch replacement:
- retain a recoverable snapshot of the original Veini source in Git history;
- remove the duplicate Pages deployment trigger, keeping one workflow;
- validate relative asset paths for the repository Pages URL;
- run static checks and a mobile/tablet layout smoke test;
- verify the GitHub Pages workflow succeeds;
- only then promote the finished dashboard to `main`.

---

**Bottom line:** the frontend can be built now, but production integration is deliberately adapter-based until the live Pack AI gateway and service contracts can be inspected. This avoids hard-coding guessed endpoints or creating a second orchestration engine.


## 10. Frontend logical operation identifiers

The browser adapter exposes the following logical operation identifiers. These are **not endpoint paths**. Each one must be mapped to a verified method/path/payload contract in the non-secret runtime configuration only after the live gateway has been inspected.

| Domain | Adapter operations |
|---|---|
| Health and capability discovery | `health`, `capabilities` |
| Conversations | `listConversations`, `createConversation`, `getConversation`, `searchConversations` |
| Messages | `sendMessage`, `retryMessage`, `stopGeneration` |
| Memory and context | `getMemory`, `updateMemory` |
| Models | `listModels`, `selectModel` |
| Agents | `listAgents`, `getAgent` |
| Tools and MCP inventory | `listTools`, `listMcpServers` |
| Governed tool execution | `requestToolExecution` |
| Permissions | `getPermissions`, `requestApproval`, `resolveApproval` |
| Telemetry and history | `telemetry`, `devices`, `activity` |

Pack Control has a separate configuration namespace and adapter:
- `devices`
- `deviceStatus`
- `requestDeviceAction`
- `approvalStatus`

The two adapters must not share privileged credentials or bypass each other's authorisation checks. JARVIS may request a governed action and display its approval/result, but Pack Control remains the execution authority for device operations.

Realtime messages are initially surfaced as raw envelopes. Do not bind event names to UI state transitions until the live WebSocket/event schema, versioning and ordering semantics are verified.
