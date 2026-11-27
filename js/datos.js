/*
  CAPA DE DATOS
  Este es el ÚNICO archivo que habla con Firebase.
  Los demás archivos le piden cosas ("dame el inventario", "guarda esto")
  sin saber cómo se guardan. Si mañana cambiamos Firebase por otra base
  de datos, solo hay que tocar este archivo.

  Palabras nuevas:
  - async / await: pedirle algo a internet toma tiempo. "await" significa
    "espera la respuesta antes de seguir con la siguiente línea".
  - Colección y documento: Firestore guarda los datos como carpetas
    (colecciones) llenas de fichas (documentos). Nuestra colección se
    llama "inventario" y cada ficha es un elemento (ej: SGIMI-001).
*/

import { auth as authProduccion, db as dbProduccion } from "./firebase-config.js";
import { authDemo, dbDemo } from "./firebase-config.demo.js";
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  writeBatch,
  addDoc,
  updateDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

export const modoDemostracion = new URLSearchParams(window.location.search).get("modo") === "demo";
const auth = modoDemostracion ? authDemo : authProduccion;
const db = modoDemostracion ? dbDemo : dbProduccion;

// Todos los usuarios tienen correo de Conaltura: vendedor@conaltura.com, ...
const DOMINIO = "@conaltura.com";
const COLECCION = "inventario";
const TRASLADOS = "traslados";
const COMPRAS = "compras";
const PROYECTOS = "proyectos";
const AGRUPACIONES = "agrupaciones";
const RESPONSABLES = "responsables";
const MOVIMIENTOS = "movimientos";

function coleccionRef(nombre) {
  if (!modoDemostracion) return collection(db, nombre);
  if (!auth.currentUser) throw new Error("La sesión de demostración aún no está lista.");
  return collection(db, "demoSessions", auth.currentUser.uid, nombre);
}

function documentoRef(nombre, id) {
  return doc(coleccionRef(nombre), id);
}

// Firebase devuelve las fechas en un formato propio (Timestamp).
// Esto las convierte en fechas normales de JavaScript.
function convertirFechas(datos) {
  for (const campo in datos) {
    if (datos[campo] && typeof datos[campo].toDate === "function") {
      datos[campo] = datos[campo].toDate();
    }
  }
  return datos;
}

// =====================================================================
// SESIÓN (iniciar, cerrar y saber quién está conectado)
// =====================================================================

// El rol sale de la primera parte del correo:
// "bodeguista@conaltura.com"  ->  "bodeguista"
function rolDesdeCorreo(correo) {
  return String(correo || "").split("@")[0].toLowerCase();
}

