import { PackAIClient } from "./packai-client.js";

const $ = id => document.getElementById(id);
const client = new PackAIClient();
const state = { mode: "simulation", core: "idle", speaking: false, recognition: null, abort: null, events: [], language: "en-IN" };
const canvas = $("orbitalCanvas");
const heavensFrame = $("heavensFrame");
const ctx = canvas.getContext("2d", { alpha: true });
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function setCore(mode, hint) {
  state.core = mode;
  $("coreWrap").dataset.state = mode;
  const labels = { idle: "STANDING BY", listening: "LISTENING", thinking: "THINKING", speaking: "SPEAKING", processing: "PROCESSING" };
  $("coreState").textContent = labels[mode] || "STANDING BY";
  $("coreHint").textContent = hint || "Awaiting your instruction";
}

function addMessage(role, text, simulated = false) {
  const row = document.createElement("div");
  row.className = "message " + (role === "user" ? "user-message" : "assistant-message");
  if (role !== "user") {
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = "J";
    row.append(avatar);
  }
  const body = document.createElement("div");
  body.className = "message-body";
  const author = document.createElement("span");
  author.className = "message-author";
  author.textContent = role === "user" ? "YOU" : "JARVIS";
  if (role !== "user" && simulated) {
    const tag = document.createElement("small");
    tag.textContent = "SIMULATED";
    author.append(tag);
  }
  const p = document.createElement("p");
  p.textContent = text;
  body.append(author, p);
  row.append(body);
  $("messages").append(row);
  $("conversationArea").scrollTop = $("conversationArea").scrollHeight;
}

function logEvent(message, type = "info") {
  const item = { message, type, at: new Date() };
  state.events.unshift(item);
  state.events = state.events.slice(0, 12);
  renderActivity();
}
function renderActivity() {
  const feed = $("activityFeed");
  const details = $("activityDetails");
  feed.replaceChildren();
  details.replaceChildren();
  if (!state.events.length) {
    feed.textContent = "No live events received.";
    feed.className = "activity-empty";
    details.textContent = "No live orchestrator events are connected.";
    details.className = "activity-empty";
    return;
  }
  feed.className = "activity-feed";
  details.className = "activity-drawer-content";
  for (const event of state.events) {
    const short = document.createElement("div");
    short.className = "activity-item";
    const dot = document.createElement("i");
    const text = document.createElement("span");
    text.textContent = event.message;
    short.append(dot, text);
    feed.append(short);
    const full = document.createElement("div");
    full.className = "activity-item";
    const marker = document.createElement("i");
    const detail = document.createElement("span");
    detail.textContent = event.at.toLocaleTimeString() + " · " + event.message;
    full.append(marker, detail);
    details.append(full);
  }
}
function toast(message) {
  const node = $("toast");
  node.textContent = message;
  node.classList.add("show");
  window.setTimeout(() => node.classList.remove("show"), 2600);
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(rect.width * dpr));
  canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
