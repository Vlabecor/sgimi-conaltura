/*
  LÓGICA PRINCIPAL DEL SGIMI: ingreso, roles y menú
  Aquí decimos QUÉ HACE la página cuando alguien interactúa con ella.

  Orden de la cartelera:
    SGIMI -> Página web -> Roles -> (Vendedor, Bodeguista, Administrador,
    Compras, Coordinador, Consulta) -> Inventario

  Los usuarios y contraseñas ya NO están aquí: viven en Firebase
  Authentication. El rol sale del correo (vendedor@conaltura.com -> vendedor).
*/

import {
  iniciarSesion, cerrarSesion, escucharSesion, mensajeDeError, leerInventario, leerCompras
} from "./datos.js";
import {
  mostrarVerInventario, mostrarRegistrar, detenerEscuchasInventario
} from "./inventario.js";
import { mostrarAprobar } from "./aprobaciones.js";
import {
  mostrarSolicitar,
  mostrarAprobarSolicitudes,
  mostrarEnviarRecibir,
  mostrarInformeTraslados,
  mostrarTrasladosAdmin
} from "./traslados.js";
import { mostrarNovedad, mostrarRevisarCompras, mostrarRegistrarCompra, mostrarComprasAdmin } from "./compras.js";
import { mostrarReportes, mostrarUsuarios } from "./reportes.js";
import { mostrarDatosProyecto } from "./catalogos.js";
import {
  escapar, normalizar, cantidadDe, operativoParaAsignacion, aprobacionDe, mostrarCargando
} from "./utilidades.js";

// =====================================================================
// 1. LOS ROLES Y SUS FUNCIONES (tal como están en las notas adhesivas)
// =====================================================================
// Cada rol tiene un nombre, una descripción y una lista de opciones
// de menú. Cada opción es una cosa que ese rol puede hacer.
const ROLES = {
  vendedor: {
    nombre: "Vendedor",
    descripcion: "Usa la sala de ventas con los clientes y sube el inventario de su sala.",
    opciones: ["Ver inventario", "Registrar elementos", "Solicitar elementos", "Reportar novedad"]
  },
  bodeguista: {
    nombre: "Bodeguista",
    descripcion: "Gestiona la bodega, envía y recibe elementos.",
    opciones: ["Ver inventario", "Registrar elementos", "Enviar / Recibir traslados", "Informar traslados"]
  },
  administrador: {
    nombre: "Administrador",
    descripcion: "Acceso completo y control del sistema.",
    opciones: ["Ver inventario", "Registrar elementos", "Aprobar inventario", "Traslados", "Compras", "Datos del proyecto", "Reportes", "Usuarios"]
  },
  compras: {
    nombre: "Compras",
    descripcion: "Revisa si lo que piden ya existe para reutilizarlo; si no, compra y registra.",
    opciones: ["Ver inventario", "Revisar solicitudes de compra", "Registrar compra", "Reportes"]
  },
  coordinador: {
    nombre: "Coordinador",
    descripcion: "Está a cargo de la sala: aprueba el inventario y las solicitudes.",
    opciones: ["Ver inventario", "Aprobar inventario", "Aprobar solicitudes", "Reportes"]
  },
  consulta: {
    nombre: "Consulta",
    descripcion: "Consulta el inventario, los proyectos y los movimientos sin permisos de edición ni exportación.",
    opciones: ["Ver inventario", "Datos del proyecto"]
  }
};

// =====================================================================
// 2. TOMAMOS LOS ELEMENTOS DEL HTML QUE VAMOS A USAR
// =====================================================================
// document.getElementById busca en el HTML la etiqueta con ese id.
const formIngreso      = document.getElementById("formIngreso");
const campoUsuario     = document.getElementById("campoUsuario");
const campoContrasena  = document.getElementById("campoContrasena");
const mensajeError     = document.getElementById("mensajeError");
const botonIngresar    = document.getElementById("botonIngresar");
const pantallaCargando = document.getElementById("pantallaCargando");
const pantallaInicioPublico = document.getElementById("pantallaInicioPublico");
const pantallaIngreso  = document.getElementById("pantallaIngreso");
const pantallaPanel    = document.getElementById("pantallaPanel");
const menu             = document.getElementById("menu");
const contenido        = document.getElementById("contenido");
const cajaUsuario      = document.getElementById("usuarioActual");
const tituloIngreso    = document.getElementById("tituloIngreso");
const descripcionIngreso = document.getElementById("descripcionIngreso");