async function prepararDatosDemo(uid) {
  const inicializacion = doc(db, "demoSessions", uid, "metadata", "inicializada");
  const existente = await getDoc(inicializacion);
  if (existente.exists()) return;

  const registros = {
    inventario: [
      { codigo: "DEMO-001", nombre: "Sofá modular gris", categoria: "Mobiliario", ubicacion: "Sala de ventas - Proyecto 1", estado: "Bueno", responsable: "Vendedor", cantidad: 1, aprobacion: "Aprobado", aprobadoPor: "administrador", motivoRechazo: "", observaciones: "Elemento de muestra para solicitudes y traslados.", actualizadoPor: "administrador", actualizadoEn: serverTimestamp() },
      { codigo: "DEMO-002", nombre: "Cafetera de cápsulas", categoria: "Electrodomésticos", ubicacion: "Bodega central", estado: "Bueno", responsable: "Bodeguista", cantidad: 1, aprobacion: "Aprobado", aprobadoPor: "administrador", motivoRechazo: "", observaciones: "Disponible para reutilización.", actualizadoPor: "bodeguista", actualizadoEn: serverTimestamp() },
      { codigo: "DEMO-003", nombre: "Televisor 55 pulgadas", categoria: "Tecnología", ubicacion: "Sala de ventas - Proyecto 2", estado: "Bueno", responsable: "Vendedor", cantidad: 1, aprobacion: "Aprobado", aprobadoPor: "administrador", motivoRechazo: "", observaciones: "Traslado pendiente de decisión.", actualizadoPor: "administrador", actualizadoEn: serverTimestamp() },
      { codigo: "DEMO-004", nombre: "Mesa auxiliar de madera", categoria: "Mobiliario", ubicacion: "Sala de ventas - Proyecto 1", estado: "Regular", responsable: "Vendedor", cantidad: 1, aprobacion: "Aprobado", aprobadoPor: "administrador", motivoRechazo: "", observaciones: "Traslado aprobado, pendiente de envío.", actualizadoPor: "administrador", actualizadoEn: serverTimestamp() },
      { codigo: "DEMO-005", nombre: "Lámpara de pie", categoria: "Iluminación", ubicacion: "Apartamento modelo - Proyecto 1", estado: "Bueno", responsable: "Vendedor", cantidad: 1, aprobacion: "Pendiente", aprobadoPor: "", motivoRechazo: "", observaciones: "Pendiente de aprobación del Coordinador.", actualizadoPor: "vendedor", actualizadoEn: serverTimestamp() },
      { codigo: "DEMO-006", nombre: "Silla tapizada azul", categoria: "Mobiliario", ubicacion: "Sala de ventas - Proyecto 2", estado: "Malo", responsable: "Vendedor", cantidad: 1, aprobacion: "Aprobado", aprobadoPor: "administrador", motivoRechazo: "", observaciones: "Ejemplo de elemento en mal estado.", actualizadoPor: "vendedor", actualizadoEn: serverTimestamp() },
      { codigo: "DEMO-007", nombre: "Sofá modular gris", categoria: "Mobiliario", ubicacion: "Bodega central", estado: "Bueno", responsable: "Bodeguista", cantidad: 1, aprobacion: "Aprobado", aprobadoPor: "administrador", motivoRechazo: "", observaciones: "Alternativa disponible para reutilizar.", actualizadoPor: "bodeguista", actualizadoEn: serverTimestamp() },
      { codigo: "DEMO-008", nombre: "Silla auxiliar", categoria: "Mobiliario", ubicacion: "Sala de ventas - Proyecto 1", estado: "Bueno", responsable: "Vendedor", cantidad: 1, aprobacion: "Pendiente", aprobadoPor: "", motivoRechazo: "", observaciones: "Compra ficticia registrada en el ejemplo.", actualizadoPor: "compras", actualizadoEn: serverTimestamp() },
      { codigo: "DEMO-009", nombre: "Silla auxiliar", categoria: "Mobiliario", ubicacion: "Sala de ventas - Proyecto 1", estado: "Bueno", responsable: "Vendedor", cantidad: 1, aprobacion: "Pendiente", aprobadoPor: "", motivoRechazo: "", observaciones: "Compra ficticia registrada en el ejemplo.", actualizadoPor: "compras", actualizadoEn: serverTimestamp() }
    ],
    proyectos: [
      { id: "PROY-DEMO", nombre: "Proyecto de demostración", etapa: "En ejecución", cantidadAgrupaciones: 2, cantidadElementos: 9, valorReferenciaCOP: 0 }
    ],
    agrupaciones: [
      { id: "AGR-DEMO-1", proyectoId: "PROY-DEMO", tipo: "Sala de ventas", tipologia: "Principal", estado: "Activa", responsableId: "RESP-DEMO-1", cantidadElementos: 4, valorReferenciaCOP: 0 },
      { id: "AGR-DEMO-2", proyectoId: "PROY-DEMO", tipo: "Apartamento modelo", tipologia: "Muestra", estado: "Activa", responsableId: "RESP-DEMO-2", cantidadElementos: 3, valorReferenciaCOP: 0 }
    ],
    responsables: [
      { id: "RESP-DEMO-1", rol: "Vendedor", cargo: "Responsable sala demo", agrupaciones: ["AGR-DEMO-1"], notificaciones: "" },
      { id: "RESP-DEMO-2", rol: "Bodeguista", cargo: "Responsable bodega demo", agrupaciones: ["AGR-DEMO-2"], notificaciones: "" }
    ],
    movimientos: [
      { id: "MOV-DEMO-1", fecha: serverTimestamp(), codigo: "DEMO-001", tipo: "Registro inicial", origen: "Bodega central", destino: "Sala de ventas - Proyecto 1", responsableId: "RESP-DEMO-1", motivo: "Datos ficticios de demostración", notificadoA: "" }
    ],
    traslados: [
      { id: "TRAS-DEMO-1", codigoElemento: "DEMO-002", nombreElemento: "Cafetera de cápsulas", origen: "Bodega central", destino: "Sala de ventas - Proyecto 1", motivo: "Ejemplo en tránsito", estado: "En tránsito", solicitadoPor: "vendedor", solicitadoEn: serverTimestamp(), aprobadoPor: "coordinador", aprobadoEn: serverTimestamp(), enviadoPor: "bodeguista", enviadoEn: serverTimestamp() },
      { id: "TRAS-DEMO-2", codigoElemento: "DEMO-003", nombreElemento: "Televisor 55 pulgadas", origen: "Sala de ventas - Proyecto 2", destino: "Sala de ventas - Proyecto 1", motivo: "Ejemplo pendiente de aprobación", estado: "Solicitado", solicitadoPor: "vendedor", solicitadoEn: serverTimestamp() },
      { id: "TRAS-DEMO-3", codigoElemento: "DEMO-004", nombreElemento: "Mesa auxiliar de madera", origen: "Sala de ventas - Proyecto 1", destino: "Apartamento modelo - Proyecto 1", motivo: "Ejemplo pendiente de envío", estado: "Aprobado", solicitadoPor: "vendedor", solicitadoEn: serverTimestamp(), aprobadoPor: "coordinador", aprobadoEn: serverTimestamp() }
    ],
    compras: [
      { id: "COMPRA-DEMO-1", nombre: "Sofá modular gris", categoria: "Mobiliario", cantidad: 1, destino: "Sala de ventas - Proyecto 2", motivo: "Solicitud ficticia para mostrar reutilización.", elementoRelacionado: "", estado: "Solicitada", solicitadoPor: "vendedor", solicitadoEn: serverTimestamp() },
      { id: "COMPRA-DEMO-2", nombre: "Lámpara de mesa", categoria: "Iluminación", cantidad: 2, destino: "Apartamento modelo - Proyecto 1", motivo: "Solicitud ficticia aprobada.", elementoRelacionado: "", estado: "Aprobada", solicitadoPor: "vendedor", solicitadoEn: serverTimestamp() },
      { id: "COMPRA-DEMO-3", nombre: "Sillas auxiliares", categoria: "Mobiliario", cantidad: 2, destino: "Sala de ventas - Proyecto 1", motivo: "Compra ficticia para reportes.", elementoRelacionado: "", estado: "Comprada", solicitadoPor: "compras", solicitadoEn: serverTimestamp(), compradoPor: "compras", compradoEn: serverTimestamp(), valorUnitario: 180000, codigosCreados: ["DEMO-008", "DEMO-009"] },
      { id: "COMPRA-DEMO-4", nombre: "Sofá modular gris", categoria: "Mobiliario", cantidad: 1, destino: "Sala de ventas - Proyecto 2", motivo: "Se reutilizó un elemento existente.", elementoRelacionado: "", estado: "Reutilizada", solicitadoPor: "vendedor", solicitadoEn: serverTimestamp(), revisadoPor: "compras", revisadoEn: serverTimestamp(), reutilizaCodigo: "DEMO-007" }
    ]
  };

  const lote = writeBatch(db);
  for (const nombre in registros) {
    for (const dato of registros[nombre]) {
      const id = dato.id || dato.codigo;
      lote.set(doc(db, "demoSessions", uid, nombre, id), dato);
    }
  }
  lote.set(inicializacion, { creadoEn: serverTimestamp() });
  await lote.commit();
}

