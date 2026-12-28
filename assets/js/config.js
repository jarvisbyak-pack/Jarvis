/* Public, non-secret runtime configuration. Live routes stay empty until verified. */
window.JARVIS_CONFIG = Object.freeze({
  mode: "simulation",
  gatewayOrigin: "",
  realtimeOrigin: "",
  authMode: "session-cookie",
  operations: Object.freeze({}),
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
