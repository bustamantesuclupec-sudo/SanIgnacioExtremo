# SIEX-Inventario — Prototipo funcional

**Control y gestión de inventario de equipos de seguridad para el Parque de Aventuras San Ignacio Extremo** (San Ignacio, Cajamarca).
Prototipo elaborado a partir del informe *«Diseño e Implementación de Arquitectura Empresarial»* (TOGAF ADM, Fases Preliminar–H, Arquitectura RESTful).

> El informe indicaba que el prototipo era opcional (Unidad 3) y recomendaba implementar primero el flujo
> **login → escaneo → asignación → consulta de inventario** (transición T2 / WP3). Este prototipo implementa ese flujo
> y, además, el resto de requerimientos funcionales RF01–RF14.

## Cómo ejecutar

No requiere instalación ni servidor de desarrollo:

```powershell
# Opción 1: abrir directamente el archivo
start index.html
```

```powershell
# Opción 2 (recomendada: habilita cámara QR y PWA sin conexión): servidor estático local
python -m http.server 5173
# luego abrir http://localhost:5173
```

El escaneo con cámara (`BarcodeDetector`) requiere contexto seguro: `http://localhost` o HTTPS.
Sin cámara disponible, el escáner acepta el ingreso manual del código (`EQ-001`) y botones de demostración.

## Cuentas de demostración

| Rol | Correo | Contraseña | Permisos |
|---|---|---|---|
| Administrador | `admin@siex.pe` | `admin123` | Todo; aprueba ajustes y bajas (RF07/RF11), gestiona usuarios (RF01) |
| Responsable | `responsable@siex.pe` | `resp123` | Catálogo, asignaciones, devoluciones, daños, auditoría |
| Instructor | `instructor@siex.pe` | `inst123` | Solicita equipos (RF04), ve sus asignaciones |

En la pantalla de acceso puede ingresar con un clic en cada cuenta demo.

## Datos semilla (Tabla 2 del informe)

- **420 equipos** con QR único `EQ-001 … EQ-420`: 60 arneses, 60 cascos, 200 mosquetones, 30 poleas, 50 eslingas y 20 cuerdas.
- 3 equipos en mantenimiento por daño (p. ej. `EQ-015`), 2 dados de baja, 13 asignados, 3 solicitudes y asignaciones activas (una vencida, para mostrar alertas RF12).
- Los datos se persisten en `localStorage`. En el menú lateral, **«Restablecer datos demo (420 equipos)»** regenera la semilla.

## Cobertura de requerimientos

| RF | Requerimiento | Vista del prototipo | Endpoint `/api/v1` (ver `openapi.yaml`) |
|---|---|---|---|
| RF01 | Usuarios y roles | Login · Usuarios | `POST /auth/login`, `POST /usuarios` |
| RF02 | Catálogo y QR único | Equipos y QR (etiqueta imprimible) | `GET/POST /equipos` |
| RF03 | Tipos y stock mínimo | Inventario (tarjetas por tipo) | `PATCH /tipos-equipo/{id}` |
| RF04 | Solicitud de equipos | Solicitudes | `POST /solicitudes` |
| RF05 | Asignación por escaneo QR | Asignaciones | `POST /asignaciones` (409 si no está disponible) |
| RF06 | Devolución | Devoluciones | `POST /asignaciones/{id}/devolucion` |
| RF07 | Daños y bajas | Daños y bajas (foto + bloqueo PA1) | `POST /equipos/{codigoQR}/danos` |
| RF08 | Historial inmutable | Historial | `GET /movimientos` |
| RF09 | Inventario en tiempo real | Inventario | `GET /inventario` |
| RF10 | Auditoría por escaneo | Auditoría | `POST /auditorias`, `/conteos`, `/cierre` |
| RF11 | Ajustes aprobados | Auditoría (solo Admin aprueba) | `PATCH /auditorias/{id}/ajustes/{ajusteId}` |
| RF12 | Alertas | Alertas | `GET /alertas` |
| RF13 | Reportes y KPI | Reportes y KPI (CSV/JSON/PDF) | `GET /reportes/perdidas` |
| RF14 | Operación sin conexión | Toggle «Modo sin conexión» + cola | `Idempotency-Key` (sin duplicados al sincronizar) |

Reglas clave de la arquitectura (principios del informe):

- **PA1 / OE4:** un equipo con daño abierto queda `EN_MANTENIMIENTO` y la asignación responde **HTTP 409** — nunca se reasigna.
- **PA2 / OE3:** cada movimiento registra equipo, usuario, fecha y hora; la bitácora no se edita ni se borra.
- **PA3:** el stock se calcula desde el catálogo de equipos (fuente única de verdad).
- **Separación de funciones:** quien cuenta (Responsable) propone el ajuste; solo el Administrador lo aprueba.

## Guion de demostración sugerido (5 minutos)

1. Ingrese como **Responsable** y observe el tablero OE1–OE4 y las alertas (stock, daño, devolución vencida).
2. En **Asignaciones**, pulse el chip demo `EQ-015` (dañado) e intente asignar → vera el bloqueo 409 (PA1).
3. Escanee/agregue 2–3 equipos disponibles, elija instructor y confirme → en **Inventario** el stock baja al instante.
4. En **Devoluciones**, devuelva uno marcándolo «Con daño» → pasa a mantenimiento y se crea el reporte RF07.
5. Active **Modo sin conexión** (menú lateral), registre una operación → queda en cola; desactive el modo y pulse **Sincronizar cola**.
6. En **Auditoría**, inicie un conteo, escanee algunos QR demo y cierre → revise faltantes, último responsable y ajuste (inicie sesión como Administrador para aprobarlo).
7. En **Reportes y KPI** exporte movimientos CSV / pérdidas JSON y revise la matriz de trazabilidad.

## Estructura del proyecto

```
SanIgnacioExtremo/
├── index.html            # Shell de la PWA (login + app de una sola página)
├── css/styles.css        # Tema visual (verde bosque / ámbar, mobile-first, RNF05)
├── js/app.js             # Datos semilla, capa API simulada /api/v1, vistas, escáner QR, cola offline, iconos SVG profesionales
├── sw.js                 # Service Worker (caché del shell para operar sin conexión, RNF06)
├── manifest.webmanifest  # Manifiesto PWA
├── openapi.yaml          # Contrato OpenAPI 3.0.3 completo — abrir en Swagger Editor
└── README.md
```

## Notas técnicas (alcance del prototipo)

- Es un **prototipo front-end autocontenido**: la «API» se simula en el navegador (`dispatch/runAction` en `js/app.js`)
  replicando rutas, códigos HTTP (401/403/404/409/422), roles (RBAC), JWT simulado e idempotencia del contrato.
  El despliegue real según la Fase D del informe sería: PWA (React) → Nginx → API REST (Spring Boot, monolito modular)
  → PostgreSQL + S3, sobre VPS con Docker — el archivo `openapi.yaml` es el contrato para ese backend.
- Contraseñas y token son simulados con fines académicos (en producción: bcrypt + JWT con firma, RNF01).
- El QR dibujado en las etiquetas es una representación visual del código `EQ-NNN`; en producción se genera con
  la librería QR estándar (ISO/IEC 18004) al registrar cada equipo.
- Sin backend no hay CORS ni persistencia multi-dispositivo: los datos viven en el `localStorage` de este navegador.