// Aquí guardamos quién está conectado: {correo, rol}
let usuarioConectado = null;
let accionDespuesDeIngreso = "";

// =====================================================================
// 3. INGRESAR Y SALIR
// =====================================================================
async function ingresar(evento) {
  // Evita que el formulario recargue la página (es lo que hace por defecto)
  evento.preventDefault();
  mensajeError.classList.add("oculto");
  botonIngresar.disabled = true;
  botonIngresar.textContent = "Ingresando...";

  try {
    // Firebase revisa el usuario y la contraseña.
    // Si están bien, "escucharSesion" (abajo) se entera y muestra el panel.
    await iniciarSesion(campoUsuario.value, campoContrasena.value);
    formIngreso.reset();
  } catch (error) {
    mensajeError.textContent = mensajeDeError(error);
    mensajeError.classList.remove("oculto");
    campoContrasena.value = "";
  }

  botonIngresar.disabled = false;
  botonIngresar.textContent = "Ingresar";
}

async function salir() {
  if (usuarioConectado && usuarioConectado.esDemo) {
    const url = new URL(window.location.href);
    url.searchParams.delete("modo");
    window.location.assign(url.toString());
    return;
  }
  await cerrarSesion(); // "escucharSesion" se entera y muestra el ingreso
}

// =====================================================================
// 4. MOSTRAR LA PANTALLA CORRECTA SEGÚN LA SESIÓN
// =====================================================================
function mostrarInicioPublico() {
  detenerEscuchasInventario();
  pantallaCargando.classList.add("oculto");
  pantallaInicioPublico.classList.remove("oculto");
  pantallaIngreso.classList.add("oculto");
  pantallaPanel.classList.add("oculto");
  cajaUsuario.classList.add("oculto");
}

function mostrarIngreso(rolPrefill, accion) {
  accionDespuesDeIngreso = accion || "";
  pantallaCargando.classList.add("oculto");
  pantallaInicioPublico.classList.add("oculto");
  pantallaPanel.classList.add("oculto");
  cajaUsuario.classList.add("oculto");
  pantallaIngreso.classList.remove("oculto");
  campoUsuario.value = rolPrefill || "";
  campoContrasena.value = "";
  tituloIngreso.textContent = accionDespuesDeIngreso
    ? "Inicia sesión para cargar inventario"
    : rolPrefill && ROLES[rolPrefill] ? "Ingresar como " + ROLES[rolPrefill].nombre : "Bienvenido";
  descripcionIngreso.textContent = accionDespuesDeIngreso
    ? "Escribe el usuario y la contraseña de un perfil autorizado para registrar inventario. La contraseña la valida Firebase."
    : "Accede con la cuenta del perfil seleccionado. La contraseña nunca se muestra ni se almacena en la página.";
  mensajeError.classList.add("oculto");
}

