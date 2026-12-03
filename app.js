import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";

const app = initializeApp({
  apiKey: "AIzaSyD0CQQHAEueHkKj99WhBb0p603xjWgZMpQ",
  authDomain: "tareascetis69.firebaseapp.com",
  projectId: "tareascetis69",
  storageBucket: "tareascetis69.firebasestorage.app",
  messagingSenderId: "335813918134",
  appId: "1:335813918134:web:ca414522aea6e84aac1517"
});
const db = getFirestore(app);
const fns = getFunctions(app, "us-central1");

/* ---------- utilidades ---------- */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ini = (n) => n.split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();
const fechaCorta = (x) => (x ? new Date(x.toDate ? x.toDate() : x).toLocaleDateString("es-MX", { day: "numeric", month: "short" }) : "");
const dinero = (n, m) => new Intl.NumberFormat("es-MX", { style: "currency", currency: m || "MXN", maximumFractionDigits: 0 }).format(n || 0);
const diasHasta = (f) => Math.ceil((new Date(f + "T00:00").getTime() - Date.now()) / 864e5);
const aviso = (id, t, tipo = "") => ($(id).innerHTML = t ? `<p class="msg ${tipo}">${esc(t)}</p>` : "");
function toast(t) { const el = $("toast"); el.textContent = t; el.classList.add("show"); clearTimeout(el.t); el.t = setTimeout(() => el.classList.remove("show"), 3200); }
function descargar(nombre, texto, tipo) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([texto], { type: tipo })); a.download = nombre; a.click(); URL.revokeObjectURL(a.href); }
const llamar = async (nombre, datos = {}) => {
  try { return (await httpsCallable(fns, nombre)(datos)).data; }
  catch (e) { const x = new Error(e.message || "Algo salió mal. Intenta de nuevo."); x.code = e.code; throw x; }
};

/* ---------- estado ---------- */
let cfg = { minimo: 4, registroAbierto: true, sorteado: false }, pub = [], cargado = false;
let token = localStorage.getItem("cetis69_token"), pass = null, adminData = null, adminCfgListo = false;
let chatHilo = "dar", orden = { k: "nombre", asc: true }, verAsig = false;
const PAL = ["#14463a", "#8c2f39", "#1d5a4a", "#a8873f", "#0f3a30", "#6e2430"];

/* ---------- ruleta ---------- */
function dibujar(c, nombres, rot) {
  const x = c.getContext("2d"), W = c.width, R = W / 2;
  x.clearRect(0, 0, W, W);
  if (!nombres.length) {
    x.fillStyle = "rgba(255,255,255,.06)"; x.beginPath(); x.arc(R, R, R - 8, 0, 7); x.fill();
    x.fillStyle = "#a9b8ac"; x.font = "28px Inter, sans-serif"; x.textAlign = "center"; x.fillText("Esperando participantes", R, R + 10);
    return;
  }
  const seg = (2 * Math.PI) / nombres.length;
  nombres.forEach((n, i) => {
    const a = rot + i * seg - Math.PI / 2;
    x.beginPath(); x.moveTo(R, R); x.arc(R, R, R - 8, a, a + seg); x.closePath();
    x.fillStyle = PAL[i % PAL.length]; x.fill(); x.strokeStyle = "rgba(243,234,215,.35)"; x.stroke();
    x.save(); x.translate(R, R); x.rotate(a + seg / 2); x.textAlign = "right"; x.fillStyle = "#f3ead7";
    x.font = `600 ${Math.max(12, Math.min(28, 480 / nombres.length))}px Inter, sans-serif`;
    x.fillText(n.length > 16 ? n.slice(0, 15) + "…" : n, R - 30, 8); x.restore();
  });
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

/* ---------- navegación ---------- */
function irA(tab) {
  document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll("main section").forEach((s) => s.classList.toggle("active", s.id === tab));
  if (tab === "mio") cargarMio();
}
document.querySelectorAll("nav button").forEach((b) => (b.onclick = () => irA(b.dataset.tab)));

/* ---------- datos públicos en tiempo real ---------- */
onSnapshot(doc(db, "config/estado"), (s) => { cfg = { ...cfg, ...(s.data() || {}) }; renderGeneral(); }, () => toast("Sin conexión con la base de datos"));
onSnapshot(collection(db, "publico"), (s) => {
  cargado = true;
  pub = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.creado?.seconds || 0) - (b.creado?.seconds || 0));
  renderGeneral();
}, () => toast("Sin conexión con la base de datos"));

