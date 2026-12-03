import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";

const app = initializeApp({
  apiKey: "AIzaSyD0CQQHAEueHkKj99WhBb0p603xjWgZMpQ",
  authDomain: "tareascetis69.firebaseapp.com",
  projectId: "tareascetis69",
  storageBucket: "tareascetis69.firebasestorage.app",
  messagingSenderId: "335813918134",
  appId: "1:335813918134:web:ca414522aea6e84aac1517",
  measurementId: "G-DPLSF7QV3H"
});
const db = getFirestore(app);
const fns = getFunctions(app, "us-central1");

/* ---------- utilidades ---------- */
const $ = (id) => document.getElementById(id);
const ic = (n) => `<svg class="ic"><use href="#i-${n}"/></svg>`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ini = (n) => n.split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();
const fechaCorta = (x) => (x ? new Date(x.toDate ? x.toDate() : x).toLocaleDateString("es-MX", { day: "numeric", month: "short" }) : "");
const dinero = (n, m) => new Intl.NumberFormat("es-MX", { style: "currency", currency: m || "MXN", maximumFractionDigits: 0 }).format(n || 0);
const diasHasta = (f) => Math.ceil((new Date(f + "T00:00").getTime() - Date.now()) / 864e5);
const descargar = (nombre, texto, tipo) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([texto], { type: tipo })); a.download = nombre; a.click(); URL.revokeObjectURL(a.href); };
function toast(t, icono = "star") { const el = $("toast"); el.innerHTML = ic(icono) + `<span>${esc(t)}</span>`; el.classList.add("show"); clearTimeout(el.t); el.t = setTimeout(() => el.classList.remove("show"), 3400); }
function msg(id, texto, tipo) { $(id).innerHTML = texto ? `<div class="msg ${tipo || ""}">${ic(tipo === "good" ? "check" : tipo === "err" ? "alert" : "star")}<span>${esc(texto)}</span></div>` : ""; }
function openM(html) { $("mbody").onclick = null; $("mbody").innerHTML = html; $("modal").classList.add("show"); }
function closeM() { $("modal").classList.remove("show"); }
const ask = (titulo, texto, ok = "Continuar") => new Promise((res) => {
  openM(`<h3>${esc(titulo)}</h3><p class="sub">${esc(texto)}</p><div class="row"><button class="btn ghost" data-r="0">Cancelar</button><button class="btn" data-r="1">${esc(ok)}</button></div>`);
  $("mbody").onclick = (e) => { const b = e.target.closest("[data-r]"); if (b) { closeM(); res(b.dataset.r === "1"); } };
});
const llamar = async (nombre, datos = {}) => {
  try { return (await httpsCallable(fns, nombre)(datos)).data; }
  catch (e) { const x = new Error(e.message || "Algo salió mal. Intenta de nuevo."); x.code = e.code; throw x; }
};

/* ---------- estado ---------- */
let cfg = { minimo: 4, registroAbierto: true, sorteado: false }, pub = [], cargado = false;
let token = localStorage.getItem("cetis69_token"), pass = null, adminData = null, adminCfgListo = false;
let chatHilo = "dar", orden = { k: "nombre", asc: true }, verAsig = false, miNombre = "", girando = false;
const PAL = ["#14463a", "#8c2f39", "#1d5a4a", "#a8873f", "#0f3a30", "#6e2430"];

/* Nieve suave */
const sc = $("snow"), sx = sc.getContext("2d");
const ajustar = () => { sc.width = innerWidth; sc.height = innerHeight; };
ajustar(); addEventListener("resize", ajustar);
if (!matchMedia("(prefers-reduced-motion:reduce)").matches) {
  const fl = Array.from({ length: 45 }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: 1 + Math.random() * 2, v: 0.25 + Math.random() * 0.6, d: Math.random() * 6 }));
  (function a() {
    sx.clearRect(0, 0, sc.width, sc.height);
    sx.fillStyle = "rgba(255,255,255,.5)";
    fl.forEach((f) => { f.y += f.v; f.d += 0.01; f.x += Math.sin(f.d) * 0.4; if (f.y > sc.height) { f.y = -5; f.x = Math.random() * sc.width; } sx.beginPath(); sx.arc(f.x, f.y, f.r, 0, 7); sx.fill(); });
    requestAnimationFrame(a);
  })();
}