export async function iniciarSesion(usuario, contrasena) {
  // Se puede escribir solo "vendedor" o el correo completo
  let correo = usuario.trim().toLowerCase();
  if (!correo.includes("@")) correo = correo + DOMINIO;

  await signInWithEmailAndPassword(auth, correo, contrasena);
}

export async function cerrarSesion() {
  await signOut(auth);
}

// Avisa cada vez que alguien entra o sale.
// Llama a la función "cuandoCambie" con {correo, rol} o con null.
export function escucharSesion(cuandoCambie, cuandoFalle) {
  return onAuthStateChanged(auth, function (usuarioFirebase) {
    if (usuarioFirebase) {
      if (modoDemostracion) {
        prepararDatosDemo(usuarioFirebase.uid).then(function () {
          cuandoCambie({
            correo: "",
            rol: "demo",
            uid: usuarioFirebase.uid,
            esDemo: true
          });
        }).catch(cuandoFalle);
        return;
      }
      cuandoCambie({
        correo: usuarioFirebase.email,
        rol: rolDesdeCorreo(usuarioFirebase.email)
      });
    } else if (modoDemostracion) {
      signInAnonymously(auth).catch(cuandoFalle);
    } else {
      cuandoCambie(null);
    }
  }, cuandoFalle);
}