function renderGeneral() { renderChips(); renderLista(); renderSorteo(); }

function renderChips() {
  const n = pub.length, c = [];
  if (cfg.sorteado) c.push(["done", "Sorteo realizado"]);
  else if (!cfg.registroAbierto) c.push(["warn", `Registro cerrado · ${n} inscritos`]);
  else if (n >= cfg.minimo) c.push(["ok", `Listos para sortear · ${n} inscritos`]);
  else c.push(["warn", `Faltan ${cfg.minimo - n} para sortear`]);
  if (cfg.fecha) { const d = diasHasta(cfg.fecha); c.push(["", d > 0 ? `Faltan ${d} días` : d === 0 ? "¡Es hoy! 🎉" : "Intercambio realizado"]); }
  if (cfg.presupuesto) c.push(["", `Presupuesto ${dinero(cfg.presupuesto, cfg.moneda)}`]);
  if (cfg.lugar) c.push(["", `📍 ${cfg.lugar}`]);
  $("chips").innerHTML = c.map(([k, t]) => `<span class="chip ${k}">${esc(t)}</span>`).join("");
}

function renderLista() {
  const q = $("buscar").value.trim().toLowerCase(), min = cfg.minimo ?? 4;
  const f = pub.filter((p) => p.nombre.toLowerCase().includes(q));
  $("stTotal").textContent = pub.length; $("stMin").textContent = min; $("stFalta").textContent = Math.max(0, min - pub.length);
  $("gridPersonas").innerHTML = !cargado ? `<p class="empty">Cargando participantes…</p>`
    : f.length ? f.map((p) => `<div class="person"><div class="avatar">${esc(ini(p.nombre))}</div><div><b>${esc(p.nombre)}</b><small>Se unió el ${fechaCorta(p.creado)} · ${p.conIdeas ? "💡 Con ideas" : "Sin ideas aún"}</small></div></div>`).join("")
    : `<p class="empty">Sin resultados.</p>`;
}

function renderSorteo() {
  const n = pub.length, min = cfg.minimo ?? 4;
  $("barra").style.width = Math.min(100, Math.round((n / Math.max(min, 1)) * 100)) + "%";
  $("sorteoSub").textContent = cfg.sorteado ? "El sorteo ya se realizó. Entra a Mi intercambio para descubrir a quién le regalas."
    : n < min ? `Hay ${n} de ${min} participantes necesarios.`
    : "Ya hay suficientes participantes. El administrador realizará el sorteo.";
  dibujar($("ruedaMain"), pub.map((p) => p.nombre), 0);
}

/* ---------- registro ---------- */
$("btnRegistrar").onclick = async () => {
  const b = $("btnRegistrar"); b.disabled = true;
  try {
    const r = await llamar("registrar", { nombre: $("regNombre").value, pin: $("regPin").value, gustos: $("regGustos").value, acepto: $("regAcepto").checked });
    token = r.token; localStorage.setItem("cetis69_token", token);
    ["regNombre", "regPin", "regGustos"].forEach((k) => ($(k).value = "")); $("regAcepto").checked = false;
    aviso("regMsg", "");
    toast(`¡Bienvenido, ${r.nombre.split(" ")[0]}! 🎁`);
    irA("mio");
  } catch (e) { aviso("regMsg", e.message, "err"); }
  b.disabled = false;
};

/* ---------- mi intercambio ---------- */
function mostrarMio(conSesion) { $("mioLogin").hidden = conSesion; $("mioPanel").hidden = !conSesion; }

async function cargarMio() {
  mostrarMio(!!token);
  if (!token) return;
  $("mioPanel").innerHTML = `<p class="empty">Cargando…</p>`;
  try { pintarMio(await llamar("miIntercambio", { token })); }
  catch (e) {
    if (e.code === "functions/unauthenticated") { token = null; localStorage.removeItem("cetis69_token"); mostrarMio(false); aviso("mioMsg", e.message, "err"); }
    else toast(e.message);
  }
}

$("btnEntrar").onclick = async () => {
  try {
    const r = await llamar("entrar", { nombre: $("mioNombre").value, pin: $("mioPin").value });
    token = r.token; localStorage.setItem("cetis69_token", token);
    $("mioPin").value = ""; aviso("mioMsg", ""); cargarMio();
  } catch (e) { aviso("mioMsg", e.message, "err"); }
};

