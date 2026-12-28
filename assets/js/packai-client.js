/**
 * Browser-side service adapters for JARVIS.
 *
 * Operation identifiers below are logical capabilities, not URL guesses.
 * Populate config.operations only from a verified Pack AI gateway contract.
 * Device execution is isolated in PackControlClient and must remain governed
 * by Pack Control's server-side permission/approval model.
 */
export class PackAIClient extends EventTarget {
  constructor(config = window.JARVIS_CONFIG || {}) {
    super();
    this.config = config;
    this.socket = null;
    this.reconnectTimer = null;
    this.closed = false;
    this.state = "simulation";
  }

  get isConfigured() {
    const spec = this.config.operations?.sendMessage;
    return Boolean(this.config.gatewayOrigin) && Boolean(spec?.path) && Boolean(spec?.method);
  }

  capability(name) {
    return Boolean(this.config.features?.[name]) &&
      Boolean(this.config.operations?.[name]);
  }

  async call(operation, payload = {}, options = {}) {
    const spec = this.config.operations?.[operation];
    if (!this.config.gatewayOrigin || !spec?.path || !spec?.method) {
      throw new Error(`Capability "${operation}" is not configured against a verified Pack AI contract.`);
    }
    const origin = String(this.config.gatewayOrigin).replace(/\/$/, "");
    const path = spec.path.startsWith("/") ? spec.path : `/${spec.path}`;
    const method = spec.method.toUpperCase();
    const headers = { Accept: "application/json", ...(spec.headers || {}) };
    const init = { method, headers, credentials: "include", cache: "no-store", signal: options.signal };
    if (method !== "GET" && method !== "HEAD") {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(payload);
    }
    const response = await fetch(origin + path, init);
    if (!response.ok) throw new Error(`Pack AI request failed (${response.status}).`);
    if (response.status === 204) return null;
    const type = response.headers.get("content-type") || "";
    return type.includes("application/json") ? response.json() : response.text();
  }

  // Conversations and messaging
  listConversations(options) { return this.call("listConversations", {}, options); }
  createConversation(payload = {}, options) { return this.call("createConversation", payload, options); }
  getConversation(payload, options) { return this.call("getConversation", payload, options); }
  searchConversations(payload, options) { return this.call("searchConversations", payload, options); }
  retryMessage(payload, options) { return this.call("retryMessage", payload, options); }
  stopGeneration(payload, options) { return this.call("stopGeneration", payload, options); }

