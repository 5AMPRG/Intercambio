const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue, Timestamp } = require("firebase-admin/firestore");
const crypto = require("crypto");

initializeApp();
const db = getFirestore();
const ADMIN_PASS = defineSecret("ADMIN_PASS");
const conSecreto = { secrets: [ADMIN_PASS] };
const cfgRef = db.doc("config/estado");
const sorteoRef = db.doc("secreto/sorteo");
const CFG_DEF = { minimo: 4, registroAbierto: true, sorteado: false, fecha: "", cierre: "", lugar: "", presupuesto: 0, moneda: "MXN" };

const fail = (code, m) => new HttpsError(code, m);
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const nuevoToken = () => crypto.randomBytes(32).toString("base64url");
const slug = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const hashPin = (pin, salt) => new Promise((ok, ko) => crypto.scrypt(pin, salt, 32, (e, k) => (e ? ko(e) : ok(k.toString("hex")))));
const iguales = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const barajar = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const cfgActual = async (t) => ({ ...CFG_DEF, ...((t ? await t.get(cfgRef) : await cfgRef.get()).data() || {}) });
const asignaciones = async () => (await sorteoRef.get()).data()?.asignaciones || null;
const cierreVencido = (c) => !!c.cierre && Date.now() > new Date(c.cierre + "T23:59:59-07:00").getTime();
const datosDe = async (id) => { const d = (await db.doc(`privado/${id}`).get()).data(); return { nombre: d.nombre, gustos: d.gustos }; };
const esAdmin = (pass) => { if (!iguales(String(pass || ""), ADMIN_PASS.value())) throw fail("permission-denied", "Contraseña de administrador incorrecta."); };

async function sesion(tok) {
  const q = typeof tok === "string" && tok.length >= 40 ? await db.collection("privado").where("tokenHash", "==", sha(tok)).limit(1).get() : null;
  if (!q || q.empty) throw fail("unauthenticated", "Tu sesión expiró. Vuelve a entrar con tu PIN.");
  return { id: q.docs[0].id, ref: q.docs[0].ref, d: q.docs[0].data() };
}

/* Sorteo con grupos: nadie se toca a sí mismo ni a alguien de su mismo grupo (familia, pareja, etc.) */
function asignar(gente) {
  for (let intento = 0; intento < 300; intento++) {
    const grupos = {};
    barajar([...gente]).forEach((p) => (grupos[p.grupo ? "g:" + p.grupo : "i:" + p.id] ||= []).push(p));
    const seq = Object.values(grupos).sort((a, b) => b.length - a.length).flat();
    const n = seq.length, idx = [...Array(n).keys()];
    const pos = [...idx.filter((k) => k % 2 === 0), ...idx.filter((k) => k % 2 === 1)];
    const ord = new Array(n);
    pos.forEach((p, k) => (ord[p] = seq[k]));
    if (ord.every((p, k) => !p.grupo || p.grupo !== ord[(k + 1) % n].grupo)) {
      const m = {};
      ord.forEach((p, k) => (m[p.id] = ord[(k + 1) % n].id));
      return m;
    }
  }
  return null;
}

/* ---------- Participantes ---------- */
exports.registrar = onCall(async ({ data = {} }) => {
  const nombre = String(data.nombre || "").trim().replace(/\s+/g, " ").slice(0, 60);
  const id = slug(nombre), pin = String(data.pin || ""), gustos = String(data.gustos || "").trim().slice(0, 200);
  if (nombre.length < 3 || !id) throw fail("invalid-argument", "Escribe tu nombre completo.");
  if (!/^\d{4}$/.test(pin)) throw fail("invalid-argument", "El PIN debe tener exactamente 4 números.");
  if (data.acepto !== true) throw fail("invalid-argument", "Acepta participar para registrarte.");
  const salt = crypto.randomBytes(16).toString("hex"), pinHash = await hashPin(pin, salt), tok = nuevoToken();
  await db.runTransaction(async (t) => {
    const cfg = await cfgActual(t);
    if (!cfg.registroAbierto || cfg.sorteado) throw fail("failed-precondition", "El registro está cerrado.");
    if (cierreVencido(cfg)) throw fail("failed-precondition", "El plazo de registro ya venció.");
    const ref = db.doc(`privado/${id}`);
    if ((await t.get(ref)).exists) throw fail("already-exists", "Ese nombre ya está registrado. Entra en Mi intercambio.");
    t.set(ref, { nombre, gustos, pinHash, salt, tokenHash: sha(tok), intentos: 0, grupo: "", entregado: false, revelado: false, creado: FieldValue.serverTimestamp() });
    t.set(db.doc(`publico/${id}`), { nombre, conIdeas: gustos.length > 0, creado: FieldValue.serverTimestamp() });
  });
  return { token: tok, nombre };
});