function mostrarPanel() {
  const rol = ROLES[usuarioConectado.rol];

  // Escondemos el ingreso y mostramos el panel
  pantallaCargando.classList.add("oculto");
  pantallaIngreso.classList.add("oculto");
  pantallaPanel.classList.remove("oculto");

  // Arriba a la derecha: rol conectado (con su color) y botón Salir
  cajaUsuario.classList.remove("oculto");
  cajaUsuario.innerHTML = usuarioConectado.esDemo
    ? '<span class="aviso-demo-cabecera">DEMO · datos ficticios</span>' +
      '<label class="selector-rol-demo" for="selectorRolDemo">Perfil ' +
      '<select id="selectorRolDemo" aria-label="Cambiar perfil de demostración"></select></label>' +
      '<button class="boton boton-claro" id="botonSalir">Salir de la demo</button>'
    : "<span>Conectado como</span>" +
      '<span class="etiqueta-rol rol-' + usuarioConectado.rol + '">' + rol.nombre + "</span>" +
      '<button class="boton boton-claro" id="botonSalir">Salir</button>';
  if (usuarioConectado.esDemo) {
    const selectorRol = document.getElementById("selectorRolDemo");
    for (const clave in ROLES) {
      const opcion = document.createElement("option");
      opcion.value = clave;
      opcion.textContent = ROLES[clave].nombre;
      opcion.selected = clave === usuarioConectado.rol;
      selectorRol.appendChild(opcion);
    }
    selectorRol.addEventListener("change", function () {
      usuarioConectado.rol = selectorRol.value;
      mostrarPanel();
    });
  }
  document.getElementById("botonSalir").addEventListener("click", salir);

  // Armamos el menú: un botón por cada opción del rol
  menu.innerHTML = "";
  const botonInicio = crearBotonMenu("Inicio");
  menu.appendChild(botonInicio);
  for (const opcion of rol.opciones) {
    menu.appendChild(crearBotonMenu(opcion));
  }

  // El acceso desde la página pública puede llevar directamente a una acción solicitada.
  const accion = accionDespuesDeIngreso;
  accionDespuesDeIngreso = "";
  if (accion && rol.opciones.includes(accion)) {
    const botonAccion = Array.from(menu.querySelectorAll("button")).find(function (boton) {
      return boton.textContent === accion;
    });
    if (botonAccion) {
      botonAccion.click();
      return;
    }
  }

  botonInicio.click();
  if (accion) {
    const aviso = document.createElement("p");
    aviso.className = "lista-errores";
    aviso.textContent = "Este perfil no tiene permiso para cargar inventario. Puedes consultar las opciones disponibles.";
    contenido.prepend(aviso);
  }
}

function crearBotonMenu(texto) {
  const boton = document.createElement("button");
  boton.textContent = texto;

  boton.addEventListener("click", function () {
    // Marcamos este botón como el activo y desmarcamos los demás
    for (const b of menu.querySelectorAll("button")) {
      b.classList.remove("activo");
    }
    boton.classList.add("activo");

    abrirOpcion(texto);
  });

  return boton;
}

// =====================================================================
// 5. QUÉ SE MUESTRA EN CADA OPCIÓN DEL MENÚ
// =====================================================================
function abrirOpcion(opcion) {
  if (opcion !== "Ver inventario") detenerEscuchasInventario();

  if (opcion === "Inicio") {
    mostrarInicio();
  } else if (opcion === "Ver inventario") {
    mostrarVerInventario(contenido, usuarioConectado);   // está en js/inventario.js
  } else if (opcion === "Registrar elementos") {
    mostrarRegistrar(contenido, usuarioConectado);       // está en js/inventario.js
  } else if (opcion === "Aprobar inventario") {
    mostrarAprobar(contenido, usuarioConectado);         // está en js/aprobaciones.js
  } else if (opcion === "Solicitar elementos") {
    mostrarSolicitar(contenido, usuarioConectado);           // los 5 están en js/traslados.js
  } else if (opcion === "Aprobar solicitudes") {
    mostrarAprobarSolicitudes(contenido, usuarioConectado);
  } else if (opcion === "Enviar / Recibir traslados") {
    mostrarEnviarRecibir(contenido, usuarioConectado);
  } else if (opcion === "Informar traslados") {
    mostrarInformeTraslados(contenido, usuarioConectado);
  } else if (opcion === "Traslados") {
    mostrarTrasladosAdmin(contenido, usuarioConectado);
  } else if (opcion === "Reportar novedad") {
    mostrarNovedad(contenido, usuarioConectado);             // los 4 están en js/compras.js
  } else if (opcion === "Revisar solicitudes de compra") {
    mostrarRevisarCompras(contenido, usuarioConectado);
  } else if (opcion === "Registrar compra") {
    mostrarRegistrarCompra(contenido, usuarioConectado);
  } else if (opcion === "Compras") {
    mostrarComprasAdmin(contenido, usuarioConectado);
  } else if (opcion === "Reportes") {
    mostrarReportes(contenido);                              // js/reportes.js
  } else if (opcion === "Usuarios") {
    mostrarUsuarios(contenido);                              // js/reportes.js
  } else if (opcion === "Datos del proyecto") {
    mostrarDatosProyecto(contenido);                          // js/catalogos.js
  } else {
    // Las demás opciones las construimos en los siguientes pasos
    contenido.innerHTML =
      "<h2>" + opcion + "</h2>" +
      "<p>Esta sección la construimos en el siguiente paso. 🚧</p>";
  }
}