/* ---------- ruleta ---------- */
function dibujar(c, nombres, rot) {
  const x = c.getContext("2d"), W = c.width, R = W / 2;
  x.clearRect(0, 0, W, W);
  if (!nombres.length) {
    x.fillStyle = "rgba(255,255,255,.06)"; x.beginPath(); x.arc(R, R, R - 8, 0, 7); x.fill();
    x.strokeStyle = "#d8b46a"; x.lineWidth = 4; x.stroke();
    x.fillStyle = "#a9b8ac"; x.font = "30px Inter, sans-serif"; x.textAlign = "center"; x.fillText("Esperando participantes", R, R + 10);
    return;
  }
  const seg = (2 * Math.PI) / nombres.length;
  nombres.forEach((n, i) => {
    const a = rot + i * seg - Math.PI / 2;
    x.beginPath(); x.moveTo(R, R); x.arc(R, R, R - 8, a, a + seg); x.closePath();
    x.fillStyle = PAL[i % PAL.length]; x.fill(); x.strokeStyle = "rgba(243,234,215,.35)"; x.lineWidth = 2; x.stroke();
    x.save(); x.translate(R, R); x.rotate(a + seg / 2); x.textAlign = "right"; x.fillStyle = "#f3ead7";
    x.font = `600 ${Math.max(13, Math.min(30, 500 / nombres.length))}px Inter, sans-serif`;
    x.fillText(n.length > (nombres.length > 24 ? 12 : 18) ? n.slice(0, (nombres.length > 24 ? 11 : 17)) + "…" : n, R - 36, 10); x.restore();
  });
  x.beginPath(); x.arc(R, R, R - 6, 0, 7); x.strokeStyle = "#d8b46a"; x.lineWidth = 8; x.stroke();
}
function girar(c, nombres, idx, dur) {
  return new Promise((res) => {
    const seg = (2 * Math.PI) / nombres.length, dosPi = 2 * Math.PI;
    const fin = ((-(idx + 0.5) * seg) % dosPi + dosPi) % dosPi + dosPi * (5 + Math.floor(Math.random() * 3));
    const t0 = performance.now();
    const paso = (t) => { const k = Math.min((t - t0) / dur, 1); dibujar(c, nombres, fin * (1 - (1 - k) ** 4)); k < 1 ? requestAnimationFrame(paso) : res(); };
    requestAnimationFrame(paso);
  });
}
async function mostrarRuleta(nombres, idx, titulo, sub, htmlResultado) {
  if (girando) return;
  girando = true;
  openM(`<h3>${esc(titulo)}</h3><p class="sub">${esc(sub)}</p><div class="wheel-box"><i class="pointer"></i><canvas id="wv" width="600" height="600"></canvas><div class="hub">${ic("gift")}</div></div><div id="ovRes"></div>`);
  const c = $("wv");
  dibujar(c, nombres, 0);
  if (idx >= 0) await girar(c, nombres, idx, 6000);
  $("ovRes").innerHTML = htmlResultado() + `<button class="btn ghost" data-r="x">Cerrar</button>`;
  $("mbody").onclick = (e) => { if (e.target.closest("[data-r]")) closeM(); };
  girando = false;
}
const resultadoHtml = (d) => `<div class="reveal"><p class="sub">Te tocó regalarle a</p><div class="big">${esc(d.nombre)}</div>${d.gustos ? `<div class="tip">${ic("bulb")}<span>Ideas de regalo: ${esc(d.gustos)}</span></div>` : ""}<div class="tip">${ic("lock")}<span>Es un secreto. No se lo digas a nadie.</span></div></div>`;

/* ---------- navegación ---------- */
function irA(tab) {
  document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll("main section").forEach((s) => s.classList.toggle("active", s.id === tab));
  if (tab === "mio") cargarMio();
}
document.querySelectorAll("nav button").forEach((b) => (b.onclick = () => irA(b.dataset.tab)));

/* ---------- datos públicos en tiempo real ---------- */
const errConexion = () => { $("chips").innerHTML = `<span class="chip warn">${ic("alert")}Sin conexión con la base de datos</span>`; };
onSnapshot(doc(db, "config/estado"), (s) => { cfg = { ...cfg, ...(s.data() || {}) }; renderGeneral(); }, errConexion);
onSnapshot(collection(db, "publico"), (s) => {
  cargado = true;
  pub = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.creado?.seconds || 0) - (b.creado?.seconds || 0));
  renderGeneral();
}, errConexion);

