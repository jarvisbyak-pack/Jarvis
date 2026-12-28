/* Public, non-secret runtime configuration. Leave live routes empty until verified. */
window.JARVIS_CONFIG = Object.freeze({
  mode: "simulation",
  gatewayOrigin: "",
  realtimeOrigin: "",
  packControlOrigin: "",
  authMode: "session-cookie",
  operations: Object.freeze({}),
  packControlOperations: Object.freeze({}),
  features: Object.freeze({
    conversations: false,
    memory: false,
    models: false,
    agents: false,
    tools: false,
    permissions: false,
    telemetry: false,
    packControl: false
  })
});