function pintarMio(d) {
  const c = d.cfg;
  let h = `<div class="glass"><h2>Hola, ${esc(d.nombre.split(" ")[0])}</h2>`;
  if (!c.sorteado) {
    h += `<p class="sub">Aún no hay sorteo. Puedes editar tus ideas de regalo mientras tanto.</p>
      <label for="edIdeas">Ideas de regalo</label>
      <textarea id="edIdeas" maxlength="200">${esc(d.gustos)}</textarea>
      <button class="btn" data-accion="ideas">Guardar ideas</button>`;
  } else if (d.revelado && d.destino) {
    h += `<div style="text-align:center"><p class="sub">Te tocó regalarle a</p><div class="big">${esc(d.destino.nombre)}</div></div>
      ${d.destino.gustos ? `<p class="tip">💡 Ideas: ${esc(d.destino.gustos)}</p>` : ""}
      <p class="tip">🔒 Es un secreto. No se lo digas a nadie.</p>`;
  } else {
    h += `<p class="sub">El sorteo ya se realizó. Gira tu ruleta para descubrir a quién le regalas.</p>
      <button class="btn gold" data-accion="revelar">🎡 Girar mi ruleta</button>`;
  }
  h += `</div>`;
  if (c.sorteado) h += `<div class="glass"><label style="display:flex;gap:8px;align-items:center;margin:0"><input type="checkbox" data-accion="entregado" style="width:auto" ${d.entregado ? "checked" : ""}> Ya entregué mi regalo</label></div>`;
  if (c.sorteado && d.revelado) h += `<div class="glass"><h3>Chat anónimo</h3>
      <div class="row">
        <button class="btn sm ${chatHilo === "dar" ? "" : "ghost"}" data-hilo="dar">Tu amigo secreto</button>
        <button class="btn sm ${chatHilo === "recibir" ? "" : "ghost"}" data-hilo="recibir">Quien te regala</button>
      </div>
      <div class="msgs" id="chatMsgs"></div>
      <form id="chatForm"><textarea id="chatTxt" maxlength="500" placeholder="Escribe un mensaje anónimo…"></textarea><button class="btn sm" style="margin-top:8px">Enviar</button></form></div>`;
  h += `<button class="btn ghost" data-accion="salir">Salir de esta sesión</button>`;
  $("mioPanel").innerHTML = h;
  if (c.sorteado && d.revelado) cargarChat();
}

async function revelar(b) {
  const r = await llamar("revelar", { token });
  b.insertAdjacentHTML("afterend", `<div class="wheel-box"><i class="pointer"></i><canvas id="rueda" width="600" height="600"></canvas></div>`);
  b.remove();
  if (r.indice >= 0) await girar($("rueda"), r.nombres, r.indice, 6000);
  cargarMio();
}

async function cargarChat() {
  try {
    const d = await llamar("mensajesLeer", { token });
    const lista = chatHilo === "dar" ? d.dar : d.recibir;
    const otro = chatHilo === "dar" ? "Tu amigo secreto" : "Quien te regala";
    $("chatMsgs").innerHTML = lista.length
      ? lista.map((m) => `<div class="bub ${m.mio ? "mio" : ""}"><small>${m.mio ? "Tú" : otro}</small>${esc(m.texto)}</div>`).join("")
      : `<p class="empty">Sin mensajes todavía.</p>`;
    $("chatMsgs").scrollTop = 1e9;
  } catch (e) { toast(e.message); }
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
    if (acc === "ideas") { await llamar("actualizarMisIdeas", { token, gustos: $("edIdeas").value }); toast("Ideas guardadas 💚"); }
    if (acc === "revelar") { b.disabled = true; await revelar(b); }
    if (acc === "salir") { token = null; localStorage.removeItem("cetis69_token"); cargarMio(); }
  } catch (err) { toast(err.message); }
});
$("mioPanel").addEventListener("change", async (e) => {
  if (e.target.dataset.accion !== "entregado") return;
  try {
    await llamar("marcarEntregado", { token, valor: e.target.checked });
    toast(e.target.checked ? "¡Regalo entregado! 🎁" : "Marcado como pendiente");
  } catch (err) { toast(err.message); }
});
$("mioPanel").addEventListener("submit", async (e) => {
  if (e.target.id !== "chatForm") return;
  e.preventDefault();
  const t = $("chatTxt").value.trim();
  if (!t) return;
  try { await llamar("mensajeEnviar", { token, texto: t, comoDador: chatHilo === "dar" }); $("chatTxt").value = ""; cargarChat(); }
  catch (err) { toast(err.message); }
});