let useFallbackOrbital = true;
const stars = Array.from({ length: 150 }, () => ({
  x: Math.random(), y: Math.random(), r: Math.random() * 1.2 + .2,
  a: Math.random() * .55 + .15, phase: Math.random() * Math.PI * 2
}));
const spherePoints = Array.from({ length: 260 }, (_, i) => {
  const y = 1 - (i / 259) * 2;
  const radius = Math.sqrt(1 - y * y);
  const angle = Math.PI * (3 - Math.sqrt(5)) * i;
  return { x: Math.cos(angle) * radius, y, z: Math.sin(angle) * radius };
});
function drawOrbital(time = 0) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, scale = Math.min(w, h);
  const t = reducedMotion ? 0 : time * .00018;
  for (const s of stars) {
    const alpha = s.a * (.7 + .3 * Math.sin(t * 4 + s.phase));
    ctx.fillStyle = `rgba(198,215,198,${alpha})`;
    ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2); ctx.fill();
  }
  const halo = ctx.createRadialGradient(cx, cy, scale * .03, cx, cy, scale * .43);
  halo.addColorStop(0, "rgba(94,164,113,.12)");
  halo.addColorStop(.45, "rgba(39,100,64,.055)");
  halo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = halo; ctx.fillRect(0, 0, w, h);

  const rings = [
    { rx: .31, ry: .105, rot: -.25, color: "rgba(194,166,111,.5)", width: 1 },
    { rx: .27, ry: .17, rot: .68, color: "rgba(115,181,137,.38)", width: .8 },
    { rx: .37, ry: .08, rot: .22, color: "rgba(171,197,174,.22)", width: .7 },
    { rx: .22, ry: .22, rot: -.8, color: "rgba(198,167,107,.22)", width: .7 }
  ];
  rings.forEach((ring, i) => {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ring.rot + (reducedMotion ? 0 : t * (i % 2 ? -1 : 1)));
    ctx.beginPath(); ctx.ellipse(0, 0, scale * ring.rx, scale * ring.ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = ring.color; ctx.lineWidth = ring.width; ctx.stroke();
    ctx.restore();
  });

  // Rotating point-cloud sphere: a lightweight 3D projection inspired by
  // the Heavens celestial scene, without embedding its unrelated UI.
  const rotation = t * 1.15;
  const tilt = -.28;
  const sphereRadius = scale * .115;
  for (const point of spherePoints) {
    const rx = point.x * Math.cos(rotation) - point.z * Math.sin(rotation);
    const rz = point.x * Math.sin(rotation) + point.z * Math.cos(rotation);
    const ry = point.y * Math.cos(tilt) - rz * Math.sin(tilt);
    const depth = point.y * Math.sin(tilt) + rz * Math.cos(tilt);
    const perspective = 1 / (1.65 - depth * .34);
    const px = cx + rx * sphereRadius * perspective;
    const py = cy + ry * sphereRadius * perspective;
    const alpha = Math.max(.08, Math.min(.9, (depth + 1.15) / 2.25));
    ctx.beginPath();
    ctx.arc(px, py, .55 + alpha * 1.05, 0, Math.PI * 2);
    ctx.fillStyle = depth > 0
      ? `rgba(183,220,185,${alpha * .72})`
      : `rgba(172,157,119,${alpha * .26})`;
    ctx.fill();
  }

  const pulse = reducedMotion ? 1 : .5 + .5 * Math.sin(t * 5);
  const radius = scale * (.082 + pulse * .006);
  const core = ctx.createRadialGradient(cx - radius * .25, cy - radius * .3, 1, cx, cy, radius * 2.8);
  core.addColorStop(0, "rgba(219,231,204,.95)");
  core.addColorStop(.18, "rgba(123,194,144,.9)");
  core.addColorStop(.45, "rgba(39,107,66,.55)");
  core.addColorStop(1, "rgba(14,41,25,0)");
  ctx.fillStyle = core; ctx.beginPath(); ctx.arc(cx, cy, radius * 2.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, radius * .72, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(189,222,183,.86)"; ctx.shadowColor = "rgba(112,198,139,.75)"; ctx.shadowBlur = 24; ctx.fill(); ctx.shadowBlur = 0;

  for (let i = 0; i < 4; i++) {
    const angle = t * (i % 2 ? -1.2 : 1.2) + i * Math.PI / 2;
    const x = cx + Math.cos(angle) * scale * (.27 + (i % 2) * .06);
    const y = cy + Math.sin(angle) * scale * (.09 + (i % 2) * .04);
    ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 ? "rgba(198,167,107,.9)" : "rgba(138,201,161,.9)"; ctx.fill();
  }
  if (!reducedMotion && useFallbackOrbital) requestAnimationFrame(drawOrbital);
}
function startOrbital() { resizeCanvas(); drawOrbital(); }
window.addEventListener("resize", resizeCanvas);
resizeCanvas();
if (!reducedMotion) requestAnimationFrame(drawOrbital); else startOrbital();

