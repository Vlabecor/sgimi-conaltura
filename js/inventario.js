/*
  MÓDULO DE INVENTARIO
  Responde a la nota de la cartelera:
  "¿Se puede realizar un inventario inicial de lo que se tiene
   en la parte de salas y bodegas?"  ->  ¡Sí! A mano o desde un Excel.

  Aquí está todo lo del inventario:
    - Ver el inventario con filtros
    - Registrar un elemento a mano (con foto)
    - Importar desde Excel y exportar a Excel

  Los datos se leen y se guardan con las funciones de datos.js
  (que es el archivo que habla con Firebase).
*/

import {
  leerInventario,
  escucharInventarioEnTiempoReal,
  escucharTrasladosEnTiempoReal,
  guardarElementos,
  guardarLibroProyecto,
  vaciarInventario,
  mensajeDeError
} from "./datos.js";
import {
  escapar, normalizar, mostrarCargando, aprobacionDe, etiquetaAprobacion, opciones,
  CATEGORIAS, ESTADOS, UBICACIONES, RESPONSABLES, cantidadDe
} from "./utilidades.js";
import { historialHtml, codigosEnTraslado } from "./traslados.js";

// =====================================================================
// 1. LISTAS FIJAS (categorías, ubicaciones, etc. están en utilidades.js)
// =====================================================================
const APROBACIONES = ["Pendiente", "Aprobado", "Rechazado"];

// Columnas que debe tener el Excel (en este orden)
const COLUMNAS_EXCEL = ["Código", "Nombre", "Categoría", "Ubicación", "Estado", "Responsable", "Observaciones"];

// Quién está conectado y dónde dibujamos (los recibe cada pantalla)
let usuario = null;
let contenido = null;

// Copia del inventario que trajimos de Firebase, para filtrar sin
// volver a pedirlo a internet cada vez que alguien escribe en el buscador
let inventarioCargado = [];
let trasladosCargados = [];
let cancelarSuscripcionesInventario = [];

export function detenerEscuchasInventario() {
  for (const cancelar of cancelarSuscripcionesInventario) cancelar();
  cancelarSuscripcionesInventario = [];
}

// =====================================================================
// 2. AYUDANTES
// =====================================================================
// Busca un valor en una lista sin importar tildes ni mayúsculas.
// Devuelve el valor bien escrito, o null si no está.
function buscarEnLista(lista, valor) {
  return lista.find(function (item) { return normalizar(item) === normalizar(valor); }) || null;
}

// Crea un código nuevo: SGIMI-001, SGIMI-002, ...
function nuevoCodigo(lista) {
  let mayor = 0;
  for (const el of lista) {
    const numero = parseInt(String(el.codigo).replace(/\D/g, ""), 10);
    if (numero > mayor) mayor = numero;
  }
  return "SGIMI-" + String(mayor + 1).padStart(3, "0");
}

// Ubicaciones donde el rol conectado puede registrar elementos.
// El Vendedor solo registra en salas y apartamentos modelo:
// la bodega es responsabilidad del Bodeguista.
// (Las reglas de Firebase revisan lo mismo en el servidor.)
function ubicacionesPermitidas() {
  if (usuario.rol === "vendedor") {
    return UBICACIONES.filter(function (u) { return u !== "Bodega central"; });
  }
  return UBICACIONES;
}

// Datos de aprobación de lo que se registra:
// - Lo que registra el Administrador queda aprobado de una.
// - Lo que registran el Vendedor o el Bodeguista queda PENDIENTE
//   hasta que el Coordinador lo revise (quien registra no se aprueba
//   a sí mismo). Las reglas de Firebase revisan lo mismo.
function datosDeAprobacion(rolActual) {
  const rol = rolActual || (usuario && usuario.rol);
  if (rol === "administrador") {
    return { aprobacion: "Aprobado", aprobadoPor: "administrador", motivoRechazo: "" };
  }
  return { aprobacion: "Pendiente", aprobadoPor: "", motivoRechazo: "" };
}

// =====================================================================
// 3. PANTALLA: VER INVENTARIO (todos los roles)
// =====================================================================
export function mostrarVerInventario(cajaContenido, usuarioConectado) {
  detenerEscuchasInventario();
  contenido = cajaContenido;
  usuario = usuarioConectado;

  contenido.innerHTML =
    "<h2>Inventario</h2>" +
    '<p class="subtitulo">Sincronización en tiempo real activa. Los cambios se reflejan automáticamente.</p>' +
    '<div id="resumen" class="resumen"></div>' +
    '<div class="filtros">' +
    '  <input id="filtroTexto" placeholder="Buscar por nombre o código">' +
    '  <select id="filtroUbicacion">' + opciones(UBICACIONES, "Todas las ubicaciones") + "</select>" +
    '  <select id="filtroEstado">' + opciones(ESTADOS, "Todos los estados") + "</select>" +
    '  <select id="filtroAprobacion">' + opciones(APROBACIONES, "Toda aprobación") + "</select>" +
    (usuario.rol !== "consulta"
      ? '  <button id="botonExportar" class="boton">⬇ Descargar Excel</button>'
      : "") +
    "</div>" +
    '<div id="panelHistorial"></div>' +
    '<div id="tablaInventario">' + mostrarCargando("Cargando inventario...") + "</div>";

  // Cada vez que cambie un filtro, volvemos a dibujar la tabla
  document.getElementById("filtroTexto").addEventListener("input", dibujarTabla);
  document.getElementById("filtroUbicacion").addEventListener("change", dibujarTabla);
  document.getElementById("filtroEstado").addEventListener("change", dibujarTabla);
  document.getElementById("filtroAprobacion").addEventListener("change", dibujarTabla);
  const botonExportar = document.getElementById("botonExportar");
  if (botonExportar) botonExportar.addEventListener("click", exportarExcel);

  function mostrarError(error) {
    const caja = document.getElementById("tablaInventario");
    if (caja) caja.innerHTML = '<p class="lista-errores">' + escapar(mensajeDeError(error)) + "</p>";
  }

  cancelarSuscripcionesInventario = [
    escucharInventarioEnTiempoReal(function (elementos) {
      if (!document.getElementById("tablaInventario")) return;
      inventarioCargado = elementos;
      dibujarTabla();
    }, mostrarError),
    escucharTrasladosEnTiempoReal(function (traslados) {
      if (!document.getElementById("tablaInventario")) return;
      trasladosCargados = traslados;
      dibujarTabla();
    }, mostrarError)
  ];
}