  async sendMessage(payload, { signal, onDelta } = {}) {
    const spec = this.config.operations?.sendMessage;
    if (!spec?.path || !spec?.method) {
      throw new Error("The live chat contract has not been verified/configured.");
    }
    const origin = String(this.config.gatewayOrigin).replace(/\/$/, "");
    const path = spec.path.startsWith("/") ? spec.path : `/${spec.path}`;
    const response = await fetch(origin + path, {
      method: spec.method.toUpperCase(),
      credentials: "include",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify(payload),
      signal
    });
    if (!response.ok) throw new Error(`Pack AI chat request failed (${response.status}).`);
    const type = response.headers.get("content-type") || "";
    if (!type.includes("text/event-stream")) return response.json();

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let final = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const raw = line.slice(5).trim();
        if (!raw || raw === "[DONE]") continue;
        let event;
        try { event = JSON.parse(raw); } catch { event = { delta: raw }; }
        const delta = event.delta ?? event.token ?? event.content ?? "";
        if (delta) {
          final += String(delta);
          onDelta?.(String(delta), event);
        }
        this.dispatchEvent(new CustomEvent("stream-event", { detail: event }));
      }
    }
    return { response: final };
  }

  // Shared intelligence services
  getMemory(payload, options) { return this.call("getMemory", payload, options); }
  updateMemory(payload, options) { return this.call("updateMemory", payload, options); }
  listModels(options) { return this.call("listModels", {}, options); }
  selectModel(payload, options) { return this.call("selectModel", payload, options); }
  listAgents(options) { return this.call("listAgents", {}, options); }
  getAgent(payload, options) { return this.call("getAgent", payload, options); }

  // Tool catalogue and permission/approval workflow. Tool execution itself
  // must use the orchestrator's authorised execution operation, never MCP direct.
  listTools(options) { return this.call("listTools", {}, options); }
  listMcpServers(options) { return this.call("listMcpServers", {}, options); }
  requestToolExecution(payload, options) { return this.call("requestToolExecution", payload, options); }
  getPermissions(options) { return this.call("getPermissions", {}, options); }
  requestApproval(payload, options) { return this.call("requestApproval", payload, options); }
  resolveApproval(payload, options) { return this.call("resolveApproval", payload, options); }

  // Telemetry and operations
  getHealth(options) { return this.call("health", {}, options); }
  getCapabilities(options) { return this.call("capabilities", {}, options); }
  getTelemetry(options) { return this.call("telemetry", {}, options); }
  getDevices(options) { return this.call("devices", {}, options); }
  getActivity(payload = {}, options) { return this.call("activity", payload, options); }

  connectRealtime() {
    const url = this.config.realtimeOrigin;
    if (!url || this.closed || this.socket) return false;
    this.socket = new WebSocket(url);
    this.socket.addEventListener("open", () => {
      this.state = "connected";
      this.dispatchEvent(new CustomEvent("connection", { detail: { state: this.state } }));
    });
    this.socket.addEventListener("message", event => {
      let data;
      try { data = JSON.parse(event.data); } catch { return; }
      // Keep the raw envelope. Map event names only after the live schema is verified.
      this.dispatchEvent(new CustomEvent("event", { detail: data }));
    });
    this.socket.addEventListener("error", () => {
      this.state = "degraded";
      this.dispatchEvent(new CustomEvent("connection", { detail: { state: this.state } }));
    });
    this.socket.addEventListener("close", () => {
      this.socket = null;
      this.state = "disconnected";
      this.dispatchEvent(new CustomEvent("connection", { detail: { state: this.state } }));
      if (!this.closed) this.reconnectTimer = window.setTimeout(() => this.connectRealtime(), 5000);
    });
    return true;
  }

  disconnect() {
    this.closed = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.socket?.close();
    this.socket = null;
  }
}

/**
 * Separate Pack Control boundary. It is deliberately not wired to a device
 * command in this preview. Pack Control must authenticate, authorise and
 * enforce its approval policy server-side before any physical device action.
 */
export class PackControlClient {
  constructor(config = window.JARVIS_CONFIG || {}) {
    this.config = config;
  }
  async call(operation, payload = {}, options = {}) {
    const spec = this.config.packControlOperations?.[operation];
    if (!this.config.packControlOrigin || !spec?.path || !spec?.method) {
      throw new Error(`Pack Control capability "${operation}" is not configured against a verified contract.`);
    }
    const origin = String(this.config.packControlOrigin).replace(/\/$/, "");
    const path = spec.path.startsWith("/") ? spec.path : `/${spec.path}`;
    const method = spec.method.toUpperCase();
    const headers = { Accept: "application/json", ...(spec.headers || {}) };
    const init = { method, headers, credentials: "include", cache: "no-store", signal: options.signal };
    if (method !== "GET" && method !== "HEAD") {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(payload);
    }
    const response = await fetch(origin + path, init);
    if (!response.ok) throw new Error(`Pack Control request failed (${response.status}).`);
    if (response.status === 204) return null;
    return response.json();
  }
  getDevices(options) { return this.call("devices", {}, options); }
  getDeviceStatus(payload, options) { return this.call("deviceStatus", payload, options); }
  requestDeviceAction(payload, options) { return this.call("requestDeviceAction", payload, options); }
  getApprovalStatus(payload, options) { return this.call("approvalStatus", payload, options); }
}