// Traduce los errores de Firebase a mensajes entendibles
export function mensajeDeError(error) {
  const codigo = error && error.code ? error.code : "";
  if (codigo === "auth/invalid-credential" || codigo === "auth/wrong-password" ||
      codigo === "auth/user-not-found" || codigo === "auth/invalid-email") {
    return "Usuario o contraseña incorrectos.";
  }
  if (codigo === "auth/too-many-requests") {
    return "Demasiados intentos. Espera unos minutos y vuelve a intentar.";
  }
  if (codigo === "auth/operation-not-allowed" && modoDemostracion) {
    return "La autenticación anónima no está habilitada en el proyecto sgimidemo.";
  }
  if (codigo === "auth/unauthorized-domain") {
    return "Este dominio aún no está autorizado en la configuración de Firebase Authentication.";
  }
  if (codigo === "auth/network-request-failed" || codigo === "unavailable") {
    return "No hay conexión a internet.";
  }
  if (codigo === "permission-denied") {
    return modoDemostracion
      ? "No se pudo acceder a los datos demo. Verifica que firestore.demo.rules esté publicado en sgimidemo."
      : "Tu rol no tiene permiso para hacer esto.";
  }
  return "Ocurrió un error: " + (error && error.message ? error.message : error);
}

// =====================================================================
// INVENTARIO (leer, guardar y borrar)
// =====================================================================

// Trae todos los elementos, ordenados por código
export async function leerInventario() {
  const resultado = await getDocs(coleccionRef(COLECCION));
  const lista = [];
  resultado.forEach(function (documento) {
    lista.push(convertirFechas(documento.data()));
  });
  lista.sort(function (a, b) { return String(a.codigo).localeCompare(String(b.codigo)); });
  return lista;
}

export function escucharInventarioEnTiempoReal(cuandoCambie, cuandoFalle) {
  return onSnapshot(coleccionRef(COLECCION), function (resultado) {
    const lista = [];
    resultado.forEach(function (documento) {
      lista.push(convertirFechas(documento.data()));
    });
    lista.sort(function (a, b) { return String(a.codigo).localeCompare(String(b.codigo)); });
    cuandoCambie(lista);
  }, cuandoFalle);
}

// Guarda uno o varios elementos de una sola vez.
// Si el código ya existe, actualiza solo los campos que le mandamos
// (por eso al reimportar un Excel no se pierde la foto).
export async function guardarElementos(elementos, rolQueGuarda) {
  // Firestore deja guardar máximo 500 cosas por lote, así que vamos de a 400
  for (let inicio = 0; inicio < elementos.length; inicio += 400) {
    const lote = writeBatch(db);
    for (const el of elementos.slice(inicio, inicio + 400)) {
      const ficha = documentoRef(COLECCION, el.codigo);
      lote.set(ficha, Object.assign({}, el, {
        actualizadoPor: rolQueGuarda,
        actualizadoEn: serverTimestamp()
      }), { merge: true });
    }
    await lote.commit();
  }
}

// Importa las hojas relacionadas del libro del proyecto, conservando sus IDs
// para enlazar inventario, agrupaciones, responsables y movimientos.
export async function guardarLibroProyecto(libro, rolQueGuarda) {
  const registros = [
    ...libro.proyectos.map(function (dato) { return { coleccion: PROYECTOS, dato: dato }; }),
    ...libro.agrupaciones.map(function (dato) { return { coleccion: AGRUPACIONES, dato: dato }; }),
    ...libro.responsables.map(function (dato) { return { coleccion: RESPONSABLES, dato: dato }; }),
    ...libro.movimientos.map(function (dato) { return { coleccion: MOVIMIENTOS, dato: dato }; }),
    ...libro.inventario.map(function (dato) { return { coleccion: COLECCION, dato: dato }; })
  ];

  for (let inicio = 0; inicio < registros.length; inicio += 400) {
    const lote = writeBatch(db);
    for (const registro of registros.slice(inicio, inicio + 400)) {
      const dato = registro.dato;
      const ficha = documentoRef(registro.coleccion, dato.id || dato.codigo);
      const actualizado = registro.coleccion === COLECCION
        ? Object.assign({}, dato, {
            actualizadoPor: rolQueGuarda,
            actualizadoEn: serverTimestamp()
          })
        : dato;
      lote.set(ficha, actualizado, { merge: true });
    }
    await lote.commit();
  }
}