function dibujarTabla() {
  const caja = document.getElementById("tablaInventario");
  if (!caja) return; // por si ya cambiaron de pantalla

  const texto     = normalizar(document.getElementById("filtroTexto").value);
  const ubicacion = document.getElementById("filtroUbicacion").value;
  const estado    = document.getElementById("filtroEstado").value;
  const aprobacion = document.getElementById("filtroAprobacion").value;

  // Filtramos: solo quedan los que cumplen todo lo elegido
  const filtrados = inventarioCargado.filter(function (el) {
    const coincideTexto = normalizar(el.nombre + " " + el.codigo).includes(texto);
    const coincideUbic  = ubicacion === "" || el.ubicacion === ubicacion;
    const coincideEst   = estado === "" || el.estado === estado;
    const coincideAprob = aprobacion === "" || aprobacionDe(el) === aprobacion;
    return coincideTexto && coincideUbic && coincideEst && coincideAprob;
  });

  // Resumen: cuántos hay en cada estado
  const totalUnidades = filtrados.reduce(function (total, el) { return total + cantidadDe(el); }, 0);
  let resumen = '<div class="cuadro">Unidades<br><b>' + totalUnidades + "</b></div>";
  for (const est of ESTADOS) {
    const cantidad = filtrados.filter(function (el) { return el.estado === est; })
      .reduce(function (total, el) { return total + cantidadDe(el); }, 0);
    resumen += '<div class="cuadro estado-' + normalizar(est) + '">' + est + "<br><b>" + cantidad + "</b></div>";
  }
  const pendientes = filtrados.filter(function (el) { return aprobacionDe(el) === "Pendiente"; })
    .reduce(function (total, el) { return total + cantidadDe(el); }, 0);
  resumen += '<div class="cuadro aprobacion-pendiente">⏳ Pendientes<br><b>' + pendientes + "</b></div>";
  document.getElementById("resumen").innerHTML = resumen;

  if (inventarioCargado.length === 0) {
    caja.innerHTML = '<p class="vacio">Aún no hay elementos en el inventario. ' +
      "El Vendedor, el Bodeguista o el Administrador pueden registrarlos en <b>Registrar elementos</b> " +
      "(a mano o importando un Excel).</p>";
    return;
  }
  if (filtrados.length === 0) {
    caja.innerHTML = '<p class="vacio">Ningún elemento coincide con los filtros.</p>';
    return;
  }

  let html = '<div class="tabla-scroll"><table><thead><tr>' +
    "<th>Foto</th><th>Código</th><th>Nombre</th><th>Cantidad</th><th>Categoría</th>" +
    "<th>Ubicación</th><th>Proyecto / agrupación</th><th>Estado físico</th><th>Estado de gestión</th><th>Responsable</th><th>Aprobación</th><th>Observaciones</th><th>Historial</th>" +
    "</tr></thead><tbody>";

  const enTraslado = codigosEnTraslado(trasladosCargados);

  for (const el of filtrados) {
    // Solo mostramos fotos que sean imágenes guardadas por nosotros
    const fotoValida = typeof el.foto === "string" && el.foto.startsWith("data:image/");
    const foto = fotoValida
      ? '<img class="miniatura" src="' + el.foto + '" alt="Foto de ' + escapar(el.nombre) + '">'
      : '<span class="sin-foto">Sin foto</span>';
    html += "<tr>" +
      "<td>" + foto + "</td>" +
      '<td class="col-codigo">' + escapar(el.codigo) +
        (el.codigoOriginal && el.codigoOriginal !== el.codigo
          ? "<br><small>Original: " + escapar(el.codigoOriginal) + "</small>" : "") + "</td>" +
      "<td>" + escapar(el.nombre) + "</td>" +
      "<td>" + cantidadDe(el) + "</td>" +
      "<td>" + escapar(el.categoriaOriginal && normalizar(el.categoriaOriginal) !== normalizar(el.categoria)
        ? el.categoria + " · " + el.categoriaOriginal : el.categoria) + "</td>" +
      "<td>" + escapar(el.ubicacion) +
        (enTraslado.includes(el.codigo) ? '<div class="en-traslado">🚚 En traslado</div>' : "") + "</td>" +
      "<td>" + escapar([el.proyectoNombre || el.proyectoId, el.agrupacionNombre || el.agrupacionId,
        el.espacio, el.ubicacionOriginal && el.ubicacionOriginal !== el.agrupacionId ? el.ubicacionOriginal : ""]
        .filter(Boolean).join(" · ")) + "</td>" +
      '<td><span class="estado estado-' + normalizar(el.estado) + '">' + escapar(el.estado) + "</span>" +
        (el.estadoOriginal && normalizar(el.estadoOriginal) !== normalizar(el.estado)
          ? "<br><small>Original: " + escapar(el.estadoOriginal) + "</small>" : "") + "</td>" +
      "<td>" + escapar(el.estadoGestion || "—") + "</td>" +
      "<td>" + escapar(el.responsableNombre || el.responsableOriginal || el.responsable) + "</td>" +
      "<td>" + etiquetaAprobacion(el) + "</td>" +
      "<td>" + escapar(el.observaciones) + "</td>" +
      '<td><button class="boton boton-mini boton-secundario" data-historial="' + escapar(el.codigo) + '">🕓 Ver</button></td>' +
      "</tr>";
  }
  html += "</tbody></table></div>";
  caja.innerHTML = html;

  // Botón "Ver" historial: muestra el recorrido del elemento arriba de la tabla
  caja.querySelectorAll("[data-historial]").forEach(function (boton) {
    boton.addEventListener("click", function () {
      const el = inventarioCargado.find(function (e) { return e.codigo === boton.dataset.historial; });
      const panel = document.getElementById("panelHistorial");
      panel.innerHTML = historialHtml(el, trasladosCargados);
      document.getElementById("cerrarHistorial").addEventListener("click", function () { panel.innerHTML = ""; });
      panel.scrollIntoView({ behavior: "smooth" });
    });
  });
}

