import {
  leerProyectos, leerAgrupaciones, leerResponsables, leerMovimientos,
  leerInventario, leerTraslados, mensajeDeError
} from "./datos.js";
import { escapar, mostrarCargando, fecha } from "./utilidades.js";

export async function mostrarDatosProyecto(contenido) {
  contenido.innerHTML = "<h2>Datos del proyecto</h2>" + mostrarCargando("Cargando libros relacionados...");

  try {
    const resultados = await Promise.all([
      leerProyectos(), leerAgrupaciones(), leerResponsables(), leerMovimientos(),
      leerInventario(), leerTraslados()
    ]);
    dibujarDatos(contenido, resultados);
  } catch (error) {
    contenido.innerHTML = '<p class="lista-errores">' + escapar(mensajeDeError(error)) + "</p>";
  }
}

function dibujarDatos(contenido, resultados) {
  const proyectos = resultados[0];
  const agrupaciones = resultados[1];
  const responsables = resultados[2];
  const movimientos = resultados[3];
  const inventario = resultados[4];
  const traslados = resultados[5];
  const porProyecto = new Map(proyectos.map(function (p) { return [p.id, p]; }));
  const porAgrupacion = new Map(agrupaciones.map(function (a) { return [a.id, a]; }));
  const porResponsable = new Map(responsables.map(function (r) { return [r.id, r]; }));
  const porCodigo = new Map(inventario.map(function (el) { return [el.codigo, el]; }));

  let html = "<h2>Datos del proyecto</h2>" +
    '<p class="subtitulo">Proyectos, agrupaciones, responsables e historial cargados desde los libros de Excel. ' +
    "Los movimientos actuales del SGIMI también aparecen junto al historial importado.</p>" +
    '<div class="resumen">' +
    '<div class="cuadro">Proyectos<br><b>' + proyectos.length + "</b></div>" +
    '<div class="cuadro">Agrupaciones<br><b>' + agrupaciones.length + "</b></div>" +
    '<div class="cuadro">Responsables<br><b>' + responsables.length + "</b></div>" +
    '<div class="cuadro">Movimientos importados<br><b>' + movimientos.length + "</b></div>" +
    "</div>";

  html += "<h3>Proyectos</h3>" + tabla(
    ["ID", "Proyecto", "Etapa", "Agrupaciones", "Elementos", "Valor de referencia"],
    proyectos.map(function (p) {
      return [p.id, p.nombre, p.etapa, p.cantidadAgrupaciones, p.cantidadElementos, moneda(p.valorReferenciaCOP)];
    }),
    "No hay proyectos importados."
  );

  html += "<h3>Agrupaciones y responsables asignados</h3>" + tabla(
    ["ID", "Proyecto", "Tipo / tipología", "Estado", "Responsable", "Elementos"],
    agrupaciones.map(function (a) {
      const proyecto = porProyecto.get(a.proyectoId);
      const responsable = porResponsable.get(a.responsableId);
      return [
        a.id,
        proyecto ? proyecto.nombre + " (" + proyecto.id + ")" : a.proyectoId,
        [a.tipo, a.tipologia].filter(Boolean).join(" · "),
        a.estado,
        responsable ? responsable.cargo + " (" + responsable.id + ")" : a.responsableId,
        a.cantidadElementos
      ];
    }),
    "No hay agrupaciones importadas."
  );

  html += "<h3>Responsables</h3>" + tabla(
    ["ID", "Rol", "Cargo", "Agrupaciones a cargo", "Notificaciones"],
    responsables.map(function (r) {
      const nombres = (r.agrupaciones || []).map(function (id) {
        const agrupacion = porAgrupacion.get(id);
        return agrupacion ? agrupacion.id + " · " + agrupacion.tipo : id;
      });
      return [r.id, r.rol, r.cargo, nombres.join(", "), r.notificaciones];
    }),
    "No hay responsables importados."
  );

  const movimientosVista = movimientos.map(function (m) {
    const elemento = porCodigo.get(m.codigo);
    const responsable = porResponsable.get(m.responsableId);
    return {
      fecha: m.fecha,
      codigo: m.codigo,
      elemento: elemento ? elemento.nombre : "",
      tipo: m.tipo,
      origen: nombreUbicacion(m.origen, porAgrupacion),
      destino: nombreUbicacion(m.destino, porAgrupacion),
      responsable: responsable ? responsable.cargo : m.responsableId,
      motivo: m.motivo,
      notificadoA: m.notificadoA
    };
  });
  for (const traslado of traslados) {
    movimientosVista.push({
      fecha: traslado.solicitadoEn,
      codigo: traslado.codigoElemento,
      elemento: traslado.nombreElemento,
      tipo: "Traslado SGIMI · " + traslado.estado,
      origen: nombreUbicacion(traslado.origen, porAgrupacion),
      destino: nombreUbicacion(traslado.destino, porAgrupacion),
      responsable: traslado.solicitadoPor,
      motivo: traslado.motivo,
      notificadoA: ""
    });
  }
  movimientosVista.sort(function (a, b) { return fechaNumero(b.fecha) - fechaNumero(a.fecha); });
  html += "<h3>Movimientos e historial SGIMI</h3>" + tabla(
    ["Fecha", "Código / elemento", "Tipo", "Origen", "Destino", "Responsable", "Motivo", "Notificado a"],
    movimientosVista.map(function (m) {
      return [
        fecha(m.fecha),
        [m.codigo, m.elemento].filter(Boolean).join(" · "),
        m.tipo,
        m.origen,
        m.destino,
        m.responsable,
        m.motivo,
        m.notificadoA
      ];
    }),
    "No hay movimientos registrados."
  );

  contenido.innerHTML = html;
}

function tabla(encabezados, filas, vacio) {
  if (filas.length === 0) return '<p class="vacio">' + vacio + "</p>";
  let html = '<div class="tabla-scroll"><table><thead><tr>';
  for (const encabezado of encabezados) html += "<th>" + escapar(encabezado) + "</th>";
  html += "</tr></thead><tbody>";
  for (const fila of filas) {
    html += "<tr>";
    for (const valor of fila) html += "<td>" + escapar(valor === undefined || valor === null ? "" : valor) + "</td>";
    html += "</tr>";
  }
  return html + "</tbody></table></div>";
}

function nombreUbicacion(id, agrupaciones) {
  const agrupacion = agrupaciones.get(id);
  return agrupacion ? agrupacion.id + " · " + agrupacion.tipo : id;
}

function moneda(valor) {
  const numero = Number(valor);
  return Number.isFinite(numero)
    ? new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(numero)
    : "";
}

function fechaNumero(valor) {
  return valor instanceof Date ? valor.getTime() : 0;
}
