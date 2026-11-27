# SGIMI · Sistema de Gestión Integral de Mobiliario e Inventario

Solución al **Reto 19 de EstudIA**: Conaltura necesita controlar el inventario de sus salas de ventas, apartamentos modelo y bodegas (mobiliario, decoración, electrodomésticos, tecnología y material publicitario).

## Ver la página publicada
👉 **https://vlabecor.github.io/sgimi-conaltura/** (GitHub Pages)

## ¿Cómo se abre en el computador?
La página usa **Firebase** (base de datos en la nube de Google), así que **no abre con doble clic**. Hay dos formas:
- **En VS Code:** instala la extensión **Live Server**, clic derecho sobre `index.html` → *Open with Live Server*.
- **En internet:** desde GitHub Pages (cuando lo publiquemos).

Se necesita internet, porque los datos viven en Firebase y no en el computador. Así todos los roles ven la misma información desde cualquier equipo.

## Demo rápida del inventario
1. Entra como `bodeguista` (o `vendedor`) → **Registrar elementos** → **Cargar Excel** → elige `ejemplos/inventario_inicial_ejemplo.xlsx`.
2. Mira el resultado: 18 agregados y 2 filas rechazadas (tienen errores a propósito).
3. Ve a **Ver inventario**: filtra por ubicación o estado; los cambios guardados por otros usuarios aparecen automáticamente mientras la vista esté abierta. Si tu perfil tiene permiso, también puedes descargar el Excel.

## Demostración pública sin contraseña
- En la página principal, el botón **Abrir demostración** inicia una sesión anónima en el proyecto Firebase separado `sgimidemo`; no usa cuentas ni datos de producción.
- Los datos de muestra son ficticios y se guardan bajo el UID anónimo de cada visitante. El selector **Perfil** permite recorrer los seis roles; sus permisos de interfaz cambian, pero la sesión solo puede leer y escribir sus propios datos de demo.
- En Firebase Authentication del proyecto `sgimidemo`, habilita el proveedor **Anónimo** y crea/activa Cloud Firestore.
- Publica el contenido de `firestore.demo.rules` **solo** en `sgimidemo`. No publiques esas reglas en producción ni reemplaces `firestore.rules`.
- La primera visita de cada sesión crea sus datos de ejemplo. Para comenzar con otro conjunto limpio, borra los datos del sitio en el navegador para generar un nuevo UID anónimo.

## Página principal y perfil de consulta
- La página inicial presenta el propósito de SGIMI y tarjetas con las funciones de cada perfil; no expone datos operativos ni ofrece descargas.
- **Cargar inventario** solicita iniciar sesión y lleva a **Registrar elementos** solo si el perfil tiene permiso.
- El perfil **Consulta** puede ver inventario, proyectos, agrupaciones, responsables y movimientos, pero no tiene permisos de escritura ni controles de exportación. Su lectura también queda limitada por `firestore.rules`.
- Como los datos se muestran en el navegador, no es posible impedir por completo que una persona autorizada copie o capture lo que ve; el perfil Consulta sí bloquea las escrituras y las descargas desde la interfaz.
- Las contraseñas las escribe el usuario en el formulario de Firebase Authentication. La página solo preselecciona el nombre del perfil.
- Para habilitar Consulta, crea `consulta@conaltura.com` en Firebase Authentication y publica las reglas actualizadas de `firestore.rules`. La cuenta no se crea automáticamente desde la página.

## Importar inventarios de otras empresas
- En **Registrar elementos**, la aplicación busca la hoja de inventario por su nombre o por sus encabezados; no tiene que ser la primera hoja del archivo.
- Para un Excel sencillo, acepta equivalencias comunes como `Elemento`/`Artículo` para nombre, `SKU` para código y `Condition` para estado. Las categorías o ubicaciones ajenas al catálogo SGIMI se conservan como datos originales y se muestran junto con su clasificación interna.
- El kit `Kit_datos_Reto_Inventario_Vivo.xlsx` se carga completo con el rol **Administrador**. Se importan y relacionan las hojas **Proyectos**, **Agrupaciones**, **Responsables**, **Inventario** y **Movimientos** mediante sus IDs. El inventario muestra el proyecto, la agrupación, el espacio y el responsable asociados.
- El menú **Datos del proyecto** permite consultar esos catálogos y combina los movimientos importados con los traslados registrados en SGIMI.
- Hay dos descargas de plantilla: una sencilla y otra con las cinco hojas relacionadas. La importación actualiza los registros por ID/código y no borra documentos que ya existan.
- Después de actualizar el proyecto, publica también las reglas nuevas de `firestore.rules` en Firebase. Solo el Administrador puede importar y modificar los cuatro catálogos; los roles autorizados pueden consultarlos.