function mountHeavensVisual() {
  // The Pages sites share the same origin. On GitHub Pages, reuse only the
  // existing Heavens WebGL scene and suppress its unrelated UI. Local builds
  // retain the self-contained orbital renderer above as a fallback.
  if (location.hostname !== "jarvisbyak-pack.github.io" ||
      !location.pathname.toLowerCase().startsWith("/jarvis")) return;
  heavensFrame.addEventListener("load", () => {
    try {
      const doc = heavensFrame.contentDocument;
      if (!doc || !doc.querySelector("#gl")) throw new Error("Heavens WebGL canvas not found");
      const style = doc.createElement("style");
      style.textContent = `
        html,body{height:100%!important;overflow:hidden!important;background:#02040a!important}
        .ui,.colophon,.lead,.nav,#cat,.tools,.act,.hint,.cap,.glyph,#lang,.marks,.card,.nogl-msg{display:none!important}
        #gl{position:fixed!important;inset:0!important;width:100%!important;height:100%!important;pointer-events:none!important;cursor:default!important}
      `;
      doc.head.append(style);
      heavensFrame.classList.add("ready");
      useFallbackOrbital = false;
      ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
      canvas.classList.add("fallback-hidden");
      logEvent("Existing Heavens WebGL visual core loaded");
    } catch (error) {
      logEvent("Heavens visual unavailable; local orbital fallback active");
    }
  }, { once: true });
  heavensFrame.src = new URL("../Heavens/", location.href).href;
}
mountHeavensVisual();

function openDrawer(id) {
  $("drawerBackdrop").classList.add("open");
  $(id).classList.add("open");
  $(id).setAttribute("aria-hidden", "false");
}
function closeDrawers() {
  $("drawerBackdrop").classList.remove("open");
  ["settingsDrawer", "activityDrawer"].forEach(id => {
    $(id).classList.remove("open");
    $(id).setAttribute("aria-hidden", "true");
  });
}
$("settingsToggle").addEventListener("click", () => openDrawer("settingsDrawer"));
$("activityToggle").addEventListener("click", () => openDrawer("activityDrawer"));
$("viewActivity").addEventListener("click", () => openDrawer("activityDrawer"));
$("drawerBackdrop").addEventListener("click", closeDrawers);
document.querySelectorAll("[data-close-drawer]").forEach(b => b.addEventListener("click", closeDrawers));
document.addEventListener("keydown", e => { if (e.key === "Escape") closeDrawers(); });

document.querySelectorAll(".rail-item").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".rail-item").forEach(item => item.classList.toggle("active", item === button));
    const target = button.dataset.panel;
    if (target === "conversations") $("conversationArea").scrollIntoView({ behavior: "smooth", block: "end" });
    else if (target === "systems") $("rightPanel").scrollIntoView({ behavior: "smooth", block: "start" });
    else if (target === "agents") toast("Agent registry will appear when the Pack AI gateway contract is verified.");
    else window.scrollTo({ top: 0, behavior: "smooth" });
  });
});