exports.entrar = onCall(async ({ data = {} }) => {
  const id = slug(String(data.nombre || ""));
  const ref = id ? db.doc(`privado/${id}`) : null;
  const snap = ref ? await ref.get() : null;
  if (!snap || !snap.exists) throw fail("not-found", "No encontramos ese nombre. Escríbelo como lo registraste.");
  const d = snap.data();
  if (d.bloqueadoHasta && d.bloqueadoHasta.toMillis() > Date.now()) throw fail("resource-exhausted", "Demasiados intentos. Espera 15 minutos.");
  const ok = d.legacy
    ? iguales(sha("cetis69|" + String(data.pin || "")), d.pinHash)
    : iguales(await hashPin(String(data.pin || ""), d.salt), d.pinHash);
  if (!ok) {
    const n = (d.intentos || 0) + 1;
    await ref.update(n >= 5 ? { intentos: 0, bloqueadoHasta: Timestamp.fromMillis(Date.now() + 15 * 60e3) } : { intentos: n });
    throw fail("permission-denied", "PIN incorrecto.");
  }
  const tok = nuevoToken();
  const extra = {};
  if (d.legacy) {
    // Primer inicio de sesión tras la migración: el PIN se vuelve a cifrar con scrypt.
    const salt = crypto.randomBytes(16).toString("hex");
    Object.assign(extra, { salt, pinHash: await hashPin(String(data.pin), salt), legacy: FieldValue.delete() });
  }
  await ref.update({ tokenHash: sha(tok), intentos: 0, bloqueadoHasta: FieldValue.delete(), ...extra });
  return { token: tok, nombre: d.nombre };
});

exports.miIntercambio = onCall(async ({ data = {} }) => {
  const s = await sesion(data.token);
  const cfg = await cfgActual();
  const out = { nombre: s.d.nombre, gustos: s.d.gustos, entregado: !!s.d.entregado, revelado: !!s.d.revelado, cfg };
  const destino = cfg.sorteado && s.d.revelado ? (await asignaciones())?.[s.id] : null;
  if (destino) out.destino = await datosDe(destino);
  return out;
});

exports.revelar = onCall(async ({ data = {} }) => {
  const s = await sesion(data.token);
  const asig = await asignaciones();
  if (!asig || !asig[s.id]) throw fail("failed-precondition", "Aún no hay sorteo.");
  const otros = (await db.collection("publico").get()).docs.filter((x) => x.id !== s.id);
  await s.ref.update({ revelado: true });
  return { nombres: otros.map((x) => x.data().nombre), indice: otros.findIndex((x) => x.id === asig[s.id]), destino: await datosDe(asig[s.id]) };
});

exports.actualizarMisIdeas = onCall(async ({ data = {} }) => {
  const s = await sesion(data.token);
  if ((await cfgActual()).sorteado) throw fail("failed-precondition", "El sorteo ya se realizó; ya no se pueden cambiar las ideas.");
  const gustos = String(data.gustos || "").trim().slice(0, 200);
  await s.ref.update({ gustos });
  await db.doc(`publico/${s.id}`).update({ conIdeas: gustos.length > 0 });
  return { ok: true };
});

exports.marcarEntregado = onCall(async ({ data = {} }) => {
  const s = await sesion(data.token);
  if (!(await cfgActual()).sorteado) throw fail("failed-precondition", "Aún no hay sorteo.");
  await s.ref.update({ entregado: data.valor === true });
  return { ok: true };
});

/* ---------- Chat anónimo: un hilo por pareja giver→receptor ---------- */
exports.mensajeEnviar = onCall(async ({ data = {} }) => {
  const s = await sesion(data.token);
  const asig = await asignaciones();
  const texto = String(data.texto || "").trim().slice(0, 500);
  if (!asig) throw fail("failed-precondition", "Aún no hay sorteo.");
  if (!texto) throw fail("invalid-argument", "Escribe un mensaje.");
  const dador = data.comoDador !== false;
  const hilo = dador ? `${s.id}__${asig[s.id]}` : `${Object.keys(asig).find((k) => asig[k] === s.id)}__${s.id}`;
  await db.collection("mensajes").add({ hilo, autor: dador ? "giver" : "receiver", texto, creado: FieldValue.serverTimestamp() });
  return { ok: true };
});

exports.mensajesLeer = onCall(async ({ data = {} }) => {
  const s = await sesion(data.token);
  const asig = await asignaciones();
  if (!asig) return { dar: [], recibir: [] };
  const hDar = `${s.id}__${asig[s.id]}`, hRec = `${Object.keys(asig).find((k) => asig[k] === s.id)}__${s.id}`;
  const snap = await db.collection("mensajes").where("hilo", "in", [hDar, hRec]).get();
  const docs = snap.docs.map((x) => x.data()).sort((a, b) => (a.creado?.toMillis() || 0) - (b.creado?.toMillis() || 0));
  const vista = (hilo, esDador) => docs.filter((m) => m.hilo === hilo).map((m) => ({ texto: m.texto, mio: esDador ? m.autor === "giver" : m.autor === "receiver" }));
  return { dar: vista(hDar, true), recibir: vista(hRec, false) };
});