async function leerColeccion(nombre) {
  const resultado = await getDocs(coleccionRef(nombre));
  const lista = [];
  resultado.forEach(function (documento) {
    lista.push(Object.assign({}, convertirFechas(documento.data()), { id: documento.id }));
  });
  lista.sort(function (a, b) { return String(a.id).localeCompare(String(b.id)); });
  return lista;
}

export async function leerProyectos() {
  return leerColeccion(PROYECTOS);
}

export async function leerAgrupaciones() {
  return leerColeccion(AGRUPACIONES);
}

export async function leerResponsables() {
  return leerColeccion(RESPONSABLES);
}

export async function leerMovimientos() {
  return leerColeccion(MOVIMIENTOS);
}

// Aprueba o rechaza varios elementos de una vez (Coordinador o Administrador).
// Solo cambia los datos de aprobación; el resto del elemento queda igual.
export async function decidirAprobacion(codigos, decision, motivo, rolQueDecide) {
  for (let inicio = 0; inicio < codigos.length; inicio += 400) {
    const lote = writeBatch(db);
    for (const codigo of codigos.slice(inicio, inicio + 400)) {
      lote.update(documentoRef(COLECCION, codigo), {
        aprobacion: decision,                       // "Aprobado" o "Rechazado"
        aprobadoPor: rolQueDecide,
        aprobadoEn: serverTimestamp(),
        motivoRechazo: decision === "Rechazado" ? motivo : ""
      });
    }
    await lote.commit();
  }
}

// Borra todo el inventario, traslados y compras (solo el Administrador)
export async function vaciarInventario() {
  const fichas = [];
  for (const nombre of [COLECCION, TRASLADOS, COMPRAS]) {
    const resultado = await getDocs(coleccionRef(nombre));
    resultado.forEach(function (documento) { fichas.push(documento.ref); });
  }

  for (let inicio = 0; inicio < fichas.length; inicio += 400) {
    const lote = writeBatch(db);
    for (const ficha of fichas.slice(inicio, inicio + 400)) lote.delete(ficha);
    await lote.commit();
  }
}

// =====================================================================
// TRASLADOS (solicitar, aprobar, enviar y recibir)
// =====================================================================
// Cada traslado es una ficha en la colección "traslados" con su estado:
//   Solicitado -> Aprobado -> En tránsito -> Recibido
//              -> Rechazado

// Trae todos los traslados, del más nuevo al más viejo
export async function leerTraslados() {
  const resultado = await getDocs(coleccionRef(TRASLADOS));
  const lista = [];
  resultado.forEach(function (documento) {
    // El id lo crea Firebase; lo guardamos para poder actualizar la ficha
    lista.push(Object.assign({ id: documento.id }, convertirFechas(documento.data())));
  });
  lista.sort(function (a, b) { return (b.solicitadoEn || 0) - (a.solicitadoEn || 0); });
  return lista;
}

export function escucharTrasladosEnTiempoReal(cuandoCambie, cuandoFalle) {
  return onSnapshot(coleccionRef(TRASLADOS), function (resultado) {
    const lista = [];
    resultado.forEach(function (documento) {
      lista.push(Object.assign({ id: documento.id }, convertirFechas(documento.data())));
    });
    lista.sort(function (a, b) { return (b.solicitadoEn || 0) - (a.solicitadoEn || 0); });
    cuandoCambie(lista);
  }, cuandoFalle);
}