// =====================================================================
// 4. PANTALLA: REGISTRAR ELEMENTOS (Vendedor, Bodeguista y Administrador)
// =====================================================================
export function mostrarRegistrar(cajaContenido, usuarioConectado) {
  contenido = cajaContenido;
  usuario = usuarioConectado;

  let html =
    "<h2>Registrar elementos</h2>" +

    // --- Opción A: importar desde Excel ---
    '<div class="bloque">' +
    "  <h3>Opción A · Inventario inicial desde Excel</h3>" +
    "  <p>Sube un Excel (.xlsx) con columnas equivalentes a: <b>" + COLUMNAS_EXCEL.join(", ") + "</b>. " +
    "  Se detecta la hoja de inventario aunque no sea la primera. Si el código ya existe, se actualiza; si no, se agrega. " +
    "También puedes cargar el libro del proyecto con sus hojas de Proyectos, Agrupaciones, Responsables, Inventario y Movimientos (solo Administrador).</p>" +
    (usuario.rol !== "administrador"
      ? '  <p class="aviso">⏳ Lo que registres queda <b>Pendiente</b> hasta que el Coordinador lo apruebe.</p>'
      : "") +
    (usuario.rol === "vendedor"
      ? '  <p class="aviso">Como Vendedor puedes subir el inventario de salas de ventas y apartamentos modelo. ' +
        "Las filas de la Bodega central se rechazan (esas las sube el Bodeguista).</p>"
      : "") +
    '  <div class="fila-botones">' +
    '    <button id="botonPlantilla" class="boton boton-secundario">⬇ Plantilla sencilla</button>' +
    '    <button id="botonPlantillaCompleta" class="boton boton-secundario">⬇ Plantilla con proyectos y movimientos</button>' +
    '    <label class="boton">⬆ Cargar Excel<input type="file" id="archivoExcel" accept=".xlsx,.xls,.csv" hidden></label>' +
    "  </div>" +
    '  <div id="resultadoImportacion"></div>' +
    "</div>" +

    // --- Opción B: registrar uno por uno ---
    '<div class="bloque">' +
    "  <h3>Opción B · Registrar un elemento a mano</h3>" +
    '  <form id="formElemento" class="formulario-grid">' +
    '    <label>Nombre *<input id="elNombre" required maxlength="100" placeholder="Ej: Sofá 3 puestos gris"></label>' +
    '    <label>Categoría *<select id="elCategoria" required>' + opciones(CATEGORIAS, "Elige...") + "</select></label>" +
    '    <label>Ubicación *<select id="elUbicacion" required>' + opciones(ubicacionesPermitidas(), "Elige...") + "</select></label>" +
    '    <label>Estado *<select id="elEstado" required>' + opciones(ESTADOS, "Elige...") + "</select></label>" +
    '    <label>Responsable *<select id="elResponsable" required>' + opciones(RESPONSABLES, "Elige...") + "</select></label>" +
    '    <label>Foto<input type="file" id="elFoto" accept="image/*"></label>' +
    '    <label class="ancho-completo">Observaciones<input id="elObservaciones" maxlength="300" placeholder="Ej: tiene un rayón en el brazo derecho"></label>' +
    '    <button type="submit" id="botonGuardar" class="boton ancho-completo">Guardar elemento</button>' +
    "  </form>" +
    '  <p id="mensajeGuardado" class="oculto"></p>' +
    "</div>";

  // El Administrador puede vaciar el inventario (útil para hacer demos)
  if (usuario.rol === "administrador") {
    html +=
      '<div class="bloque peligro">' +
      "  <h3>Zona del administrador</h3>" +
      '  <button id="botonVaciar" class="boton boton-peligro">Vaciar todo el inventario</button>' +
      "</div>";
  }

  contenido.innerHTML = html;

  document.getElementById("botonPlantilla").addEventListener("click", descargarPlantilla);
  document.getElementById("botonPlantillaCompleta").addEventListener("click", descargarPlantillaCompleta);
  document.getElementById("archivoExcel").addEventListener("change", importarExcel);
  document.getElementById("formElemento").addEventListener("submit", guardarElemento);

  const botonVaciar = document.getElementById("botonVaciar");
  if (botonVaciar) {
    botonVaciar.addEventListener("click", async function () {
      if (!confirm("¿Seguro? Se borrarán TODOS los elementos del inventario.")) return;
      botonVaciar.disabled = true;
      try {
        await vaciarInventario();
        alert("Inventario vaciado.");
      } catch (error) {
        alert(mensajeDeError(error));
      }
      botonVaciar.disabled = false;
    });
  }
}

// Muestra un mensaje verde (éxito) o rojo (error) debajo del formulario
function avisoGuardado(texto, esError) {
  const mensaje = document.getElementById("mensajeGuardado");
  mensaje.textContent = texto;
  mensaje.className = esError ? "lista-errores" : "exito";
}

// Guardar un elemento escrito a mano
async function guardarElemento(evento) {
  evento.preventDefault();
  const formulario = evento.target;
  const boton = document.getElementById("botonGuardar");
  boton.disabled = true;
  boton.textContent = "Guardando...";

  try {
    // Necesitamos el inventario actual para saber qué código sigue
    const inventario = await leerInventario();

    // Si subieron una foto, la achicamos para que quepa en la base de datos
    const archivoFoto = document.getElementById("elFoto").files[0];
    const foto = archivoFoto ? await reducirFoto(archivoFoto) : "";

    const elemento = {
      codigo: nuevoCodigo(inventario),
      nombre: document.getElementById("elNombre").value.trim(),
      categoria: document.getElementById("elCategoria").value,
      ubicacion: document.getElementById("elUbicacion").value,
      estado: document.getElementById("elEstado").value,
      responsable: document.getElementById("elResponsable").value,
      observaciones: document.getElementById("elObservaciones").value.trim(),
      foto: foto
    };
    Object.assign(elemento, datosDeAprobacion());

    await guardarElementos([elemento], usuario.rol);
    avisoGuardado("✔ Se guardó " + elemento.nombre + " con el código " + elemento.codigo +
      (elemento.aprobacion === "Pendiente" ? ". Queda pendiente de aprobación." : "."), false);
    formulario.reset();
  } catch (error) {
    avisoGuardado(mensajeDeError(error), true);
  }

  boton.disabled = false;
  boton.textContent = "Guardar elemento";
}

// Convierte la foto en una imagen pequeña (máx. 320 px) guardable como texto
function reducirFoto(archivo) {
  return new Promise(function (resolver) {
    const lector = new FileReader();
    lector.onload = function () {
      const imagen = new Image();
      imagen.onload = function () {
        const escala = Math.min(1, 320 / Math.max(imagen.width, imagen.height));
        const lienzo = document.createElement("canvas");
        lienzo.width = Math.round(imagen.width * escala);
        lienzo.height = Math.round(imagen.height * escala);
        lienzo.getContext("2d").drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
        resolver(lienzo.toDataURL("image/jpeg", 0.7));
      };
      imagen.onerror = function () { resolver(""); };
      imagen.src = lector.result;
    };
    lector.readAsDataURL(archivo);
  });
}

// =====================================================================
// 5. EXCEL: IMPORTAR, EXPORTAR Y PLANTILLA
// =====================================================================
// Usamos la librería SheetJS (archivo js/lib/xlsx.full.min.js), que
// nos da el objeto "XLSX" para leer y crear archivos de Excel.

// Lee todas las hojas para encontrar inventarios aunque no estén en la primera pestaña.
function leerArchivoExcel(archivo) {
  return new Promise(function (resolver, rechazar) {
    const lector = new FileReader();
    lector.onload = function () {
      try {
        const libro = XLSX.read(lector.result, { type: "array" });
        resolver(libro.SheetNames.map(function (nombre) {
          const hoja = libro.Sheets[nombre];
          const matriz = XLSX.utils.sheet_to_json(hoja, { header: 1, defval: "", raw: true });
          const filaTitulos = matriz.findIndex(function (fila, indice) {
            return indice < 20 && pareceEncabezadoInventario(fila);
          });
          return {
            nombre: nombre,
            filas: XLSX.utils.sheet_to_json(hoja, {
              defval: "",
              raw: true,
              range: filaTitulos < 0 ? 0 : filaTitulos
            })
          };
        }));
      } catch (error) {
        rechazar(error);
      }
    };
    lector.onerror = function () { rechazar(lector.error || new Error("No se pudo leer el archivo.")); };
    lector.readAsArrayBuffer(archivo);
  });
}

function pareceEncabezadoInventario(fila) {
  const encabezados = fila.map(encabezadoNormalizado);
  const nombre = ["nombre", "elemento", "articulo", "item", "producto", "descripcion", "description", "assetname", "itemname"]
    .some(function (alias) { return encabezados.some(function (valor) { return valor.includes(alias); }); });
  const campoInventario = ["codigo", "id", "assetid", "sku", "categoria", "category", "ubicacion", "location", "estado", "status", "cantidad", "price", "valor"]
    .some(function (alias) { return encabezados.some(function (valor) { return valor.includes(alias); }); });
  return nombre && campoInventario;
}

function encabezadoNormalizado(texto) {
  return normalizar(texto).replace(/[^a-z0-9]/g, "");
}

function normalizarFila(filaOriginal) {
  const fila = {};
  for (const titulo in filaOriginal) fila[encabezadoNormalizado(titulo)] = filaOriginal[titulo];
  return fila;
}

function campo(fila, nombres) {
  for (const nombre of nombres) {
    const clave = encabezadoNormalizado(nombre);
    if (fila[clave] !== undefined && fila[clave] !== null && String(fila[clave]).trim() !== "") {
      return fila[clave];
    }
  }
  return "";
}

function hojaPorNombre(hojas, nombres) {
  const buscados = nombres.map(encabezadoNormalizado);
  const exacta = hojas.find(function (hoja) {
    return buscados.includes(encabezadoNormalizado(hoja.nombre));
  });
  if (exacta) return exacta;
  return hojas.find(function (hoja) {
    const nombre = encabezadoNormalizado(hoja.nombre);
    return buscados.some(function (buscado) { return nombre.includes(buscado); });
  }) || null;
}

function hojaInventario(hojas) {
  const nombrada = hojaPorNombre(hojas, ["inventario", "inventory", "activos"]);
  if (nombrada) return nombrada;
  const camposNombre = ["nombre", "elemento", "articulo", "item", "producto", "descripcion", "description", "assetname", "itemname"];
  return hojas.find(function (hoja) {
    if (!hoja.filas.length) return false;
    const encabezados = Object.keys(normalizarFila(hoja.filas[0]));
    return camposNombre.some(function (nombre) { return encabezados.includes(encabezadoNormalizado(nombre)); });
  }) || null;
}

function esLibroRelacionado(hojas) {
  return hojaPorNombre(hojas, ["proyectos", "proyecto", "projects", "project"]) &&
    (hojaPorNombre(hojas, ["responsables", "responsable", "responsible"]) ||
     hojaPorNombre(hojas, ["movimientos", "movimiento", "movements", "movement", "history"]));
}

function estadoNormalizado(valor) {
  const estado = buscarEnLista(ESTADOS, valor);
  if (estado) return estado;
  const texto = normalizar(valor);
  if (["malo", "danado", "danada", "roto", "rota", "perdido", "perdida", "averiado"].includes(texto)) return "Malo";
  if (["bueno", "nueva", "nuevo", "ok"].includes(texto)) return "Bueno";
  return "Regular";
}

function categoriaNormalizada(valor) {
  return buscarEnLista(CATEGORIAS, valor) || "Otro";
}