function renderGeneral() { renderChips(); renderLista(); renderSorteo(); }

function renderChips() {
  const n = pub.length, c = [];
  if (cfg.sorteado) c.push(["done", "gift", "Sorteo realizado"]);
  else if (!cfg.registroAbierto) c.push(["warn", "lock", `Registro cerrado · ${n} inscritos`]);
  else if (n >= cfg.minimo) c.push(["ok", "check", `Listos para sortear · ${n} inscritos`]);
  else c.push(["warn", "users", `Faltan ${cfg.minimo - n} para sortear`]);
  if (cfg.fecha) { const d = diasHasta(cfg.fecha); c.push(["", "cal", d > 0 ? `Faltan ${d} días` : d === 0 ? "¡Es hoy!" : "Intercambio realizado"]); }
  if (cfg.presupuesto) c.push(["", "coin", `Presupuesto ${dinero(cfg.presupuesto, cfg.moneda)}`]);
  if (cfg.lugar) c.push(["", "pin", cfg.lugar]);
  $("chips").innerHTML = c.map(([k, i, t]) => `<span class="chip ${k}">${ic(i)}${esc(t)}</span>`).join("");
}

function renderLista() {
  const q = $("buscar").value.trim().toLowerCase(), min = cfg.minimo ?? 4;
  const f = pub.filter((p) => p.nombre.toLowerCase().includes(q));
  $("stTotal").textContent = pub.length; $("stMin").textContent = min; $("stFalta").textContent = Math.max(0, min - pub.length);
  $("listaSub").textContent = !cargado ? "Cargando…" : pub.length ? "Estos compañeros ya están dentro." : "Todavía nadie se registra. Sé la primera persona.";
  $("gridPersonas").innerHTML = !cargado ? `<div class="empty">Cargando participantes…</div>`
    : f.length ? f.map((p, i) => `<div class="person" style="--i:${Math.min(i, 20)}"><div class="avatar">${esc(ini(p.nombre))}</div><div><b>${esc(p.nombre)}</b><small>Se unió el ${fechaCorta(p.creado)} · ${p.conIdeas ? "Con ideas de regalo" : "Sin ideas aún"}</small></div></div>`).join("")
    : `<div class="empty">Sin resultados para esa búsqueda.</div>`;
}

function renderSorteo() {
  const n = pub.length, min = cfg.minimo ?? 4;
  $("barra").style.width = Math.min(100, Math.round((n / Math.max(min, 1)) * 100)) + "%";
  $("sorteoSub").textContent = cfg.sorteado ? "El sorteo ya se realizó. Entra a Mi intercambio para descubrir a quién le regalas."
    : n < min ? `Hay ${n} de ${min} participantes necesarios.`
    : "Ya hay suficientes participantes. El administrador realizará el sorteo.";
  if (!girando) dibujar($("wheelMain"), pub.map((p) => p.nombre), 0);
}

/* ---------- registro ---------- */
$("btnRegistrar").onclick = async () => {
  const b = $("btnRegistrar"); b.disabled = true;
  try {
    const r = await llamar("registrar", { nombre: $("regNombre").value, pin: $("regPin").value, gustos: $("regGustos").value, acepto: $("regAcepto").checked });
    token = r.token; localStorage.setItem("cetis69_token", token);
    ["regNombre", "regPin", "regGustos"].forEach((k) => ($(k).value = "")); $("regAcepto").checked = false;
    msg("regMsg", "");
    toast(`¡Bienvenido, ${r.nombre.split(" ")[0]}!`, "gift");
    irA("mio");
  } catch (e) { msg("regMsg", e.message, "err"); }
  b.disabled = false;
};

/* ---------- mi intercambio ---------- */
function mostrarMio(conSesion) { $("mioLogin").hidden = conSesion; $("mioPanel").hidden = !conSesion; }

async function cargarMio() {
  mostrarMio(!!token);
  if (!token) return;
  $("mioPanel").innerHTML = `<div class="glass"><p class="sub">Cargando…</p></div>`;
  try { pintarMio(await llamar("miIntercambio", { token })); }
  catch (e) {
    if (e.code === "functions/unauthenticated") { token = null; localStorage.removeItem("cetis69_token"); mostrarMio(false); msg("mioMsg", e.message, "err"); }
    else toast(e.message, "alert");
  }
}

