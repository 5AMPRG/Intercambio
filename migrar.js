
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

initializeApp({ projectId: "tareascetis69" });
const db = getFirestore();

(async () => {
  const viejos = await db.collection("intercambio_participantes").get();
  console.log(`Participantes encontrados: ${viejos.size}`);

  let batch = db.batch(), ops = 0;
  const enviar = async () => { if (ops) { await batch.commit(); batch = db.batch(); ops = 0; } };

  for (const d of viejos.docs) {
    const v = d.data(), creado = v.creado || FieldValue.serverTimestamp();
    // El PIN anterior queda marcado como "legacy": se verifica con el formato viejo y se re-cifra al entrar.
    batch.set(db.doc(`privado/${d.id}`), { nombre: v.nombre, gustos: v.gustos || "", pinHash: v.pin, legacy: true, tokenHash: "", intentos: 0, grupo: "", entregado: false, revelado: false, creado }, { merge: true });
    batch.set(db.doc(`publico/${d.id}`), { nombre: v.nombre, conIdeas: !!v.gustos, creado }, { merge: true });
    ops += 2;
    if (ops >= 400) await enviar();
  }
  await enviar();

  const old = (await db.doc("intercambio_config/estado").get()).data() || {};
  const presupuesto = parseFloat(String(old.presupuesto || "").replace(/[^\d.]/g, "")) || 0;
  await db.doc("config/estado").set({
    minimo: old.minimo || 4,
    registroAbierto: old.registroAbierto !== false,
    sorteado: !!old.sorteado,
    fecha: old.fecha || "",
    cierre: "",
    lugar: old.lugar || "",
    presupuesto,
    moneda: "MXN"
  }, { merge: true });
  console.log("Configuración migrada");

  const oldSorteo = (await db.doc("intercambio_config/sorteo").get()).data();
  if (oldSorteo?.asignaciones) {
    await db.doc("secreto/sorteo").set({
      asignaciones: oldSorteo.asignaciones,
      creado: FieldValue.serverTimestamp(),
      total: Object.keys(oldSorteo.asignaciones).length,
      migrado: true
    });
    console.log("Sorteo migrado");
  }

  console.log("Listo. Prueba entrar con un PIN anterior. Cuando todo funcione, borra intercambio_participantes e intercambio_config.");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });