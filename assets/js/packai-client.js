/**
 * Pack AI browser adapter.
 * No endpoint paths or event names are assumed. Configure operations only
 * after verifying the live gateway contract. Never put privileged secrets here.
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
    return Boolean(this.config.gatewayOrigin) && Object.keys(this.config.operations || {}).length > 0;
  }

  capability(name) {
    return Boolean(this.config.features?.[name]) &&
      Boolean(this.config.operations?.[name]);
  }

  async call(operation, payload = {}) {
    const spec = this.config.operations?.[operation];
    if (!this.isConfigured || !spec?.path || !spec?.method) {
      throw new Error(`Capability "${operation}" is not configured against a verified Pack AI contract.`);
    }
    const origin = String(this.config.gatewayOrigin).replace(/\/$/, "");
    const path = spec.path.startsWith("/") ? spec.path : `/${spec.path}`;
    const headers = { Accept: "application/json", ...(spec.headers || {}) };
    const init = {
      method: spec.method.toUpperCase(),
      headers,
      credentials: "include",
      cache: "no-store"
    };
    if (init.method !== "GET" && init.method !== "HEAD") {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(payload);
    }
    const response = await fetch(origin + path, init);
    if (!response.ok) throw new Error(`Pack AI request failed (${response.status}).`);
    const type = response.headers.get("content-type") || "";
    return type.includes("application/json") ? response.json() : response.text();
  }

  async health() {
    return this.call("health");
  }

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