$("btnEntrar").onclick = async () => {
  try {
    const r = await llamar("entrar", { nombre: $("mioNombre").value, pin: $("mioPin").value });
    token = r.token; localStorage.setItem("cetis69_token", token);
    $("mioPin").value = ""; msg("mioMsg", ""); cargarMio();
  } catch (e) { msg("mioMsg", e.message, "err"); }
};

function pintarMio(d) {
  const c = d.cfg;
  miNombre = d.nombre;
  let h = `<div class="glass" style="--i:0"><h2>Hola, ${esc(d.nombre.split(" ")[0])}</h2>`;
  if (!c.sorteado) {
    h += `<div class="msg">${ic("snow")}<span>Aún no se realiza el sorteo. Mientras tanto, puedes editar tus ideas de regalo.</span></div>
      <label for="edIdeas">Mis ideas de regalo</label>
      <textarea id="edIdeas" maxlength="200">${esc(d.gustos)}</textarea>
      <button class="btn" data-accion="ideas"><svg class="ic"><use href="#i-check"/></svg>Guardar cambios</button>`;
  } else if (d.revelado && d.destino) {
    h += resultadoHtml(d.destino);
  } else {
    h += `<p class="sub">El sorteo ya se realizó. Gira tu ruleta para descubrir a quién le regalas.</p>
      <button class="btn gold" data-accion="revelar"><svg class="ic"><use href="#i-wheel"/></svg>Girar mi ruleta</button>`;
  }
  h += `</div>`;
  if (c.sorteado) h += `<div class="glass" style="--i:1"><label class="check" style="margin-top:0"><input type="checkbox" data-accion="entregado" ${d.entregado ? "checked" : ""}><span>Ya entregué mi regalo</span></label></div>`;
  if (c.sorteado && d.revelado) h += `<div class="glass" style="--i:2"><h3>Chat anónimo</h3>
      <div class="row">
        <button class="btn sm ${chatHilo === "dar" ? "" : "ghost"}" data-hilo="dar">Tu amigo secreto</button>
        <button class="btn sm ${chatHilo === "recibir" ? "" : "ghost"}" data-hilo="recibir">Quien te regala</button>
      </div>
      <div class="msgs" id="chatMsgs"></div>
      <form id="chatForm" class="row" style="margin-top:12px;align-items:flex-end"><textarea id="chatTxt" maxlength="500" placeholder="Escribe un mensaje anónimo…" style="flex:1"></textarea>
        <button class="btn sm" aria-label="Enviar">${ic("send")}Enviar</button></form></div>`;
  h += `<button class="btn ghost" data-accion="salir" style="--i:3"><svg class="ic"><use href="#i-out"/></svg>Salir de esta sesión</button>`;
  $("mioPanel").innerHTML = h;
  if (c.sorteado && d.revelado) cargarChat();
}

async function cargarChat() {
  try {
    const d = await llamar("mensajesLeer", { token });
    const lista = chatHilo === "dar" ? d.dar : d.recibir;
    const otro = chatHilo === "dar" ? "Tu amigo secreto" : "Quien te regala";
    $("chatMsgs").innerHTML = lista.length
      ? lista.map((m) => `<div class="bub ${m.mio ? "mio" : ""}"><small>${m.mio ? "Tú" : otro}</small>${esc(m.texto)}</div>`).join("")
      : `<p class="sub" style="text-align:center;padding:12px">Sin mensajes todavía.</p>`;
    $("chatMsgs").scrollTop = 1e9;
  } catch (e) { toast(e.message, "alert"); }
}