## Usuarios
Hay una cuenta por rol. En la página se escribe solo el rol (`vendedor`); el sistema completa el correo (`vendedor@conaltura.com`).

| Usuario | Correo en Firebase |
|---|---|
| vendedor | vendedor@conaltura.com |
| bodeguista | bodeguista@conaltura.com |
| administrador | administrador@conaltura.com |
| compras | compras@conaltura.com |
| coordinador | coordinador@conaltura.com |
| consulta | consulta@conaltura.com |

Las cuentas de la tabla deben existir en Firebase Authentication; en particular, crea la de Consulta desde la consola si aún no está creada.
🔒 **Las contraseñas no se publican aquí**: este repositorio es público. Pídeselas al equipo.

Las contraseñas tampoco están en el código: las revisa Firebase Authentication. El rol sale del correo (lo que va antes de la @).

## Seguridad
- **Firebase Authentication** valida usuario y contraseña en los servidores de Google.
- **Reglas de seguridad** (`firestore.rules`): aunque alguien modifique el JavaScript, el servidor no lo deja hacer lo que su rol no permite. Por ejemplo, el Vendedor no puede registrar en la Bodega central y solo el Administrador puede borrar.
- Todo lo que se escribe (o viene en un Excel) se muestra como texto, así que no se puede inyectar código en la página.

## ¿De qué está hecho?
| Archivo | ¿Para qué sirve? | Comparación |
|---|---|---|
| `index.html` | La página pública, el ingreso y el panel | El esqueleto de la casa |
| `css/estilos.css` | Cómo se ve: colores, tamaños | La pintura y la decoración |
| `js/app.js` | Ingreso, roles y menú | La electricidad |
| `js/inventario.js` | Pantallas del inventario, importación de Excel y asociaciones | El cuarto útil de la casa |
| `js/datos.js` | Lecturas en tiempo real y escrituras en Firebase | El mensajero |
| `js/catalogos.js` | Consulta proyectos, agrupaciones, responsables y movimientos | |
| `js/aprobaciones.js` | Pantalla para aprobar o rechazar el inventario | La oficina del coordinador |
| `js/traslados.js` | Solicitudes, envíos, recibos e historial | El camión de mudanzas |
| `js/compras.js` | Novedades, solicitudes de compra y reutilización | La oficina de compras |
| `js/reportes.js` | Reportes, gráficas y tabla de permisos | El tablero de control |
| `js/utilidades.js` | Funciones pequeñas que usan varios archivos | La caja de herramientas |
| `js/firebase-config.js` | Los datos para conectarse a nuestro proyecto de Firebase | La dirección de la bodega |
| `js/firebase-config.demo.js` | Configuración del proyecto Firebase aislado para demostraciones | La dirección del espacio de pruebas |
| `firestore.rules` | Reglas de seguridad (se pegan en la consola de Firebase) | El celador |
| `firestore.demo.rules` | Reglas exclusivas del proyecto `sgimidemo`; no publicar en producción | El celador del espacio de pruebas |
| `js/lib/xlsx.full.min.js` | Librería SheetJS para leer y crear Excel (no se toca) | Una herramienta prestada |
| `ejemplos/inventario_inicial_ejemplo.xlsx` | Excel de prueba con 20 elementos | |

Los datos se guardan en **Cloud Firestore** (Firebase), en `inventario`, `proyectos`, `agrupaciones`, `responsables` y `movimientos`. Cada elemento conserva su código como ID y mantiene las referencias a sus catálogos; los códigos duplicados reciben un sufijo para no sobrescribirse. No hay que programar un servidor (backend).

## Solicitudes y traslados
Resuelve otra parte del reto: *"los traslados entre salas o hacia la bodega no siempre se documentan"*.

| Paso | Quién | Dónde en el menú | Estado |
|---|---|---|---|
| 1. Pide un elemento (de otra sala o de la bodega) | Vendedor | Solicitar elementos | 📝 Solicitado |
| 2. Aprueba o rechaza (con motivo) | Coordinador | Aprobar solicitudes | ✅ Aprobado / ❌ Rechazado |
| 3. Lo despacha | Bodeguista | Enviar / Recibir traslados | 🚚 En tránsito |
| 4. Confirma que llegó → **el elemento cambia de ubicación solo** | Bodeguista | Enviar / Recibir traslados | 📦 Recibido |