function ubicacionNormalizada(valor, tipo, proyectoId) {
  const ubicacion = buscarEnLista(UBICACIONES, valor);
  if (ubicacion) return ubicacion;
  const origen = normalizar([valor, tipo].join(" "));
  if (proyectoId === "BOD" || origen.includes("bodega")) return "Bodega central";
  const numeroProyecto = /pry-[bd]/i.test(String(proyectoId)) ? "2" : "1";
  if (origen.includes("apartamento") || origen.includes("modelo")) {
    return "Apartamento modelo - Proyecto " + numeroProyecto;
  }
  return "Sala de ventas - Proyecto " + numeroProyecto;
}

function responsableNormalizado(valor) {
  const responsable = buscarEnLista(RESPONSABLES, valor);
  if (responsable) return responsable;
  const texto = normalizar(valor);
  if (texto.includes("bodega")) return "Bodeguista";
  if (texto.includes("compras") || texto.includes("compra")) return "Compras";
  if (texto.includes("administr")) return "Administrador";
  if (texto.includes("vendedor") || texto.includes("asesor")) return "Vendedor";
  return "Coordinador de sala";
}

function idValido(valor) {
  return String(valor || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
}

function numero(valor) {
  const resultado = Number(valor);
  return Number.isFinite(resultado) ? Math.round(resultado) : 0;
}

function fechaExcel(valor) {
  if (valor instanceof Date) return valor;
  const serial = Number(valor);
  if (Number.isFinite(serial) && serial > 0) {
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
  }
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

export function parsearLibroRelacionado(hojas, rolActual) {
  const hojaProyectos = hojaPorNombre(hojas, ["proyectos", "proyecto", "projects", "project"]);
  const hojaAgrupaciones = hojaPorNombre(hojas, ["agrupaciones", "agrupacion", "locations", "location", "spaces", "space"]);
  const hojaResponsables = hojaPorNombre(hojas, ["responsables", "responsable", "responsible"]);
  const hojaMovimientos = hojaPorNombre(hojas, ["movimientos", "movimiento", "movements", "movement", "history"]);
  const errores = [];
  const advertencias = [];

  const proyectos = (hojaProyectos ? hojaProyectos.filas : []).map(function (original, indice) {
    const fila = normalizarFila(original);
    const id = idValido(campo(fila, ["proyecto id", "project id", "id"]));
    if (!id) {
      errores.push("Proyectos, fila " + (indice + 2) + ": falta el identificador.");
      return null;
    }
    return {
      id: id,
      nombre: String(campo(fila, ["nombre", "proyecto", "name"]) || id).trim(),
      etapa: String(campo(fila, ["etapa", "estado", "stage"]) || "").trim(),
      origenDato: String(campo(fila, ["origen dato", "origen", "source"]) || "").trim(),
      cantidadAgrupaciones: numero(campo(fila, ["agrupaciones", "cantidad agrupaciones"])),
      cantidadElementos: numero(campo(fila, ["elementos", "cantidad elementos"])),
      valorReferenciaCOP: numero(campo(fila, ["valor referencia cop", "valor referencia", "valor"]))
    };
  }).filter(Boolean);

  const agrupaciones = (hojaAgrupaciones ? hojaAgrupaciones.filas : []).map(function (original, indice) {
    const fila = normalizarFila(original);
    const id = idValido(campo(fila, ["agrupacion id", "agrupacion", "location id", "id"]));
    if (!id) {
      errores.push("Agrupaciones, fila " + (indice + 2) + ": falta el identificador.");
      return null;
    }
    return {
      id: id,
      proyectoId: idValido(campo(fila, ["proyecto id", "project id"])),
      tipo: String(campo(fila, ["tipo", "type"]) || "").trim(),
      tipologia: String(campo(fila, ["tipologia", "typology"]) || "").trim(),
      estado: String(campo(fila, ["estado", "status"]) || "").trim(),
      fechaApertura: fechaExcel(campo(fila, ["fecha apertura", "opening date"])),
      fechaCierrePrevista: fechaExcel(campo(fila, ["fecha cierre prevista", "fecha cierre", "closing date"])),
      responsableId: idValido(campo(fila, ["responsable id", "responsable", "manager id"])),
      cantidadElementos: numero(campo(fila, ["elementos", "cantidad elementos"])),
      valorReferenciaCOP: numero(campo(fila, ["valor referencia cop", "valor referencia", "valor"]))
    };
  }).filter(Boolean);

  const responsables = (hojaResponsables ? hojaResponsables.filas : []).map(function (original, indice) {
    const fila = normalizarFila(original);
    const id = idValido(campo(fila, ["responsable id", "id", "codigo"]));
    if (!id) {
      errores.push("Responsables, fila " + (indice + 2) + ": falta el identificador.");
      return null;
    }
    const asignaciones = String(campo(fila, ["agrupaciones a cargo", "agrupaciones", "locations"]) || "")
      .split(",").map(function (valor) { return valor.trim(); }).filter(Boolean);
    return {
      id: id,
      rol: String(campo(fila, ["rol", "role"]) || "").trim(),
      cargo: String(campo(fila, ["cargo de referencia", "cargo", "position"]) || "").trim(),
      agrupaciones: asignaciones,
      notificaciones: String(campo(fila, ["recibe notificaciones", "notificaciones", "notifications"]) || "").trim()
    };
  }).filter(Boolean);

  const movimientos = (hojaMovimientos ? hojaMovimientos.filas : []).map(function (original, indice) {
    const fila = normalizarFila(original);
    const id = idValido(campo(fila, ["mov id", "movimiento id", "id"]));
    if (!id) {
      errores.push("Movimientos, fila " + (indice + 2) + ": falta el identificador.");
      return null;
    }
    return {
      id: id,
      fecha: fechaExcel(campo(fila, ["fecha", "date"])),
      codigo: idValido(campo(fila, ["codigo", "codigo elemento", "item code"])),
      tipo: String(campo(fila, ["tipo", "type"]) || "").trim(),
      origen: String(campo(fila, ["origen", "from"]) || "").trim(),
      destino: String(campo(fila, ["destino", "to"]) || "").trim(),
      responsableId: idValido(campo(fila, ["registra responsable id", "responsable id", "registra", "responsible id"])),
      motivo: String(campo(fila, ["motivo", "reason"]) || "").trim(),
      notificadoA: String(campo(fila, ["notificado a", "notificado", "notified to"]) || "").trim()
    };
  }).filter(Boolean);

  const mapaProyectos = new Map(proyectos.map(function (dato) { return [dato.id, dato]; }));
  const mapaAgrupaciones = new Map(agrupaciones.map(function (dato) { return [dato.id, dato]; }));
  const mapaResponsables = new Map(responsables.map(function (dato) { return [dato.id, dato]; }));
  const hojaItems = hojaInventario(hojas);
  const codigos = new Set();
  const inventario = [];

  if (!hojaItems) errores.push("No se encontró una hoja de inventario con elementos.");
  for (const [indice, original] of (hojaItems ? hojaItems.filas : []).entries()) {
    const fila = normalizarFila(original);
    const codigoOriginal = idValido(campo(fila, ["codigo", "codigo elemento", "item code", "asset id", "asset tag", "code", "sku", "id"]));
    const nombre = String(campo(fila, ["elemento", "nombre", "articulo", "item", "producto", "descripcion", "description", "asset name", "item name"]) || "").trim();
    if (!codigoOriginal || !nombre) {
      errores.push("Inventario, fila " + (indice + 2) + ": " +
        (!codigoOriginal ? "falta el código." : "falta el nombre."));
      continue;
    }
    let codigo = codigoOriginal;
    let sufijo = 2;
    while (codigos.has(codigo)) {
      codigo = codigoOriginal + "-" + sufijo;
      sufijo++;
    }
    if (codigo !== codigoOriginal) {
      advertencias.push("Inventario, fila " + (indice + 2) + ": el código duplicado " +
        codigoOriginal + " se guardó como " + codigo + " para no perder el elemento.");
    }
    codigos.add(codigo);
    const agrupacionId = idValido(campo(fila, ["agrupacion id", "agrupacion"]));
    const proyectoId = idValido(campo(fila, ["proyecto id", "project id"])) ||
      (mapaAgrupaciones.get(agrupacionId) || {}).proyectoId || "";
    const agrupacion = mapaAgrupaciones.get(agrupacionId);
    const proyecto = mapaProyectos.get(proyectoId);
    const responsableId = idValido(campo(fila, ["responsable id"])) ||
      (agrupacion || {}).responsableId || "";
    const responsable = mapaResponsables.get(responsableId);
    const categoriaOriginal = String(campo(fila, ["categoria", "category", "familia", "family"]) || "").trim();
    const ubicacionOriginal = String(campo(fila, ["ubicacion", "agrupacion", "lugar"]) || agrupacionId).trim();
    const estadoOriginal = String(campo(fila, ["estado fisico", "estado", "condition"]) || "").trim();
    const precio = numero(campo(fila, ["valor unitario cop", "valor unitario", "precio unitario", "valor cop"]));
    const observaciones = String(campo(fila, ["observaciones", "observacion", "notas", "notes"]) || "").trim();

    const elemento = {
      codigo: codigo,
      codigoOriginal: codigoOriginal,
      nombre: nombre.slice(0, 100),
      categoria: categoriaNormalizada(categoriaOriginal),
      categoriaOriginal: categoriaOriginal,
      ubicacion: ubicacionNormalizada(ubicacionOriginal, agrupacion && agrupacion.tipo, proyectoId),
      ubicacionOriginal: ubicacionOriginal,
      proyectoId: proyectoId,
      proyectoNombre: proyecto ? proyecto.nombre : proyectoId,
      agrupacionId: agrupacionId,
      agrupacionNombre: agrupacion ? [agrupacion.tipo, agrupacion.tipologia].filter(Boolean).join(" · ") : agrupacionId,
      espacio: String(campo(fila, ["espacio", "room", "area"]) || "").trim(),
      cantidad: numero(campo(fila, ["cantidad", "quantity"])) || 1,
      estado: estadoNormalizado(estadoOriginal),
      estadoOriginal: estadoOriginal,
      estadoGestion: String(campo(fila, ["estado gestion", "estado administrativo", "management status"]) || "").trim(),
      responsable: responsableNormalizado((responsable && responsable.cargo) || campo(fila, ["responsable", "responsible"])),
      responsableId: responsableId,
      responsableNombre: responsable ? responsable.cargo : responsableId,
      valorCompra: precio,
      valorUnitarioCOP: precio,
      valorTotalCOP: numero(campo(fila, ["valor total cop", "valor total"])) || precio,
      fechaCompra: fechaExcel(campo(fila, ["fecha compra", "fecha de compra", "purchase date"])),
      proveedor: String(campo(fila, ["proveedor", "supplier"]) || "").trim(),
      reparaciones: numero(campo(fila, ["reparaciones", "repairs"])),
      fotoUrl: String(campo(fila, ["foto url", "foto", "imagen", "image"]) || "").trim(),
      observaciones: observaciones.slice(0, 300),
      ...datosDeAprobacion(rolActual)
    };
    inventario.push(elemento);
  }

  if (inventario.length === 0) {
    throw new Error(errores[0] || "La hoja de inventario no contiene filas válidas.");
  }
  if (advertencias.length) {
    advertencias.push("Los movimientos que mencionen un código duplicado quedan asociados a la primera fila que conserva ese código.");
  }
  return {
    proyectos: proyectos,
    agrupaciones: agrupaciones,
    responsables: responsables,
    movimientos: movimientos,
    inventario: inventario,
    errores: errores,
    advertencias: advertencias
  };
}

async function importarExcel(evento) {
  const archivo = evento.target.files[0];
  if (!archivo) return;
  const resultado = document.getElementById("resultadoImportacion");
  resultado.innerHTML = mostrarCargando("Leyendo el Excel y guardando en la base de datos...");

  try {
    const hojas = await leerArchivoExcel(archivo);
    if (esLibroRelacionado(hojas)) {
      if (usuario.rol !== "administrador") {
        throw new Error("La carga de Proyectos, Agrupaciones, Responsables y Movimientos está reservada al Administrador.");
      }
      const libro = parsearLibroRelacionado(hojas, usuario.rol);
      await guardarLibroProyecto(libro, usuario.rol);
      resultado.innerHTML = '<p class="exito">✔ Libro importado: ' + libro.inventario.length + " elementos · " +
        libro.proyectos.length + " proyectos · " + libro.agrupaciones.length + " agrupaciones · " +
        libro.responsables.length + " responsables · " + libro.movimientos.length + " movimientos.</p>" +
        '<p>Los IDs originales se conservan. Si un código de elemento está repetido, se asigna un sufijo para no sobrescribir filas.</p>' +
        (libro.advertencias.length ? listaAdvertencias(libro.advertencias) : "") +
        (libro.errores.length ? listaErrores(libro.errores) : "");
      evento.target.value = "";
      return;
    }

    const hoja = hojaInventario(hojas);
    if (!hoja) throw new Error("No se encontró una hoja con columnas de inventario (por ejemplo: Nombre, Categoría, Ubicación, Estado).");
    const filas = hoja.filas.map(normalizarFila);
    const inventario = await leerInventario();
    const permitidas = ubicacionesPermitidas();

    const paraGuardar = [];
    let agregados = 0;
    let actualizados = 0;
    const errores = [];
    const advertencias = [];

    filas.forEach(function (filaOriginal, i) {
      const numeroFila = i + 2; // +2 porque la fila 1 del Excel son los títulos

      const nombreOriginal = campo(filaOriginal, ["nombre", "elemento", "articulo", "item", "producto", "descripcion", "description", "asset name", "item name"]);
      const nombre = String(nombreOriginal || "").trim();
      const categoriaOriginal = String(campo(filaOriginal, ["categoria", "category", "familia", "family"]) || "").trim();
      const ubicacionOriginal = String(campo(filaOriginal, ["ubicacion", "lugar", "sede", "location"]) || "").trim();
      const estadoOriginal = String(campo(filaOriginal, ["estado", "estado fisico", "condition"]) || "").trim();
      const responsableOriginal = String(campo(filaOriginal, ["responsable", "encargado", "responsible"]) || "").trim();
      const categoria = categoriaNormalizada(categoriaOriginal);
      const ubicacion = ubicacionNormalizada(ubicacionOriginal, "", "");
      const estado = estadoNormalizado(estadoOriginal);
      const responsable = responsableNormalizado(responsableOriginal);

      // Si viene código, lo normalizamos: "sgimi-1" -> "SGIMI-1"
      let codigo = idValido(campo(filaOriginal, ["codigo", "id", "sku", "code", "asset id", "asset tag", "codigo elemento"]));
      const existente = codigo
        ? inventario.concat(paraGuardar).find(function (el) { return el.codigo === codigo; })
        : null;

      // Validaciones: si algo está mal, anotamos el error y saltamos la fila
      const problemas = [];
      if (!nombre) problemas.push("falta el nombre");
      if (ubicacionOriginal && ubicacion !== ubicacionOriginal && !buscarEnLista(UBICACIONES, ubicacionOriginal)) {
        advertencias.push('Fila ' + numeroFila + ': ubicación "' + ubicacionOriginal + '" se conserva como dato de empresa.');
      }
      if (categoriaOriginal && !buscarEnLista(CATEGORIAS, categoriaOriginal)) {
        advertencias.push('Fila ' + numeroFila + ': categoría "' + categoriaOriginal + '" se conserva como dato de empresa.');
      }
      if (!permitidas.includes(ubicacion)) {
        problemas.push('tu rol no puede registrar en "' + ubicacion + '"');
      }
      if (existente && !permitidas.includes(existente.ubicacion)) {
        problemas.push("el código " + codigo + ' ya está en "' + existente.ubicacion + '" y tu rol no puede modificarlo');
      }

      if (problemas.length > 0) {
        errores.push("Fila " + numeroFila + ": " + problemas.join(", "));
        return;
      }

      // Sin código: le asignamos el siguiente
      if (!codigo) codigo = nuevoCodigo(inventario.concat(paraGuardar));

      paraGuardar.push({
        codigo: codigo,
        nombre: nombre.slice(0, 100),
        categoria: categoria,
        categoriaOriginal: categoriaOriginal,
        ubicacion: ubicacion,
        ubicacionOriginal: ubicacionOriginal,
        estado: estado,
        estadoOriginal: estadoOriginal,
        responsable: responsable,
        responsableOriginal: responsableOriginal,
        responsableId: idValido(campo(filaOriginal, ["responsable id", "manager id"])),
        proyectoId: idValido(campo(filaOriginal, ["proyecto id", "project id"])),
        proyectoNombre: String(campo(filaOriginal, ["proyecto", "project"]) || "").trim(),
        agrupacionId: idValido(campo(filaOriginal, ["agrupacion id", "agrupacion"])),
        espacio: String(campo(filaOriginal, ["espacio", "area", "room"]) || "").trim(),
        estadoGestion: String(campo(filaOriginal, ["estado gestion", "management status"]) || "").trim(),
        cantidad: numero(campo(filaOriginal, ["cantidad", "quantity"])) || 1,
        valorUnitarioCOP: numero(campo(filaOriginal, ["valor unitario", "valor unitario cop", "precio", "valor"])),
        proveedor: String(campo(filaOriginal, ["proveedor", "supplier"]) || "").trim(),
        observaciones: String(campo(filaOriginal, ["observaciones", "notas", "comments"]) || "").slice(0, 300),
        ...datosDeAprobacion()
      });
      if (existente) actualizados++; else agregados++;
    });

    // Guardamos todo de una vez en Firebase
    if (paraGuardar.length > 0) {
      await guardarElementos(paraGuardar, usuario.rol);
    }

    let html = '<p class="exito">✔ ' + agregados + " agregados · " + actualizados + " actualizados · " +
      errores.length + " con errores.</p>";
    if (paraGuardar.length > 0 && usuario.rol !== "administrador") {
      html += "<p>⏳ Los elementos guardados quedan pendientes de aprobación del Coordinador.</p>";
    }
    if (advertencias.length > 0) html += listaAdvertencias(advertencias);
    if (errores.length > 0) {
      html += listaErrores(errores);
    }
    resultado.innerHTML = html;
  } catch (error) {
    resultado.innerHTML = '<p class="lista-errores">' + escapar(mensajeDeError(error)) + "</p>";
  }

  evento.target.value = ""; // permite volver a cargar el mismo archivo
}

function listaErrores(errores) {
  let html = '<ul class="lista-errores">';
  for (const error of errores) html += "<li>" + escapar(error) + "</li>";
  return html + "</ul>";
}

function listaAdvertencias(advertencias) {
  let html = '<ul class="aviso">';
  for (const advertencia of advertencias) html += "<li>" + escapar(advertencia) + "</li>";
  return html + "</ul>";
}

async function exportarExcel() {
  const inventario = inventarioCargado;
  if (inventario.length === 0) {
    alert("El inventario está vacío, no hay nada para descargar.");
    return;
  }

  // Armamos las filas con los mismos títulos de la plantilla (sin la foto)
  const filas = inventario.map(function (el) {
    return {
      "Código": el.codigo,
      "Código original": el.codigoOriginal || el.codigo,
      "Nombre": el.nombre,
      "Categoría": el.categoria,
      "Ubicación": el.ubicacion,
      "Estado": el.estado,
      "Responsable": el.responsable,
      "Responsable ID": el.responsableId || "",
      "Proyecto ID": el.proyectoId || "",
      "Proyecto": el.proyectoNombre || "",
      "Agrupación ID": el.agrupacionId || "",
      "Espacio": el.espacio || "",
      "Cantidad": cantidadDe(el),
      "Categoría original": el.categoriaOriginal || "",
      "Ubicación original": el.ubicacionOriginal || "",
      "Estado de gestión": el.estadoGestion || "",
      "Valor unitario COP": el.valorUnitarioCOP || el.valorCompra || "",
      "Valor total COP": el.valorTotalCOP || "",
      "Proveedor": el.proveedor || "",
      "Observaciones": el.observaciones || "",
      "Aprobación": aprobacionDe(el),
      "Motivo de rechazo": el.motivoRechazo || "",
      "¿Tiene foto?": el.foto ? "Sí" : "No"
    };
  });

  const hoja = XLSX.utils.json_to_sheet(filas);
  hoja["!cols"] = Object.keys(filas[0]).map(function () { return { wch: 20 }; });
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "Inventario");

  const hoy = new Date().toISOString().slice(0, 10); // ej: 2026-11-18
  XLSX.writeFile(libro, "inventario_SGIMI_" + hoy + ".xlsx");
}

function descargarPlantilla() {
  // Hoja 1: los títulos y una fila de ejemplo
  const hoja = XLSX.utils.aoa_to_sheet([
    COLUMNAS_EXCEL,
    ["", "Sofá 3 puestos gris", "Mobiliario", "Sala de ventas - Proyecto 1", "Bueno", "Coordinador de sala", "Fila de ejemplo: bórrala"]
  ]);
  hoja["!cols"] = [{ wch: 11 }, { wch: 30 }, { wch: 20 }, { wch: 32 }, { wch: 9 }, { wch: 20 }, { wch: 40 }];

  // Hoja 2: los valores permitidos, para que sepan qué escribir
  const maximo = Math.max(CATEGORIAS.length, UBICACIONES.length, ESTADOS.length, RESPONSABLES.length);
  const valores = [["Categoría", "Ubicación", "Estado", "Responsable"]];
  for (let i = 0; i < maximo; i++) {
    valores.push([CATEGORIAS[i] || "", UBICACIONES[i] || "", ESTADOS[i] || "", RESPONSABLES[i] || ""]);
  }
  const hojaValores = XLSX.utils.aoa_to_sheet(valores);
  hojaValores["!cols"] = [{ wch: 22 }, { wch: 32 }, { wch: 10 }, { wch: 22 }];

  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "Inventario");
  XLSX.utils.book_append_sheet(libro, hojaValores, "Valores permitidos");
  XLSX.writeFile(libro, "plantilla_inventario_SGIMI.xlsx");
}