$("mioPanel").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-accion],[data-hilo]");
  if (!b) return;
  try {
    if (b.dataset.hilo) {
      chatHilo = b.dataset.hilo;
      document.querySelectorAll("[data-hilo]").forEach((x) => x.classList.toggle("ghost", x.dataset.hilo !== chatHilo));
      return cargarChat();
    }
    const acc = b.dataset.accion;
    if (acc === "ideas") { await llamar("actualizarMisIdeas", { token, gustos: $("edIdeas").value }); toast("Ideas guardadas", "check"); }
    if (acc === "revelar") {
      b.disabled = true;
      const r = await llamar("revelar", { token });
      await mostrarRuleta(r.nombres, r.indice, `Suerte, ${miNombre.split(" ")[0]}`, "Girando para descubrir a quién le regalas...", () => resultadoHtml(r.destino));
      cargarMio();
    }
    if (acc === "salir") { token = null; localStorage.removeItem("cetis69_token"); cargarMio(); }
  } catch (err) { toast(err.message, "alert"); }
});
$("mioPanel").addEventListener("change", async (e) => {
  if (e.target.dataset.accion !== "entregado") return;
  try {
    await llamar("marcarEntregado", { token, valor: e.target.checked });
    toast(e.target.checked ? "¡Regalo entregado!" : "Marcado como pendiente", "gift");
  } catch (err) { toast(err.message, "alert"); }
});
$("mioPanel").addEventListener("submit", async (e) => {
  if (e.target.id !== "chatForm") return;
  e.preventDefault();
  const t = $("chatTxt").value.trim();
  if (!t) return;
  try { await llamar("mensajeEnviar", { token, texto: t, comoDador: chatHilo === "dar" }); $("chatTxt").value = ""; cargarChat(); }
  catch (err) { toast(err.message, "alert"); }
});

/* ---------- participantes y compartir ---------- */
$("buscar").oninput = renderLista;
const enlace = location.href;
$("btnWa").href = "https://wa.me/?text=" + encodeURIComponent(`Únete al intercambio de CETIS 69: ${enlace}`);
$("btnCopiar").onclick = async () => { await navigator.clipboard.writeText(enlace); toast("Enlace copiado", "copy"); };
if (window.QRCode) QRCode.toCanvas($("qr"), enlace, { width: 160, color: { dark: "#0a1c17", light: "#f3ead7" } });

/* ---------- administración ---------- */
async function cargarAdmin() {
  adminData = await llamar("adminListar", { pass });
  if (!adminCfgListo) {
    adminCfgListo = true;
    const c = adminData.cfg;
    $("cfgMin").value = c.minimo; $("cfgRegistro").value = c.registroAbierto ? "1" : "0";
    $("cfgFecha").value = c.fecha || ""; $("cfgCierre").value = c.cierre || "";
    $("cfgPres").value = c.presupuesto || ""; $("cfgMoneda").value = c.moneda || "MXN"; $("cfgLugar").value = c.lugar || "";
  }
  pintarAdmin();
}
async function entrarAdmin() {
  pass = $("adminPass").value;
  try { await cargarAdmin(); $("adminLogin").hidden = true; $("adminPanel").hidden = false; }
  catch (e) { pass = null; msg("adminMsg", e.message, "err"); }
}
$("btnAdmin").onclick = entrarAdmin;
$("adminPass").onkeydown = (e) => { if (e.key === "Enter") entrarAdmin(); };

function pintarAdmin() {
  const d = adminData, sorteado = d.cfg.sorteado;
  $("admSub").textContent = `${d.participantes.length} registrados · ${sorteado ? "sorteo realizado" : "sorteo pendiente"} · ${d.participantes.filter((p) => p.entregado).length} entregados`;
  const q = $("admBuscar").value.trim().toLowerCase();
  const filas = d.participantes
    .filter((p) => p.nombre.toLowerCase().includes(q))
    .sort((a, b) => { const x = a[orden.k], y = b[orden.k]; return (x > y ? 1 : x < y ? -1 : 0) * (orden.asc ? 1 : -1); });
  $("admTabla").innerHTML = filas.length ? filas.map((p, i) => `<tr>
      <td>${i + 1}</td>
      <td>${esc(p.nombre)}</td>
      <td><input class="mini" data-grupo="${esc(p.id)}" value="${esc(p.grupo)}" ${sorteado ? "disabled" : ""} aria-label="Grupo de ${esc(p.nombre)}"></td>
      <td><span class="${verAsig ? "" : "blur"}">${esc(p.destino || "—")}</span></td>
      <td>${p.entregado ? ic("check") : "—"}</td>
      <td style="white-space:nowrap"><button class="btn sm ghost" data-pin="${esc(p.id)}" aria-label="Nuevo PIN para ${esc(p.nombre)}">${ic("key")}</button>
        <button class="btn sm ghost" data-del="${esc(p.id)}" aria-label="Eliminar a ${esc(p.nombre)}" ${sorteado ? "disabled" : ""}>${ic("trash")}</button></td>
    </tr>`).join("") : `<tr><td colspan="6" class="empty">Aún no hay registros.</td></tr>`;
}