function simulateResponse(text) {
  setCore("thinking", "Preparing a local preview response");
  logEvent("Local simulation received a message");
  window.setTimeout(() => {
    const response = "This dashboard is currently in simulation mode. I can demonstrate the interface, but I cannot query live Pack AI conversations, agents, models, devices or tools until the verified gateway integration is configured.";
    addMessage("assistant", response, true);
    setCore("idle", "Awaiting your instruction");
    logEvent("Simulation response displayed");
    if (state.speaking) speak(response);
  }, 650);
}
async function submitMessage(text) {
  if (!text.trim()) return;
  addMessage("user", text.trim());
  $("messageInput").value = "";
  $("sendButton").disabled = true;
  if (!client.isConfigured) {
    simulateResponse(text);
    return;
  }
  const controller = new AbortController();
  state.abort = controller;
  setCore("thinking", "Contacting Pack AI gateway");
  try {
    const result = await client.sendMessage({ message: text.trim() }, { signal: controller.signal });
    const answer = result.response ?? result.message ?? result.content ?? result.output ?? "Pack AI returned an empty response.";
    addMessage("assistant", String(answer), false);
    setCore("idle");
    logEvent("Pack AI response received");
  } catch (error) {
    addMessage("assistant", "The Pack AI request failed: " + error.message, false);
    setCore("idle");
    logEvent("Pack AI request failed");
  } finally {
    state.abort = null;
    $("sendButton").disabled = !$("messageInput").value.trim();
  }
}
$("composer").addEventListener("submit", event => {
  event.preventDefault();
  submitMessage($("messageInput").value);
});
$("messageInput").addEventListener("input", () => {
  const input = $("messageInput");
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 100) + "px";
  $("sendButton").disabled = !input.value.trim();
});
$("messageInput").addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    $("composer").requestSubmit();
  }
});
document.querySelectorAll("[data-prompt]").forEach(button => button.addEventListener("click", () => {
  $("messageInput").value = button.dataset.prompt;
  $("messageInput").focus();
  $("sendButton").disabled = false;
}));

function speak(text) {
  if (!("speechSynthesis" in window)) { toast("Speech output is not supported in this browser."); return; }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = state.language;
  utterance.onstart = () => setCore("speaking", "Speaking response");
  utterance.onend = () => setCore("idle");
  window.speechSynthesis.speak(utterance);
}
$("speakToggle").addEventListener("click", () => {
  state.speaking = !state.speaking;
  $("speakToggle").style.color = state.speaking ? "var(--gold-soft)" : "";
  toast(state.speaking ? "Spoken responses enabled for this page session." : "Spoken responses disabled.");
});
function startVoice() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) { toast("Voice input is not available in this browser."); return; }
  if (state.recognition) { state.recognition.stop(); state.recognition = null; setCore("idle"); return; }
  const recognition = new Recognition();
  state.recognition = recognition;
  recognition.lang = state.language;
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.onstart = () => { setCore("listening", "Speak now"); $("voiceStatus").textContent = "MICROPHONE ACTIVE"; };
  recognition.onresult = event => {
    const transcript = Array.from(event.results).map(result => result[0].transcript).join("");
    $("messageInput").value = transcript;
    $("sendButton").disabled = !transcript.trim();
  };
  recognition.onerror = () => toast("Microphone recognition ended or was unavailable.");
  recognition.onend = () => { state.recognition = null; setCore("idle"); $("voiceStatus").textContent = "VOICE READY · PAGE ACTIVE ONLY"; };
  recognition.start();
}
$("voiceButton").addEventListener("click", startVoice);

$("voiceLanguage").addEventListener("change", event => {
  state.language = event.target.value;
  localStorage.setItem("jarvis_voice_language", state.language);
});
$("saveLocalSettings").addEventListener("click", () => {
  toast("Local voice preference saved. Gateway settings remain unconfigured.");
  closeDrawers();
});
$("refreshButton").addEventListener("click", () => toast("Live telemetry refresh is unavailable in simulation mode."));
$("profileButton").addEventListener("click", () => toast("Authenticated Pack AI profile integration is not configured."));

function tickClock() {
  $("clock").textContent = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date());
}
tickClock();
window.setInterval(tickClock, 1000);
const savedLanguage = localStorage.getItem("jarvis_voice_language");
if (savedLanguage) { state.language = savedLanguage; $("voiceLanguage").value = savedLanguage; }

client.addEventListener("event", event => {
  // The live event envelope must be verified before mapping event types to UI.
  logEvent("Gateway event received (unmapped until schema verification)");
});
client.addEventListener("connection", event => {
  const connected = event.detail.state === "connected";
  $("connectionLabel").textContent = connected ? "GATEWAY CONNECTED" : "GATEWAY DISCONNECTED";
  $("connectionLed").style.background = connected ? "var(--green)" : "var(--amber)";
});
if (client.isConfigured) client.connectRealtime();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