/* ---------- Administración ---------- */
exports.adminListar = onCall(conSecreto, async ({ data = {} }) => {
  esAdmin(data.pass);
  const cfg = await cfgActual();
  const asig = (await asignaciones()) || {};
  const snap = await db.collection("privado").get();
  const nombres = Object.fromEntries(snap.docs.map((x) => [x.id, x.data().nombre]));
  return {
    cfg,
    participantes: snap.docs.map((x) => {
      const d = x.data();
      return { id: x.id, nombre: d.nombre, gustos: d.gustos, grupo: d.grupo || "", entregado: !!d.entregado, revelado: !!d.revelado, creado: d.creado ? d.creado.toMillis() : 0, destino: asig[x.id] ? nombres[asig[x.id]] : "" };
    })
  };
});

exports.adminConfig = onCall(conSecreto, async ({ data = {} }) => {
  esAdmin(data.pass);
  const c = data.cfg || {};
  const fecha = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
  await cfgRef.set({
    minimo: Math.max(3, Math.min(500, parseInt(c.minimo, 10) || 3)),
    registroAbierto: !!c.registroAbierto,
    fecha: fecha(c.fecha),
    cierre: fecha(c.cierre),
    lugar: String(c.lugar || "").slice(0, 40),
    presupuesto: Math.max(0, Number(c.presupuesto) || 0),
    moneda: String(c.moneda || "MXN").slice(0, 3).toUpperCase()
  }, { merge: true });
  return { ok: true };
});

exports.adminSortear = onCall(conSecreto, async ({ data = {} }) => {
  esAdmin(data.pass);
  await db.runTransaction(async (t) => {
    const cfg = await cfgActual(t);
    if (cfg.sorteado) throw fail("failed-precondition", "El sorteo ya se realizó.");
    const people = (await t.get(db.collection("privado"))).docs.map((x) => ({ id: x.id, grupo: x.data().grupo || "" }));
    if (people.length < cfg.minimo) throw fail("failed-precondition", `Faltan participantes: ${people.length} de ${cfg.minimo}.`);
    const asig = asignar(people);
    if (!asig) throw fail("failed-precondition", "Los grupos no permiten un sorteo válido. Revisa los grupos.");
    t.set(sorteoRef, { asignaciones: asig, creado: FieldValue.serverTimestamp(), total: people.length });
    t.set(cfgRef, { sorteado: true, registroAbierto: false }, { merge: true });
  });
  return { ok: true };
});

exports.adminEditar = onCall(conSecreto, async ({ data = {} }) => {
  esAdmin(data.pass);
  if (!/^[a-z0-9-]+$/.test(data.id || "")) throw fail("invalid-argument", "Participante no válido.");
  const ref = db.doc(`privado/${data.id}`);
  if (!(await ref.get()).exists) throw fail("not-found", "Participante no encontrado.");
  const sorteado = (await cfgActual()).sorteado;
  if (data.accion === "grupo") {
    if (sorteado) throw fail("failed-precondition", "Ya no puedes cambiar grupos después del sorteo.");
    await ref.update({ grupo: String(data.valor || "").trim().slice(0, 30) });
    return { ok: true };
  }
  if (data.accion === "pin") {
    const pin = String(crypto.randomInt(10000)).padStart(4, "0"), salt = crypto.randomBytes(16).toString("hex");
    await ref.update({ pinHash: await hashPin(pin, salt), salt, legacy: FieldValue.delete(), tokenHash: "", intentos: 0, bloqueadoHasta: FieldValue.delete() });
    return { pin };
  }
  if (data.accion === "eliminar") {
    if (sorteado) throw fail("failed-precondition", "Reinicia el sorteo antes de eliminar participantes.");
    await Promise.all([ref.delete(), db.doc(`publico/${data.id}`).delete()]);
    return { ok: true };
  }
  throw fail("invalid-argument", "Acción no válida.");
});

exports.adminReiniciar = onCall(conSecreto, async ({ data = {} }) => {
  esAdmin(data.pass);
  const [msgs, privs] = await Promise.all([db.collection("mensajes").get(), db.collection("privado").get()]);
  await Promise.all([
    ...msgs.docs.map((d) => d.ref.delete()),
    ...privs.docs.map((d) => d.ref.update({ entregado: false, revelado: false })),
    sorteoRef.delete(),
    cfgRef.set({ sorteado: false, registroAbierto: true }, { merge: true })
  ]);
  return { ok: true };
});