// Crea una solicitud nueva (Vendedor o Administrador)
export async function crearSolicitud(solicitud, rolQueSolicita) {
  await addDoc(coleccionRef(TRASLADOS), {
    codigoElemento: solicitud.codigoElemento,
    nombreElemento: solicitud.nombreElemento,
    origen: solicitud.origen,
    destino: solicitud.destino,
    motivo: solicitud.motivo,
    estado: "Solicitado",
    solicitadoPor: rolQueSolicita,
    solicitadoEn: serverTimestamp()
  });
}

// Mueve el traslado al siguiente estado según la acción:
//   "aprobar" / "rechazar"  -> Coordinador (o Administrador)
//   "enviar" / "recibir"    -> Bodeguista (o Administrador)
export async function avanzarTraslado(traslado, accion, rol, motivo) {
  const ficha = documentoRef(TRASLADOS, traslado.id);

  if (accion === "aprobar") {
    await updateDoc(ficha, { estado: "Aprobado", aprobadoPor: rol, aprobadoEn: serverTimestamp(), motivoRechazo: "" });
  } else if (accion === "rechazar") {
    await updateDoc(ficha, { estado: "Rechazado", aprobadoPor: rol, aprobadoEn: serverTimestamp(), motivoRechazo: motivo });
  } else if (accion === "enviar") {
    await updateDoc(ficha, { estado: "En tránsito", enviadoPor: rol, enviadoEn: serverTimestamp() });
  } else if (accion === "recibir") {
    // Al recibir pasan DOS cosas al mismo tiempo (en un lote):
    // el traslado queda "Recibido" y el elemento cambia de ubicación.
    // Si una falla, no se guarda ninguna.
    const lote = writeBatch(db);
    lote.update(ficha, { estado: "Recibido", recibidoPor: rol, recibidoEn: serverTimestamp() });
    lote.update(documentoRef(COLECCION, traslado.codigoElemento), {
      ubicacion: traslado.destino,
      ultimoTraslado: traslado.id
    });
    await lote.commit();
  }
}

// =====================================================================
// COMPRAS (solicitar, revisar y registrar)
// =====================================================================
// Estados:  Solicitada -> Aprobada -> Comprada
//                      -> Reutilizada (había uno igual: no se compra)
//                      -> Rechazada

export async function leerCompras() {
  const resultado = await getDocs(coleccionRef(COMPRAS));
  const lista = [];
  resultado.forEach(function (documento) {
    lista.push(Object.assign({ id: documento.id }, convertirFechas(documento.data())));
  });
  lista.sort(function (a, b) { return (b.solicitadoEn || 0) - (a.solicitadoEn || 0); });
  return lista;
}

export async function crearSolicitudCompra(solicitud, rolQueSolicita) {
  await addDoc(coleccionRef(COMPRAS), {
    nombre: solicitud.nombre,
    categoria: solicitud.categoria,
    cantidad: solicitud.cantidad,
    destino: solicitud.destino,
    motivo: solicitud.motivo,
    elementoRelacionado: solicitud.elementoRelacionado || "",
    estado: "Solicitada",
    solicitadoPor: rolQueSolicita,
    solicitadoEn: serverTimestamp()
  });
}

// Compras decide: "Aprobada", "Rechazada" o "Reutilizada"
export async function revisarCompra(compra, decision, motivo, codigoReutilizado, rol) {
  await updateDoc(documentoRef(COMPRAS, compra.id), {
    estado: decision,
    revisadoPor: rol,
    revisadoEn: serverTimestamp(),
    motivoRechazo: motivo || "",
    reutilizaCodigo: codigoReutilizado || ""
  });
}

// Registra la compra: crea los elementos nuevos en el inventario y marca
// la solicitud como "Comprada", todo en un solo lote.
export async function registrarCompra(compra, elementosNuevos, valorUnitario, rol) {
  const lote = writeBatch(db);
  for (const el of elementosNuevos) {
    lote.set(documentoRef(COLECCION, el.codigo), Object.assign({}, el, {
      actualizadoPor: rol,
      actualizadoEn: serverTimestamp()
    }));
  }
  lote.update(documentoRef(COMPRAS, compra.id), {
    estado: "Comprada",
    compradoPor: rol,
    compradoEn: serverTimestamp(),
    valorUnitario: valorUnitario,
    codigosCreados: elementosNuevos.map(function (el) { return el.codigo; })
  });
  await lote.commit();
}