/* ---------- participantes y compartir ---------- */
$("buscar").oninput = renderLista;
const url = location.href;
$("btnWa").href = "https://wa.me/?text=" + encodeURIComponent(`Únete al intercambio de CETIS 69: ${url}`);
$("btnCopiar").onclick = async () => { await navigator.clipboard.writeText(url); toast("Enlace copiado"); };
if (window.QRCode) QRCode.toCanvas($("qr"), url, { width: 160, color: { dark: "#0a1c17", light: "#f3ead7" } });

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
  catch (e) { pass = null; aviso("adminMsg", e.message, "err"); }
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
      <td><input class="mini" data-grupo="${esc(p.id)}" value="${esc(p.grupo)}" ${sorteado ? "disabled" : ""}></td>
      <td><span class="${verAsig ? "" : "blur"}">${esc(p.destino || "—")}</span></td>
      <td>${p.entregado ? "✅" : "⏳"}</td>
      <td style="white-space:nowrap"><button class="btn sm ghost" data-pin="${esc(p.id)}">PIN</button>
        <button class="btn sm ghost" data-del="${esc(p.id)}" aria-label="Eliminar a ${esc(p.nombre)}" ${sorteado ? "disabled" : ""}>🗑</button></td>
    </tr>`).join("") : `<tr><td colspan="6" class="empty">Sin resultados.</td></tr>`;
}

document.querySelectorAll("th[data-k]").forEach((th) => (th.onclick = () => {
  orden = { k: th.dataset.k, asc: orden.k === th.dataset.k ? !orden.asc : true };
  pintarAdmin();
}));
$("admBuscar").oninput = pintarAdmin;
$("btnVerAsig").onclick = () => { verAsig = !verAsig; pintarAdmin(); };
$("btnActualizar").onclick = () => cargarAdmin().catch((e) => toast(e.message));

$("admTabla").addEventListener("change", async (e) => {
  const id = e.target.dataset.grupo;
  if (!id) return;
  try { await llamar("adminEditar", { pass, id, accion: "grupo", valor: e.target.value }); toast("Grupo guardado"); }
  catch (err) { toast(err.message); }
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
      alert(`Nuevo PIN de ${p.nombre}: ${r.pin}\n\nCompártelo en privado. Se muestra solo esta vez.`);
    }
    if (b.dataset.del && confirm(`¿Eliminar a ${p.nombre} del intercambio?`)) {
      await llamar("adminEditar", { pass, id, accion: "eliminar" });
      toast("Participante eliminado"); cargarAdmin();
    }
  } catch (err) { toast(err.message); }
});

$("btnGuardarCfg").onclick = async () => {
  try {
    await llamar("adminConfig", { pass, cfg: {
      minimo: $("cfgMin").value, registroAbierto: $("cfgRegistro").value === "1",
      fecha: $("cfgFecha").value, cierre: $("cfgCierre").value, presupuesto: $("cfgPres").value,
      moneda: $("cfgMoneda").value, lugar: $("cfgLugar").value
    } });
    aviso("cfgMsg", "Configuración guardada.", "ok");
  } catch (e) { aviso("cfgMsg", e.message, "err"); }
};

$("btnSortear").onclick = async () => {
  if (!confirm("¿Realizar el sorteo? No hay marcha atrás.")) return;
  try { await llamar("adminSortear", { pass }); toast("Sorteo realizado 🎉"); await cargarAdmin(); }
  catch (e) { toast(e.message); }
};
$("btnReiniciar").onclick = async () => {
  if (!confirm("¿Reiniciar el sorteo? Se borrarán las asignaciones y los chats.")) return;
  try { await llamar("adminReiniciar", { pass }); toast("Sorteo reiniciado"); await cargarAdmin(); }
  catch (e) { toast(e.message); }
};

$("btnCsv").onclick = () => {
  const filas = [["Nombre", "Grupo", "Le regala a", "Ideas", "Entregado"],
    ...adminData.participantes.map((p) => [p.nombre, p.grupo, p.destino, p.gustos, p.entregado ? "Sí" : "No"])];
  descargar("intercambio.csv", "\ufeff" + filas.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n"), "text/csv;charset=utf-8");
};
$("btnJson").onclick = () => descargar(
  `respaldo-intercambio-${new Date().toISOString().slice(0, 10)}.json`,
  JSON.stringify({ exportado: new Date().toISOString(), config: adminData.cfg, participantes: adminData.participantes.map(({ creado, ...r }) => r) }, null, 2),
  "application/json"
);

renderGeneral();