function mostrarInicio() {
  const rol = ROLES[usuarioConectado.rol];

  let html = "<h2>Bienvenido(a), " + rol.nombre + "</h2>";
  html += "<p>" + rol.descripcion + "</p>";
  html += '<div id="resumenExistencias">' + mostrarCargando("Consultando existencias...") + "</div>";
  html += "<p>Esto es lo que puedes hacer en el SGIMI:</p>";
  html += '<ul class="funciones">';
  for (const opcion of rol.opciones) {
    html += '<li class="rol-' + usuarioConectado.rol + '">' + opcion + "</li>";
  }
  html += "</ul>";

  contenido.innerHTML = html;
  cargarResumenExistencias();
}

async function cargarResumenExistencias() {
  const zona = document.getElementById("resumenExistencias");
  try {
    const resultados = await Promise.all([leerInventario(), leerCompras()]);
    if (!document.getElementById("resumenExistencias")) return;
    dibujarResumenExistencias(zona, resultados[0], resultados[1]);
  } catch (error) {
    if (zona) zona.innerHTML = '<p class="lista-errores">' + escapar(mensajeDeError(error)) + "</p>";
  }
}

function claveProducto(nombre, categoria) {
  return normalizar(nombre).replace(/s$/, "") + "|" + normalizar(categoria);
}

function dibujarResumenExistencias(zona, inventario, compras) {
  const productos = new Map();
  let unidadesTotales = 0;

  for (const elemento of inventario) {
    const clave = claveProducto(elemento.nombre, elemento.categoria);
    if (!productos.has(clave)) {
      productos.set(clave, { nombre: elemento.nombre, categoria: elemento.categoria, unidades: 0, disponibles: 0 });
    }
    const producto = productos.get(clave);
    const unidades = cantidadDe(elemento);
    if (normalizar(elemento.estadoGestion) !== "de baja") {
      producto.unidades += unidades;
      unidadesTotales += unidades;
      if (elemento.estado !== "Malo" && aprobacionDe(elemento) === "Aprobado" &&
          operativoParaAsignacion(elemento)) {
        producto.disponibles += unidades;
      }
    }
  }

  for (const compra of compras) {
    if (compra.estado === "Rechazada") continue;
    const clave = claveProducto(compra.nombre, compra.categoria);
    if (!productos.has(clave)) {
      productos.set(clave, { nombre: compra.nombre, categoria: compra.categoria, unidades: 0, disponibles: 0 });
    }
  }

  const sinExistencias = Array.from(productos.values())
    .filter(function (producto) { return producto.disponibles === 0; })
    .sort(function (a, b) { return a.nombre.localeCompare(b.nombre); });
  let html = '<div class="resumen">' +
    '<div class="cuadro">Unidades registradas<br><b>' + unidadesTotales + "</b></div>" +
    '<div class="cuadro">Productos identificados<br><b>' + productos.size + "</b></div>" +
    '<div class="cuadro ' + (sinExistencias.length ? "existencias-cero" : "") + '">Sin disponibilidad<br><b>' +
    sinExistencias.length + "</b></div></div>";

  if (sinExistencias.length) {
    html += '<div class="bloque existencias-aviso"><h3>⚠️ Productos sin unidades disponibles</h3>' +
      "<p>Se muestran productos con compras registradas que hoy tienen cero unidades disponibles para reutilización.</p><ul>";
    for (const producto of sinExistencias.slice(0, 8)) {
      html += "<li><b>" + escapar(producto.nombre) + "</b> · " + escapar(producto.categoria || "Sin categoría") + "</li>";
    }
    if (sinExistencias.length > 8) html += "<li>Y " + (sinExistencias.length - 8) + " productos más.</li>";
    html += "</ul></div>";
  } else {
    html += '<p class="exito">No hay productos con existencia cero entre los artículos registrados.</p>';
  }
  html += '<p class="subtitulo">Las cantidades aumentan cuando Compras registra el ingreso de una compra recibida.</p>';
  zona.innerHTML = html;
}