- Solo se pueden pedir elementos **aprobados** y que no estén ya en otro traslado.
- En **Ver inventario**, el botón **🕓 Ver** muestra el **historial** del elemento: por dónde ha pasado, quién lo pidió, quién aprobó, quién lo envió y quién lo recibió, con fechas.
- **Informar traslados** (Bodeguista) y **Traslados** (Administrador) muestran todos los traslados con filtro y se pueden descargar a Excel.
- **Solo el Coordinador** aprueba o rechaza traslados (ni siquiera el Administrador). El Administrador puede solicitar, enviar y recibir.

## Novedades, compras y reportes
Resuelve las partes del reto *"se pierden o se deterioran elementos sin que nadie lo note"* y *"se compran artículos que ya existen en otra sala"*.

- **Reportar novedad (Vendedor):** si algo se daña, se reporta su nuevo estado y vuelve a quedar pendiente para que el Coordinador lo confirme. Con un clic se puede pedir la reposición (solicitud de compra).
- **Revisar solicitudes de compra (Compras):** antes de comprar, el SGIMI **busca en el inventario elementos parecidos disponibles** (misma categoría y nombre parecido, primero los de la bodega). Compras decide:
  - **♻️ Reutilizar** → no se compra (compra evitada); quien la pidió solicita el traslado.
  - **✅ Aprobar compra** o **❌ Rechazar** (con motivo).
- **Registrar compra (Compras):** se anota el valor y los elementos nuevos entran solos al inventario (pendientes de aprobación del Coordinador).
- **Reportes (Compras, Coordinador y Administrador):** indicadores (total, disponibles para reutilizar, en mal estado, traslados, **compras evitadas**, **total gastado**), gráficas por ubicación y categoría, tabla de estado por ubicación y listas de lo que está en mal estado y lo que se puede reutilizar. Se descarga en Excel con 6 hojas.
- **Usuarios (Administrador):** tabla de qué puede hacer cada rol y cómo crear usuarios en la consola de Firebase.

## Diseño
Usa los colores del logo de Conaltura: **azul petróleo `#124E60`** y **verde lima `#9CD818`**, con letras redondeadas parecidas a las de la marca (**Comfortaa** para títulos y **Nunito** para el texto, de Google Fonts). Los colores de cada rol son los de las notas adhesivas de la cartelera.

## Roles (según la cartelera)
- **Vendedor:** sube el inventario de su sala o apartamento modelo, solicita elementos y reporta novedades.
- **Bodeguista:** gestiona la bodega, envía, recibe e informa traslados.
- **Administrador:** acceso completo y control, reportes y usuarios.
- **Compras:** compra, revisa, solicita y hace reportes.
- **Coordinador:** está a cargo de la sala, aprueba el inventario y las solicitudes, y hace reportes.
- **Consulta:** puede revisar el inventario y los datos del proyecto, sin permisos de escritura ni controles de exportación.

## Aprobación del inventario
Resuelve una parte del reto: *"no hay un proceso formal para aprobar el inventario"*.

1. El **Vendedor** o el **Bodeguista** registran (a mano o con Excel) → queda **⏳ Pendiente**.
2. El **Coordinador** (o el Administrador) entra a **Aprobar inventario** → **✅ Aprueba** o **❌ Rechaza** con un motivo.
3. Si se rechaza, quien lo registró ve el motivo, lo corrige y lo vuelve a subir → queda Pendiente otra vez.

Lo que registra el **Administrador** queda aprobado de una. La idea es que **quien registra no se aprueba a sí mismo** (separación de funciones), y las reglas de Firebase lo hacen cumplir.

## Avance
- [x] Paso 1: estructura e ingreso por rol
- [x] Paso 2: inventario inicial (a mano con foto, o importando Excel) y descarga a Excel
- [x] Base de datos en Firebase (Authentication + Firestore + reglas de seguridad)
- [x] Aprobación del inventario por el Coordinador
- [x] Colores y letra de la marca Conaltura
- [x] Paso 3: solicitudes, aprobaciones, traslados e historial
- [x] Paso 4: novedades, compras con reutilización, reportes y usuarios
- [x] Paso 5: publicar en GitHub Pages
- [x] Importación de libros relacionados de inventario, proyectos, responsables y movimientos