function descargarPlantillaCompleta() {
  const libro = XLSX.utils.book_new();
  const hojas = [
    ["Inventario", [
      "Codigo", "Proyecto_ID", "Agrupacion_ID", "Espacio", "Elemento", "Categoria", "Cantidad",
      "Estado_fisico", "Estado_gestion", "Valor_unitario_COP", "Valor_total_COP", "Fecha_compra",
      "Proveedor", "Reparaciones", "Foto_URL", "Observaciones", "Responsable_ID"
    ]],
    ["Proyectos", ["Proyecto_ID", "Nombre", "Etapa", "Origen_dato", "Agrupaciones", "Elementos", "Valor_referencia_COP"]],
    ["Agrupaciones", [
      "Agrupacion_ID", "Proyecto_ID", "Tipo", "Tipologia", "Estado", "Fecha_apertura",
      "Fecha_cierre_prevista", "Responsable_ID", "Elementos", "Valor_referencia_COP"
    ]],
    ["Responsables", ["Responsable_ID", "Rol", "Cargo de referencia", "Agrupaciones a cargo", "Recibe notificaciones"]],
    ["Movimientos", ["Mov_ID", "Fecha", "Codigo", "Tipo", "Origen", "Destino", "Registra (Responsable_ID)", "Motivo", "Notificado_a"]]
  ];
  for (const definicion of hojas) {
    const hoja = XLSX.utils.aoa_to_sheet([definicion[1]]);
    hoja["!cols"] = definicion[1].map(function () { return { wch: 24 }; });
    XLSX.utils.book_append_sheet(libro, hoja, definicion[0]);
  }
  XLSX.writeFile(libro, "plantilla_libro_proyecto_SGIMI.xlsx");
}