document.querySelectorAll("th[data-k]").forEach((th) => (th.onclick = () => {
  orden = { k: th.dataset.k, asc: orden.k === th.dataset.k ? !orden.asc : true };
  pintarAdmin();
}));
$("admBuscar").oninput = pintarAdmin;
$("btnVerAsig").onclick = () => { verAsig = !verAsig; pintarAdmin(); };
$("btnActualizar").onclick = () => cargarAdmin().catch((e) => toast(e.message, "alert"));

$("admTabla").addEventListener("change", async (e) => {
  const id = e.target.dataset.grupo;
  if (!id) return;
  try { await llamar("adminEditar", { pass, id, accion: "grupo", valor: e.target.value }); toast("Grupo guardado", "check"); }
  catch (err) { toast(err.message, "alert"); }
});
$("admTabla").addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const id = b.dataset.pin || b.dataset.del;
  const p = adminData.participantes.find((x) => x.id === id);
  if (!p) return;
  try {
    if (b.dataset.pin) {
      const r = await llamar("adminEditar", { pass, id, accion: "pin" });
      openM(`<h3>Nuevo PIN</h3><p class="sub">${esc(p.nombre)}</p><div class="big">${esc(r.pin)}</div><p class="sub">Compártelo en privado. Solo se muestra esta vez.</p><button class="btn ghost" data-r="x">Cerrar</button>`);
      $("mbody").onclick = (ev) => { if (ev.target.closest("[data-r]")) closeM(); };
    }
    if (b.dataset.del && await ask("¿Eliminar participante?", `Se eliminará a ${p.nombre} del intercambio.`, "Eliminar")) {
      await llamar("adminEditar", { pass, id, accion: "eliminar" });
      toast("Participante eliminado", "trash"); cargarAdmin();
    }
  } catch (err) { toast(err.message, "alert"); }
});

$("btnGuardarCfg").onclick = async () => {
  try {
    await llamar("adminConfig", { pass, cfg: {
      minimo: $("cfgMin").value, registroAbierto: $("cfgRegistro").value === "1",
      fecha: $("cfgFecha").value, cierre: $("cfgCierre").value, presupuesto: $("cfgPres").value,
      moneda: $("cfgMoneda").value, lugar: $("cfgLugar").value
    } });
    msg("cfgMsg", "Configuración guardada.", "good");
  } catch (e) { msg("cfgMsg", e.message, "err"); }
};

$("btnSortear").onclick = async () => {
  if (!await ask("¿Realizar el sorteo?", `Se sortearán ${adminData.participantes.length} participantes y no habrá marcha atrás.`, "Sortear")) return;
  try { await llamar("adminSortear", { pass }); toast("Sorteo realizado", "wheel"); await cargarAdmin(); }
  catch (e) { toast(e.message, "alert"); }
};
$("btnReiniciar").onclick = async () => {
  if (!await ask("¿Reiniciar el sorteo?", "Se borrarán las asignaciones y los chats, y se reabrirá el registro.", "Reiniciar")) return;
  try { await llamar("adminReiniciar", { pass }); toast("Sorteo reiniciado", "refresh"); await cargarAdmin(); }
  catch (e) { toast(e.message, "alert"); }
};

$("btnCsv").onclick = () => {
  const filas = [["Nombre", "Grupo", "Le regala a", "Ideas", "Entregado"],
    ...adminData.participantes.map((p) => [p.nombre, p.grupo, p.destino, p.gustos, p.entregado ? "Sí" : "No"])];
  descargar("intercambio.csv", "\ufeff" + filas.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n"), "text/csv;charset=utf-8");
  toast("CSV exportado", "download");
};
$("btnJson").onclick = () => {
  descargar(`respaldo-intercambio-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify({ exportado: new Date().toISOString(), config: adminData.cfg, participantes: adminData.participantes.map(({ creado, ...r }) => r) }, null, 2),
    "application/json");
  toast("Respaldo exportado", "download");
};

renderGeneral();