function dibujarPerfilesPublicos() {
  const zona = document.getElementById("perfilesPublicos");
  zona.innerHTML = "";
  for (const clave in ROLES) {
    const rol = ROLES[clave];
    const tarjeta = document.createElement("article");
    tarjeta.className = "tarjeta-perfil";

    const titulo = document.createElement("h3");
    titulo.textContent = rol.nombre;
    const descripcion = document.createElement("p");
    descripcion.textContent = rol.descripcion;
    const funciones = document.createElement("ul");
    for (const opcion of rol.opciones) {
      const elemento = document.createElement("li");
      elemento.textContent = opcion;
      funciones.appendChild(elemento);
    }
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "boton boton-secundario";
    boton.textContent = "Ingresar como " + rol.nombre;
    boton.addEventListener("click", function () { mostrarIngreso(clave); });

    tarjeta.append(titulo, descripcion, funciones, boton);
    zona.appendChild(tarjeta);
  }

}

function abrirDemoPublica() {
  const url = new URL(window.location.href);
  url.searchParams.set("modo", "demo");
  window.location.assign(url.toString());
}

function mostrarErrorSesion(error) {
  usuarioConectado = null;
  pantallaCargando.classList.add("oculto");
  pantallaInicioPublico.classList.add("oculto");
  pantallaIngreso.classList.add("oculto");
  pantallaPanel.classList.remove("oculto");
  cajaUsuario.classList.add("oculto");
  menu.innerHTML = "";
  contenido.innerHTML =
    "<h2>No se pudo iniciar la sesión</h2>" +
    '<p class="lista-errores">' + escapar(mensajeDeError(error)) + "</p>" +
    '<p>Si estás abriendo la demo, verifica que la autenticación anónima esté habilitada y que las reglas demo estén publicadas en el proyecto sgimidemo.</p>';
}

// =====================================================================
// 6. ARRANQUE: esto se ejecuta apenas se abre la página
// =====================================================================
// "submit" pasa al dar clic en Ingresar o al presionar Enter
formIngreso.addEventListener("submit", ingresar);
document.getElementById("botonVolverInicio").addEventListener("click", mostrarInicioPublico);
document.getElementById("botonCargarInicio").addEventListener("click", function () {
  mostrarIngreso("", "Registrar elementos");
});
document.getElementById("botonAbrirDemo").addEventListener("click", abrirDemoPublica);
dibujarPerfilesPublicos();

// Firebase nos avisa si hay alguien conectado (también al recargar la página)
escucharSesion(function (usuario) {
  if (usuario && usuario.esDemo) {
    usuarioConectado = Object.assign({}, usuario, { rol: "administrador" });
    mostrarPanel();
  } else if (usuario && ROLES[usuario.rol]) {
    usuarioConectado = usuario;
    mostrarPanel();
  } else if (usuario) {
    // Entró alguien con un correo que no es de ningún rol: lo sacamos
    usuarioConectado = null;
    cerrarSesion();
    mostrarIngreso();
    mensajeError.textContent = "Este usuario no tiene un rol asignado en el SGIMI.";
    mensajeError.classList.remove("oculto");
  } else {
    usuarioConectado = null;
    accionDespuesDeIngreso = "";
    mostrarInicioPublico();
  }
}, mostrarErrorSesion);
