/* =====================================================================
   SIEX-Inventario — Prototipo funcional (San Ignacio Extremo)
   Monolito modular simulado en el navegador (localStorage).
   Contrato REST /api/v1 según openapi.yaml (RF01–RF14, RNF01–RNF10):
     POST /auth/login            GET/POST/PATCH /usuarios
     GET/POST /equipos           GET /equipos/{codigoQR}
     POST /equipos/{codigoQR}/danos
     GET/POST /tipos-equipo
     POST/GET /solicitudes       POST /asignaciones
     POST /asignaciones/{id}/devolucion
     GET /movimientos            GET /inventario
     POST /auditorias            POST /auditorias/{id}/conteos
     POST /auditorias/{id}/cierre  PATCH /auditorias/{id}/ajustes/{ajusteId}
     GET /alertas                GET /reportes/perdidas
   Escrituras sin conexión (RF14): se encolan con Idempotency-Key (UUID)
   y se sincronizan sin duplicados al reconectar.
===================================================================== */
'use strict';
const $  = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2));
const fmtDT = iso => iso ? new Date(iso).toLocaleString('es-PE', {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) : '—';
const fmtD  = iso => iso ? new Date(iso).toLocaleDateString('es-PE', {day:'2-digit',month:'short',year:'numeric'}) : '—';
const diasDesde = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString(); };
const enHoras = h => { const d = new Date(Date.now() + h*3600e3); return d.toISOString().slice(0,16); };
const money = n => 'S/ ' + Number(n||0).toLocaleString('es-PE');
const httpErr = (status, detail) => ({ status, detail });

/* Iconos SVG profesionales (trazo 24×24, estilo Lucide/Feather) */
const ICON_PATHS = {
  mountain:'<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  scan:'<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 8v8M10.5 8v8M13.5 8v8M17 8v8"/>',
  undo:'<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
  clipboard:'<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M9 12h6M9 16h6"/>',
  'clipboard-check':'<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="m9 13.5 2 2 4-4"/>',
  package:'<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
  qr:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M21 14v3M14 21h3M18 18h3v3h-3z"/>',
  'alert-triangle':'<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  history:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  bell:'<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  chart:'<line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/>',
  users:'<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user:'<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  'user-plus':'<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>',
  logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  plus:'<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  x:'<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  check:'<polyline points="20 6 9 17 4 12"/>',
  'check-circle':'<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  'x-circle':'<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
  camera:'<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  tag:'<path d="M20.59 13.41 11 3H4v7l9.59 9.59a2 2 0 0 0 2.82 0l4.18-4.18a2 2 0 0 0 0-2.83z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
  printer:'<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  download:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  mail:'<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>',
  clock:'<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  shield:'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 11.5 11 13.5 15 9.5"/>',
  search:'<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  eye:'<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  refresh:'<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  'rotate-ccw':'<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
  'wifi-off':'<line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
  lock:'<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  send:'<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
  wrench:'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  banknote:'<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  'trending-down':'<polyline points="23 18 13.5 8.5 8.5 13.5 1 6"/><polyline points="17 18 23 18 23 12"/>',
  info:'<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  arnes:'<path d="M8 3H6a2 2 0 0 0-2 2v16h16V5a2 2 0 0 0-2-2h-2"/><path d="M8 3a4 4 0 0 0 8 0"/><path d="M4 13h16"/><rect x="10" y="10.5" width="4" height="5" rx="1"/>',
  casco:'<path d="M2 18a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1Z"/><path d="M10 15V6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v9"/><path d="M4.5 15v-2.2a8 8 0 0 1 5.5-7.5M19.5 15v-2.2a8 8 0 0 0-5.5-7.5"/>',
  mosqueton:'<ellipse cx="12" cy="12" rx="7" ry="9.5"/><path d="M17 5.4 15.2 12 17 18.6"/>',
  polea:'<circle cx="12" cy="14.5" r="5.5"/><circle cx="12" cy="14.5" r="1" fill="currentColor" stroke="none"/><path d="M12 9V4"/><path d="M8 4h8"/>',
  eslinga:'<path d="M12 12c-1.8-2.6-3.8-4.2-5.7-4.2a4.2 4.2 0 1 0 5.7 4.2Zm0 0c1.8 2.6 3.8 4.2 5.7 4.2a4.2 4.2 0 1 0-5.7-4.2Z"/>',
  cuerda:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.8"/>',
};
const icon = (name, cls='') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ICON_PATHS.package}</svg>`;
const TIPOS_ICON = { 'Arnés':'arnes', 'Casco':'casco', 'Mosquetón':'mosqueton', 'Polea':'polea', 'Eslinga':'eslinga', 'Cuerda':'cuerda' };
const ACTIVIDADES = ['Canopy / Tirolesa','Puente colgante','Escalada en roca','Rappel','Circuitos de aventura'];

/* ---------------- Datos semilla (Tabla 2 del informe: ≈420 equipos) ---------------- */
function seed() {
  const tipos = [
    { id:1, nombre:'Arnés',          categoria:'Protección personal', stockMinimo:10, vidaUtilAnios:5, precioReferencial:350, marcas:['Petzl Adjama','Black Diamond Momentum'] },
    { id:2, nombre:'Casco',          categoria:'Protección personal', stockMinimo:8,  vidaUtilAnios:5, precioReferencial:220, marcas:['Petzl Boreo','Grivel Salamander'] },
    { id:3, nombre:'Mosquetón',      categoria:'Progresión',          stockMinimo:40, vidaUtilAnios:7, precioReferencial:65,  marcas:['Petzl William','CAMP HMS Atom'] },
    { id:4, nombre:'Polea',          categoria:'Progresión',          stockMinimo:6,  vidaUtilAnios:7, precioReferencial:480, marcas:['Petzl JAG','ISC Wales'] },
    { id:5, nombre:'Eslinga',        categoria:'Progresión',          stockMinimo:10, vidaUtilAnios:5, precioReferencial:45,  marcas:['Petzl Anneau','Singing Rock'] },
    { id:6, nombre:'Cuerda',         categoria:'Progresión',          stockMinimo:4,  vidaUtilAnios:8, precioReferencial:620, marcas:['Petzl Push 9 mm','Beal Semistatic'] },
  ];
  const conteos = { 1:60, 2:60, 3:200, 4:30, 5:50, 6:20 };
  const equipos = []; let n = 0;
  const danados = new Set(['EQ-015','EQ-082','EQ-311']);
  const deBaja  = new Set(['EQ-045','EQ-240']);
  for (const t of tipos) {
    for (let i = 0; i < conteos[t.id]; i++) {
      n++;
      const qr = 'EQ-' + String(n).padStart(3,'0');
      equipos.push({
        codigoQR: qr, tipoId: t.id,
        marca: t.marcas[i % t.marcas.length],
        serie: `SER-202${i % 4}-${String(1000 + n * 7 % 9000)}`,
        fechaCompra: diasDesde(180 + (n * 37) % 900),
        estado: deBaja.has(qr) ? 'DADO_DE_BAJA' : danados.has(qr) ? 'EN_MANTENIMIENTO' : 'DISPONIBLE',
        ubicacion: `Almacén A · Estante ${((n-1) % 6) + 1}`,
      });
    }
  }
  const users = [
    { id:1, nombre:'Gerente General',       email:'admin@siex.pe',        password:'admin123', rol:'Administrador' },
    { id:2, nombre:'Rosa Chávez',           email:'responsable@siex.pe',  password:'resp123',  rol:'Responsable' },
    { id:3, nombre:'Marco Paredes',         email:'instructor@siex.pe',   password:'inst123',  rol:'Instructor' },
    { id:4, nombre:'Lucía Torres',          email:'lucia@siex.pe',        password:'inst123',  rol:'Instructor' },
    { id:5, nombre:'Diego Ramírez',         email:'diego@siex.pe',        password:'inst123',  rol:'Instructor' },
    { id:6, nombre:'Ana Quispe',            email:'ana@siex.pe',            password:'inst123',  rol:'Instructor' },
  ];
  const movimientos = []; let movId = 1;
  const mov = (codigoQR, tipo, usuario, detalle, haceDias) => movimientos.push({ id:movId++, codigoQR, tipo, usuario, detalle, fecha: diasDesde(haceDias) });

  const asignaciones = [
    mkAsig(1, 3, 'Marco Paredes', 'Canopy / Tirolesa', ['EQ-002','EQ-003','EQ-065','EQ-130','EQ-131'], -0.2, 1),
    mkAsig(2, 4, 'Lucía Torres',  'Escalada en roca',  ['EQ-004','EQ-071','EQ-150','EQ-420'],        -0.1, -6), // vencida (para la alerta RF12)
    mkAsig(3, 5, 'Diego Ramírez', 'Rappel',            ['EQ-006','EQ-090','EQ-210','EQ-355'],        -0.05, 3),
  ];
  function mkAsig(id, instId, instNombre, act, qrs, salidaHoras, limiteDias) {
    qrs.forEach(qr => { const e = equipos.find(x => x.codigoQR === qr); if (e) e.estado = 'ASIGNADO'; });
    return { id, instructorId:instId, instructorNombre:instNombre, actividad:act,
      fechaSalida:new Date(Date.now()+salidaHoras*3600e3).toISOString(),
      fechaLimite:diasDesde(-limiteDias), // limiteDias > 0 = vence en el futuro; < 0 = ya venció
      estado:'ACTIVA', detalles: qrs.map(codigoQR => ({ codigoQR, estadoRetorno:null, fechaDevolucion:null })) };
  }
  asignaciones.forEach(a => a.detalles.forEach(d => mov(d.codigoQR, 'SALIDA', a.instructorNombre, `Asignación #${a.id} · ${a.actividad}`, 0)));
  mov('EQ-015','DANO','Rosa Chávez','Grieta en hebilla lumbar detectada en revisión', 2);
  mov('EQ-082','DANO','Rosa Chávez','Golpe fuerte contra roca · casco fuera de servicio', 4);
  mov('EQ-311','DANO','Marco Paredes','Seguro del mosquetón no cierra correctamente', 1);
  mov('EQ-045','BAJA','Gerente General','Vida útil vencida · baja aprobada', 20);
  mov('EQ-240','AJUSTE','Gerente General','Extraviado en auditoría anterior · ajuste aprobado', 20);
  for (let i = 0; i < 14; i++) mov(equipos[(i*29) % 420].codigoQR, 'ENTRADA', 'Rosa Chávez', 'Ingreso por compra / reposición', 30 + i*3);

  const danos = [
    { id:1, codigoQR:'EQ-015', descripcion:'Grieta en hebilla lumbar. Equipo bloqueado, no asignable (PA1).', severidad:'GRAVE', foto:null, estado:'ABIERTO', reportadoPor:'Rosa Chávez', fecha:diasDesde(2), resolucion:null },
    { id:2, codigoQR:'EQ-082', descripcion:'Golpe fuerte contra roca durante actividad de escalada.', severidad:'MODERADA', foto:null, estado:'ABIERTO', reportadoPor:'Rosa Chávez', fecha:diasDesde(4), resolucion:null },
    { id:3, codigoQR:'EQ-311', descripcion:'Seguro del mosquetón no cierra correctamente.', severidad:'LEVE', foto:null, estado:'ABIERTO', reportadoPor:'Marco Paredes', fecha:diasDesde(1), resolucion:null },
    { id:4, codigoQR:'EQ-045', descripcion:'Costuras deterioradas · fin de vida útil.', severidad:'GRAVE', foto:null, estado:'BAJA', reportadoPor:'Rosa Chávez', fecha:diasDesde(22), resolucion:'Baja aprobada por Gerente General' },
  ];
  const solicitudes = [
    { id:1, instructorId:3, instructorNombre:'Marco Paredes', actividad:'Canopy / Tirolesa', fecha:diasDesde(0.1), estado:'ATENDIDA', detalles:[{tipoId:1,cantidad:5},{tipoId:2,cantidad:5}] },
    { id:2, instructorId:4, instructorNombre:'Lucía Torres',  actividad:'Escalada en roca',  fecha:diasDesde(0.05), estado:'PENDIENTE', detalles:[{tipoId:1,cantidad:3},{tipoId:3,cantidad:6}] },
    { id:3, instructorId:5, instructorNombre:'Diego Ramírez', actividad:'Rappel',            fecha:diasDesde(0.02), estado:'PENDIENTE', detalles:[{tipoId:4,cantidad:2},{tipoId:6,cantidad:1}] },
  ];
  return {
    v:1, offline:false, queue:[], idempotency:[],
    seq:{ equipo:n+1, movimiento:movId, asignacion:4, solicitud:4, dano:5, auditoria:2 },
    users, tipos, equipos, asignaciones, movimientos, danos, solicitudes,
    auditorias:[{ id:1, nombre:'Auditoría de noviembre (manual de referencia)', fechaInicio:diasDesde(30), fechaCierre:diasDesde(30), estado:'CERRADA', conteos:[], ajustes:[], duracionHoras:7.2, usuario:'Rosa Chávez' }],
  };
}

/* ---------------- Estado y sesión ---------------- */
const LS_STATE = 'siex_estado_v1', LS_SESSION = 'siex_sesion_v1';
let S;
try { S = JSON.parse(localStorage.getItem(LS_STATE)) || seed(); } catch(e) { S = seed(); }
let session = null;
try { session = JSON.parse(localStorage.getItem(LS_SESSION)); } catch(e) {}
const save = () => localStorage.setItem(LS_STATE, JSON.stringify(S));
save();

const me = () => S.users.find(u => u.id === session?.userId) || null;
const eqByQR = qr => S.equipos.find(e => e.codigoQR === String(qr||'').trim().toUpperCase());
const tipoById = id => S.tipos.find(t => t.id === Number(id));
const tipoNombre = id => tipoById(id)?.nombre || '—';
const isAdmin = () => me()?.rol === 'Administrador';
const canOperar = () => ['Administrador','Responsable'].includes(me()?.rol);
const addMov = (codigoQR, tipo, detalle) => S.movimientos.push({ id:S.seq.movimiento++, codigoQR, tipo, usuario:me()?.nombre || 'Sistema', detalle, fecha:new Date().toISOString() });

const PERMISOS = {
  ver:        () => !!me(),
  equipos:    () => ['Administrador','Responsable'].includes(me()?.rol),
  asignar:    () => ['Administrador','Responsable'].includes(me()?.rol),
  usuarios:   () => me()?.rol === 'Administrador',
  aprobar:    () => me()?.rol === 'Administrador',
};

/* Vista actual y estado de filtros (no persistente) */
let view = 'dashboard';
const F = { invQ:'', invTipo:'', invEstado:'', invPage:1, eqQ:'', eqTipo:'', eqEstado:'', eqPage:1, movQ:'', movTipo:'', movDesde:'', movHasta:'' };
let scanned = [];            // QRs en el formulario de asignación
let prefillSolicitud = null;
let danoFotoTemp = null;
let scanCallback = null, scanStream = null, scanTimer = null;

/* ---------------- Capa de API simulada + cola offline (RF14) ---------------- */
function dispatch(action, payload, label) {
  payload = { ...payload, _usuarioId: me()?.id, _usuario: me()?.nombre };
  if (S.offline) {
    const key = uid();
    S.queue.push({ key, action, payload, label, ts:new Date().toISOString() });
    save(); updateChrome();
    toast(` Sin conexión: “${label}” quedó en cola (${S.queue.length}). Se sincronizará con Idempotency-Key al reconectar.`, 'warn');
    return { queued:true };
  }
  try {
    const r = runAction(action, payload, uid());
    save(); updateChrome();
    return r;
  } catch(e) {
    toast(`HTTP ${e.status||500} · ${e.detail || 'Error inesperado'}`, 'err');
    throw e;
  }
}
function syncQueue() {
  if (S.offline) { toast(' Aún sin conexión: la cola se sincronizará automáticamente al reconectar.', 'warn'); return; }
  if (!S.queue.length) { toast('La cola offline está vacía.'); return; }
  let ok = 0, fail = 0;
  const pending = [...S.queue]; S.queue = [];
  for (const item of pending) {
    try { runAction(item.action, item.payload, item.key); ok++; }
    catch(e) { fail++; S.queue.push(item); toast(`No se pudo sincronizar “${item.label}”: ${e.detail||''}`, 'err'); }
  }
  save(); updateChrome(); render();
  toast(fail ? `Sincronización parcial: ${ok} aplicados, ${fail} en cola.` : `Sincronizados ${ok} registro(s) sin duplicados (Idempotency-Key).`);
}
function runAction(action, p, idemKey) {
  if (idemKey && S.idempotency.includes(idemKey)) return { duplicated:true }; // dedup RF14
  const actos = {
    /* POST /api/v1/asignaciones — RF05 (valida DISPONIBLE, bloquea dañados PA1) */
    asignacion(p) {
      if (!canOperar()) throw httpErr(403, 'Solo Responsable o Administrador puede asignar equipos.');
      const qrs = (p.codigosQR||[]).map(c=>String(c).toUpperCase());
      if (!qrs.length) throw httpErr(422, 'Escanee al menos un equipo.');
      for (const qr of qrs) {
        const e = eqByQR(qr);
        if (!e) throw httpErr(404, `Código QR ${qr} no existe.`);
        if (e.estado === 'EN_MANTENIMIENTO') throw httpErr(409, `${qr} está EN MANTENIMIENTO por daño reportado: bloqueado por PA1 (OE4).`);
        if (e.estado !== 'DISPONIBLE') throw httpErr(409, `${qr} no está disponible (estado: ${e.estado.replace('_',' ')}).`);
      }
      const id = S.seq.asignacion++;
      const asig = { id, instructorId:p.instructorId, instructorNombre:p.instructorNombre, actividad:p.actividad,
        fechaSalida:new Date().toISOString(), fechaLimite:p.fechaLimite || null, estado:'ACTIVA',
        detalles:qrs.map(codigoQR=>({codigoQR, estadoRetorno:null, fechaDevolucion:null})) };
      qrs.forEach(qr => { eqByQR(qr).estado = 'ASIGNADO'; addMov(qr, 'SALIDA', `Asignación #${id} · ${p.actividad} → ${p.instructorNombre}`); });
      S.asignaciones.unshift(asig);
      if (p.solicitudId) { const s = S.solicitudes.find(x=>x.id===p.solicitudId); if (s) s.estado = 'ATENDIDA'; }
      return { asignacion:asig, status:201 };
    },
    /* POST /api/v1/asignaciones/{id}/devolucion — RF06 */
    devolucion(p) {
      const a = S.asignaciones.find(x=>x.id===p.asignacionId);
      if (!a || a.estado !== 'ACTIVA') throw httpErr(404, 'Asignación activa no encontrada.');
      for (const [qr, estadoRetorno] of Object.entries(p.retornos)) {
        const d = a.detalles.find(x=>x.codigoQR===qr && !x.fechaDevolucion);
        if (!d) continue;
        d.estadoRetorno = estadoRetorno; d.fechaDevolucion = new Date().toISOString();
        const e = eqByQR(qr);
        if (estadoRetorno === 'CON_DANO') {
          e.estado = 'EN_MANTENIMIENTO';
          S.danos.unshift({ id:S.seq.dano++, codigoQR:qr, descripcion:'Daño detectado en devolución de la Asignación #'+a.id, severidad:'MODERADA', foto:null, estado:'ABIERTO', reportadoPor:me()?.nombre, fecha:new Date().toISOString(), resolucion:null });
          addMov(qr, 'DANO', `Daño en devolución · Asignación #${a.id} · bloqueado (PA1)`);
        } else { e.estado = 'DISPONIBLE'; addMov(qr, 'DEVOLUCION', `Devolución · Asignación #${a.id} · ${p.instructorNombre}`); }
      }
      if (a.detalles.every(d=>d.fechaDevolucion)) a.estado = 'CERRADA';
      return { status:200 };
    },
    /* POST /api/v1/equipos/{codigoQR}/danos — RF07 */
    dano(p) {
      const e = eqByQR(p.codigoQR);
      if (!e) throw httpErr(404, `Código QR ${p.codigoQR} no existe.`);
      if (e.estado === 'DADO_DE_BAJA') throw httpErr(409, 'El equipo ya está dado de baja.');
      const d = { id:S.seq.dano++, codigoQR:e.codigoQR, descripcion:p.descripcion, severidad:p.severidad, foto:p.foto||null, estado:'ABIERTO', reportadoPor:me()?.nombre, fecha:new Date().toISOString(), resolucion:null };
      S.danos.unshift(d); e.estado = 'EN_MANTENIMIENTO';
      addMov(e.codigoQR, 'DANO', `${p.severidad}: ${p.descripcion}`.slice(0,90));
      return { dano:d, status:201 };
    },
    resolverDano(p) {
      const d = S.danos.find(x=>x.id===p.danoId); if (!d) throw httpErr(404, 'Reporte no encontrado.');
      d.estado = 'RESUELTO'; d.resolucion = p.resolucion || 'Reparado e inspeccionado';
      const e = eqByQR(d.codigoQR);
      if (e && e.estado === 'EN_MANTENIMIENTO' && !S.danos.some(x=>x.codigoQR===d.codigoQR && x.estado==='ABIERTO')) e.estado = 'DISPONIBLE';
      addMov(d.codigoQR, 'AJUSTE', `Daño resuelto: ${d.resolucion}`);
      return { status:200 };
    },
    bajaEquipo(p) {
      if (!isAdmin()) throw httpErr(403, 'La baja requiere aprobación del Administrador (RF07/RF11).');
      const e = eqByQR(p.codigoQR); if (!e) throw httpErr(404, 'Equipo no encontrado.');
      e.estado = 'DADO_DE_BAJA'; addMov(e.codigoQR, 'BAJA', p.motivo || 'Baja aprobada por Administrador');
      const d = S.danos.find(x=>x.id===p.danoId); if (d) { d.estado = 'BAJA'; d.resolucion = 'Baja aprobada por Administrador'; }
      return { status:200 };
    },
    /* POST /api/v1/solicitudes — RF04 */
    solicitud(p) {
      if (!p.detalles?.length) throw httpErr(422, 'Agregue al menos un tipo de equipo.');
      const s = { id:S.seq.solicitud++, instructorId:p.instructorId, instructorNombre:p.instructorNombre, actividad:p.actividad, fecha:new Date().toISOString(), estado:'PENDIENTE', detalles:p.detalles };
      S.solicitudes.unshift(s); return { solicitud:s, status:201 };
    },
    /* POST /api/v1/equipos — RF02 */
    equipoNuevo(p) {
      if (!PERMISOS.equipos()) throw httpErr(403, 'Sin permiso para registrar equipos (RF02).');
      const qr = 'EQ-' + String(S.seq.equipo++).padStart(3,'0');
      const e = { codigoQR:qr, tipoId:p.tipoId, marca:p.marca, serie:p.serie || ('SER-'+Date.now().toString().slice(-6)), fechaCompra:p.fechaCompra || new Date().toISOString(), estado:'DISPONIBLE', ubicacion:p.ubicacion || 'Almacén A' };
      S.equipos.push(e); addMov(qr, 'ENTRADA', `Registro en catálogo · ${tipoNombre(p.tipoId)} · ${p.marca}`);
      return { equipo:e, status:201 };
    },
    /* PATCH /api/v1/tipos-equipo/{id} — RF03 */
    stockMinimo(p) {
      const t = tipoById(p.tipoId); if (!t) throw httpErr(404, 'Tipo no encontrado.');
      t.stockMinimo = Math.max(0, Number(p.stockMinimo)||0); return { status:200 };
    },
    /* POST /api/v1/auditorias/{id}/conteos — RF10 */
    conteo(p) {
      const a = S.auditorias.find(x=>x.estado==='EN_CURSO'); if (!a) throw httpErr(404, 'No hay auditoría en curso.');
      const qr = String(p.codigoQR).toUpperCase();
      if (!a.conteos.includes(qr)) a.conteos.push(qr);
      return { status:202, contados:a.conteos.length };
    },
    /* POST /api/v1/auditorias/{id}/cierre — RF10 */
    cierreAuditoria(p) {
      const a = S.auditorias.find(x=>x.estado==='EN_CURSO'); if (!a) throw httpErr(404, 'No hay auditoría en curso.');
      const contados = new Set(a.conteos);
      a.resultado = {
        contados: a.conteos.length,
        faltantes: S.equipos.filter(e=>e.estado==='DISPONIBLE' && !contados.has(e.codigoQR)).map(e=>e.codigoQR),
        fueraAsignados: S.equipos.filter(e=>e.estado==='ASIGNADO' && !contados.has(e.codigoQR)).map(e=>e.codigoQR),
        enMantenimiento: S.equipos.filter(e=>e.estado==='EN_MANTENIMIENTO' && !contados.has(e.codigoQR)).map(e=>e.codigoQR),
        sobrantes: a.conteos.filter(qr => { const e = eqByQR(qr); return !e || e.estado==='DADO_DE_BAJA'; }),
      };
      a.fechaCierre = new Date().toISOString(); a.estado = 'CERRADA';
      a.duracionHoras = Math.max(0.2, +(((new Date(a.fechaCierre)-new Date(a.fechaInicio))/3600e3) || (a.conteos.length*20/3600)).toFixed(2));
      return { status:200, resultado:a.resultado };
    },
    /* PATCH /api/v1/auditorias/{id}/ajustes/{ajusteId} — RF11 */
    ajuste(p) {
      const a = S.auditorias.find(x=>x.id===p.auditoriaId); if (!a) throw httpErr(404, 'Auditoría no encontrada.');
      let aj = (a.ajustes||[]).find(x=>x.codigoQR===p.codigoQR);
      if (!aj) { aj = { codigoQR:p.codigoQR, estado:'SOLICITADO', propuestoPor:me()?.nombre, aprobadoPor:null }; a.ajustes.push(aj); }
      if (p.aprobar) {
        if (!isAdmin()) throw httpErr(403, 'Solo el Administrador aprueba ajustes (separación de funciones).');
        aj.estado = 'APROBADO'; aj.aprobadoPor = me()?.nombre;
        const e = eqByQR(p.codigoQR);
        if (e) { e.estado = 'DADO_DE_BAJA'; addMov(e.codigoQR, 'AJUSTE', `Ajuste de auditoría aprobado por ${me().nombre} · equipo extraviado`); }
      }
      return { status:200 };
    },
    /* POST /api/v1/usuarios — RF01 */
    usuarioNuevo(p) {
      if (!isAdmin()) throw httpErr(403, 'Solo el Administrador gestiona usuarios.');
      if (S.users.some(u=>u.email.toLowerCase()===p.email.toLowerCase())) throw httpErr(409, 'Ya existe un usuario con ese correo.');
      const u = { id:Math.max(0,...S.users.map(x=>x.id))+1, nombre:p.nombre, email:p.email, password:p.password, rol:p.rol };
      S.users.push(u); return { usuario:u, status:201 };
    },
  };
  if (!actos[action]) throw httpErr(404, `Acción ${action} no definida.`);
  const r = actos[action](p);
  if (idemKey) S.idempotency.push(idemKey);
  return r;
}

/* ---------------- Utilidades de dominio ---------------- */
function computeAlertas() {
  const out = []; const ahora = Date.now();
  S.asignaciones.filter(a=>a.estado==='ACTIVA' && a.fechaLimite && new Date(a.fechaLimite) < ahora)
    .forEach(a => out.push({ nivel:'danger', icono:'clock', titulo:`Devolución vencida · Asignación #${a.id}`, detalle:`${a.instructorNombre} · ${a.actividad} · venció ${fmtDT(a.fechaLimite)}`, target:'devoluciones' }));
  S.tipos.forEach(t => {
    const disp = S.equipos.filter(e=>e.tipoId===t.id && e.estado==='DISPONIBLE').length;
    if (disp < t.stockMinimo) out.push({ nivel:'warn', icono:'package', titulo:`Stock bajo: ${t.nombre}`, detalle:`${disp} disponibles · mínimo ${t.stockMinimo} (RF03/RF12)`, target:'inventario' });
  });
  S.danos.filter(d=>d.estado==='ABIERTO').forEach(d => out.push({ nivel:'warn', icono:'alert-triangle', titulo:`Daño abierto · ${d.codigoQR}`, detalle:`${d.severidad} — ${d.descripcion.slice(0,70)}`, target:'danos' }));
  return out;
}
const equipoIcon = e => icon(TIPOS_ICON[tipoNombre(e?.tipoId)] || 'package');
const estadoPill = (e) => `<span class="estado e-${e}">${e.replaceAll('_',' ')}</span>`;
const sevColor = s => ({LEVE:'background:#dbeafe;color:#1e40af',MODERADA:'background:#fde68a;color:#92400e',GRAVE:'background:#fee2e2;color:#991b1b'}[s]||'');
function ultimoResponsable(qr) {
  const m = [...S.movimientos].reverse().find(m=>m.codigoQR===qr && ['SALIDA','DEVOLUCION'].includes(m.tipo));
  return m ? `${m.usuario} (${fmtDT(m.fecha)})` : 'Sin registro';
}
function download(nombre, contenido, tipo='text/csv') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contenido], {type:tipo})); a.download = nombre; a.click();
  URL.revokeObjectURL(a.href);
}

/* ---------------- QR decorativo determinista (etiqueta EQ-NNN) ---------------- */
function drawQR(canvas, text) {
  const N = 25, ctx = canvas.getContext('2d'), W = canvas.width;
  let h = 2166136261;
  const rnd = () => { h ^= h << 13; h ^= h >> 17; h ^= h << 5; return ((h >>> 0) % 100) / 100; };
  for (const ch of String(text)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const m = W / N;
  ctx.fillStyle = '#fff'; ctx.fillRect(0,0,W,W); ctx.fillStyle = '#0e3b2e';
  const finder = (x,y) => { ctx.fillRect(x*m,y*m,7*m,7*m); ctx.fillStyle='#fff'; ctx.fillRect((x+1)*m,(y+1)*m,5*m,5*m); ctx.fillStyle='#0e3b2e'; ctx.fillRect((x+2)*m,(y+2)*m,3*m,3*m); };
  for (let y=0;y<N;y++) for (let x=0;x<N;x++) {
    const inFinder = (x<8&&y<8)||(x>N-9&&y<8)||(x<8&&y>N-9);
    if (!inFinder && rnd() > 0.52) ctx.fillRect(x*m, y*m, m, m);
  }
  finder(0,0); finder(N-7,0); finder(0,N-7);
}

/* ---------------- Toast / Modal ---------------- */
function toast(msg, tipo='') {
  const clean = String(msg).replace(/^\s*[^\p{L}\p{N}<]+/u, '');
  const ic = tipo === 'err' ? 'x-circle' : tipo === 'warn' ? 'alert-triangle' : 'check-circle';
  const t = document.createElement('div'); t.className = 'toast ' + tipo;
  t.innerHTML = icon(ic) + '<span>' + clean + '</span>';
  $('#toastRoot').appendChild(t); setTimeout(()=>t.remove(), 5200);
}
function openModal(html, wide=false) {
  $('#modalRoot').innerHTML = `<div class="modal-backdrop" data-close-bg><div class="modal ${wide?'wide':''}">${html}</div></div>`;
  $('[data-close-bg]').addEventListener('click', e => { if (e.target.dataset.closeBg !== undefined && e.target === e.currentTarget) closeModal(); });
  $$('#modalRoot [data-close]').forEach(b=>b.addEventListener('click', closeModal));
}
function closeModal(){ $('#modalRoot').innerHTML=''; }
const modalHead = t => `<div class="modal-head"><h3>${t}</h3><button class="icon-btn" data-close></button></div>`;

/* ---------------- Vistas ---------------- */
const VIEW_META = {
  dashboard:   ['Resumen', 'Tablero de indicadores OE1–OE4 · en tiempo real'],
  inventario:  ['Inventario en tiempo real', 'RF09 · GET /api/v1/inventario — stock calculado desde EQUIPO (PA3)'],
  equipos:     ['Catálogo de equipos', 'RF02 · GET /api/v1/equipos — código QR único por ítem'],
  solicitudes: ['Solicitudes de equipos', 'RF04 · POST /api/v1/solicitudes — pedido por tipo y cantidad'],
  asignaciones:['Asignación por escaneo QR', 'RF05 · POST /api/v1/asignaciones — valida DISPONIBLE y bloquea dañados (PA1)'],
  devoluciones:['Devoluciones', 'RF06 · POST /api/v1/asignaciones/{id}/devolucion'],
  danos:       ['Daños y bajas', 'RF07 · POST /api/v1/equipos/{codigoQR}/danos — bloqueo automático'],
  movimientos: ['Historial de movimientos', 'RF08 · GET /api/v1/movimientos — bitácora inmutable'],
  auditoria:   ['Auditoría por escaneo', 'RF10/RF11 · /api/v1/auditorias — diferencias y ajustes aprobados'],
  alertas:     ['Alertas', 'RF12 · GET /api/v1/alertas — stock mínimo, vencidas y daños'],
  reportes:    ['Reportes e indicadores', 'RF13 · GET /api/v1/reportes/perdidas — exportable'],
  usuarios:    ['Usuarios y roles', 'RF01 · /api/v1/usuarios — RBAC: Administrador, Responsable, Instructor'],
};

function kpiCard(label, value, sub, iconName, cls='') {
  return `<div class="card kpi ${cls}"><span class="k-icon">${icon(iconName)}</span><div class="k-label">${label}</div><div class="k-value">${value}</div><div class="k-sub">${sub}</div></div>`;
}

function viewDashboard() {
  const total = S.equipos.length;
  const disp = S.equipos.filter(e=>e.estado==='DISPONIBLE').length;
  const asig = S.equipos.filter(e=>e.estado==='ASIGNADO').length;
  const mant = S.equipos.filter(e=>e.estado==='EN_MANTENIMIENTO').length;
  const bajas = S.equipos.filter(e=>e.estado==='DADO_DE_BAJA').length;
  const movs = S.movimientos.length;
  const traz = movs ? Math.round(S.movimientos.filter(m=>m.usuario && m.fecha && m.codigoQR).length/movs*100) : 100;
  const alertas = computeAlertas();
  const auditada = S.auditorias.find(a=>a.estado==='CERRADA');
  const bars = S.tipos.map(t=>{
    const list = S.equipos.filter(e=>e.tipoId===t.id);
    const d = list.filter(e=>e.estado==='DISPONIBLE').length;
    const pct = list.length ? Math.round(d/list.length*100) : 0;
    const bajo = d < t.stockMinimo;
    return `<div class="bar-row"><span>${icon(TIPOS_ICON[t.nombre]||'package')} <strong>${esc(t.nombre)}</strong></span>
      <div class="bar-track"><div class="bar-fill ${bajo?'red':''}" style="width:${pct}%"></div></div>
      <span class="muted">${d}/${list.length} disp. · mín ${t.stockMinimo}</span></div>`;
  }).join('');
  const ultimos = [...S.movimientos].reverse().slice(0,6).map(m=>`<tr><td>${fmtDT(m.fecha)}</td><td><strong>${m.codigoQR}</strong></td><td><span class="tag tag-rf">${m.tipo}</span></td><td>${esc(m.usuario)}</td><td class="muted">${esc(m.detalle)}</td></tr>`).join('');
  return `
  <div class="alert-box alert-ok" style="margin-bottom:1rem">${icon('shield')}<span><strong>OE4 garantizado por el sistema:</strong> ningún equipo con daño abierto puede asignarse. La regla se valida al escanear (409 Conflict) — principio PA1.</span></div>
  <div class="grid g4">
    ${kpiCard('Equipos registrados', total, `${bajas} dados de baja · catálogo QR único`, 'package')}
    ${kpiCard('Disponibles ahora', disp, 'listos para asignar en almacén', 'check-circle', 'amber')}
    ${kpiCard('En campo (asignados)', asig, 'con instructor responsable', 'arnes')}
    ${kpiCard('En mantenimiento', mant, 'bloqueados por daño reportado', 'alert-triangle', mant?'bad':'')}
  </div>

  <div class="sec-head" style="margin-top:1.4rem"><div><span class="tag tag-rf">RF13 · OE1–OE4</span><h3>Objetivos estratégicos</h3><p class="muted">Indicadores de gobierno (Fase G). Línea base As-Is tomada del informe.</p></div></div>
  <div class="grid g2">
    <div class="card">
      <div class="bar-row"><span><strong>OE3 · Trazabilidad</strong></span><div class="bar-track"><div class="bar-fill" style="width:${traz}%"></div></div><span><strong>${traz}%</strong> <span class="muted">meta 100%</span></span></div>
      <div class="bar-row"><span><strong>OE1 · −90% pérdidas</strong></span><div class="bar-track"><div class="bar-fill amber" style="width:72%"></div></div><span><strong>${bajas} bajas</strong> <span class="muted">históricas</span></span></div>
      <div class="bar-row"><span><strong>OE2 · Auditoría ≤3 h</strong></span><div class="bar-track"><div class="bar-fill" style="width:${auditada?'55':'0'}%"></div></div><span><strong>${auditada ? auditada.duracionHoras+' h' : '—'}</strong> <span class="muted">antes 6–8 h</span></span></div>
      <div class="bar-row"><span><strong>OE4 · 0 dañados reasignados</strong></span><div class="bar-track"><div class="bar-fill" style="width:100%"></div></div><span><strong>0 casos</strong> <span class="muted">control auto.</span></span></div>
      <p class="muted small" style="margin-top:.8rem">Stock disponible por tipo (alerta roja si cae bajo el stock mínimo RF03/RF12):</p>${bars}
    </div>
    <div class="card">
      <h3>${icon('bell')} Alertas activas <span class="tag ${alertas.length?'tag-rf':''}" style="${alertas.length?'background:#fee2e2;color:#991b1b':''}">${alertas.length}</span></h3>
      ${alertas.length ? alertas.slice(0,5).map(a=>`<div class="alert-box ${a.nivel==='danger'?'alert-danger':'alert-warn'}" data-goto="${a.target}" style="cursor:pointer;margin-bottom:.55rem">${icon(a.icono)}<span><strong>${esc(a.titulo)}</strong><br><small>${esc(a.detalle)}</small></span></div>`).join('') : '<div class="alert-box alert-ok">' + icon('check-circle') + '<span> Sin alertas. Stock, devoluciones y daños bajo control.</span></div>'}
      <button class="btn btn-light btn-sm" data-goto="alertas" style="margin-top:.4rem">Ver todas las alertas →</button>
      <h3 style="margin-top:1.2rem">${icon('history')} Últimos movimientos</h3>
      <div class="table-wrap" style="border:0"><table><tbody>${ultimos}</tbody></table></div>
    </div>
  </div>

  <div class="sec-head" style="margin-top:1.4rem"><div><span class="tag tag-endpoint">Transición T2 · WP3 · flujo recomendado de demo</span><h3>Flujo de demostración guiado</h3><p class="muted">El recorrido login → escaneo → asignación → inventario → devolución → auditoría.</p></div></div>
  <div class="steps">
    ${[['1','Asignación por QR','Escanee EQ-001 y confirme la entrega (RF05).','asignaciones'],
       ['2','Inventario en vivo','Observe el stock descontado al instante (RF09).','inventario'],
       ['3','Devolución','Registre el retorno y el estado por equipo (RF06).','devoluciones'],
       ['4','Daño bloqueado','Reporte un daño y vea el bloqueo PA1 (RF07).','danos'],
       ['5','Auditoría','Conteo por escaneo y cierre de diferencias (RF10).','auditoria']]
      .map(s=>`<button class="step" data-goto="${s[3]}"><b class="num">${s[0]}</b><strong>${s[1]}</strong><small>${s[2]}</small></button>`).join('')}
  </div>`;
}

function filtrosHTML() {
  const tipoOpts = `<option value="">Todos los tipos</option>` + S.tipos.map(t=>`<option value="${t.id}">${esc(t.nombre)}</option>`).join('');
  const estadoOpts = `<option value="">Todos los estados</option>` + ['DISPONIBLE','ASIGNADO','EN_MANTENIMIENTO','DADO_DE_BAJA'].map(e=>`<option>${e}</option>`).join('');
  return { tipoOpts, estadoOpts };
}
function equipoTable(list, {pageSize=25, page=1}={}) {
  const totalPages = Math.max(1, Math.ceil(list.length/pageSize));
  const p = Math.min(page, totalPages);
  const slice = list.slice((p-1)*pageSize, p*pageSize);
  const rows = slice.map(e=>`<tr>
    <td><div class="flex"><span class="eq-badge">${equipoIcon(e)}</span><span><strong>${e.codigoQR}</strong><br><small class="muted">${esc(e.marca)} · ${esc(e.serie)}</small></span></div></td>
    <td>${esc(tipoNombre(e.tipoId))}</td><td>${estadoPill(e.estado)}</td>
    <td class="muted">${esc(e.ubicacion||'—')}</td>
    <td style="white-space:nowrap"><button class="btn btn-light btn-sm" data-eq-detail="${e.codigoQR}">${icon('eye')} Ver · historial</button> <button class="btn btn-light btn-sm" data-eq-label="${e.codigoQR}">${icon('tag')} QR</button></td></tr>`).join('');
  return `<div class="table-wrap"><table><thead><tr><th>Equipo</th><th>Tipo</th><th>Estado</th><th>Ubicación</th><th>Acciones</th></tr></thead><tbody>${rows || '<tr><td colspan="5"><div class="empty"><span class="big">' + icon('search') + '</span>Sin equipos con esos filtros.</div></td></tr>'}</tbody></table></div>
  <div class="flex space-between" style="margin-top:.7rem"><span class="muted small">${list.length} equipo(s) · página ${p} de ${totalPages}</span>
  <span><button class="btn btn-light btn-sm" data-page="prev" ${p<=1?'disabled':''}>← Anterior</button> <button class="btn btn-light btn-sm" data-page="next" ${p>=totalPages?'disabled':''}>Siguiente →</button></span></div>`;
}

function viewInventario() {
  const { tipoOpts, estadoOpts } = filtrosHTML();
  const cards = S.tipos.map(t=>{
    const list = S.equipos.filter(e=>e.tipoId===t.id);
    const c = s => list.filter(e=>e.estado===s).length;
    const disp = c('DISPONIBLE'), bajo = disp < t.stockMinimo;
    return `<div class="card"><div class="flex space-between"><h3>${icon(TIPOS_ICON[t.nombre]||'package')} ${esc(t.nombre)}</h3>${bajo?'<span class="tag" style="background:#fee2e2;color:#991b1b">STOCK BAJO</span>':''}</div>
      <p class="muted small">${esc(t.categoria)} · vida útil ${t.vidaUtilAnios} años · ref. ${money(t.precioReferencial)}</p>
      <div class="bar-row" style="grid-template-columns:1fr auto"><span>Disponibles</span><strong>${disp} / ${list.length}</strong></div>
      <div class="bar-track"><div class="bar-fill ${bajo?'red':''}" style="width:${list.length?disp/list.length*100:0}%"></div></div>
      <div class="flex wrap muted small" style="margin-top:.6rem;gap:1rem"><span><span class="dot dot-green"></span>${c('DISPONIBLE')} disp.</span><span><span class="dot dot-blue"></span>${c('ASIGNADO')} asignados</span><span><span class="dot dot-amber"></span>${c('EN_MANTENIMIENTO')} mant.</span><span><span class="dot dot-red"></span>${c('DADO_DE_BAJA')} baja</span></div>
      ${canOperar() ? `<div class="field" style="margin-top:.7rem"><label>Stock mínimo (RF03)</label><div class="flex"><input type="number" min="0" value="${t.stockMinimo}" id="stockmin-${t.id}" style="width:90px"><button class="btn btn-light btn-sm" data-stockmin="${t.id}">Guardar</button></div></div>` : `<p class="muted small">Stock mínimo: <strong>${t.stockMinimo}</strong></p>`}
    </div>`;
  }).join('');
  let list = S.equipos.filter(e =>
    (!F.invTipo || e.tipoId===Number(F.invTipo)) && (!F.invEstado || e.estado===F.invEstado) &&
    (!F.invQ || (e.codigoQR+e.serie+e.marca).toLowerCase().includes(F.invQ.toLowerCase())));
  return `<div class="grid g3">${cards}</div>
  <div class="card" style="margin-top:1rem">
    <div class="filters">
      <label class="field">Buscar QR / serie / marca<input id="f-invQ" value="${esc(F.invQ)}" placeholder="EQ-001…"></label>
      <label class="field">Tipo<select id="f-invTipo">${tipoOpts}</select></label>
      <label class="field">Estado<select id="f-invEstado">${estadoOpts}</select></label>
      <button class="btn btn-primary" id="f-invBtn">Consultar inventario</button>
    </div>
    ${equipoTable(list, {page:F.invPage})}
  </div>`;
}

function viewEquipos() {
  const { tipoOpts, estadoOpts } = filtrosHTML();
  let list = S.equipos.filter(e =>
    (!F.eqTipo || e.tipoId===Number(F.eqTipo)) && (!F.eqEstado || e.estado===F.eqEstado) &&
    (!F.eqQ || (e.codigoQR+e.serie+e.marca).toLowerCase().includes(F.eqQ.toLowerCase())));
  return `<div class="card">
    <div class="flex space-between wrap" style="margin-bottom:.8rem">
      <p class="muted" style="margin:0">Cada ítem físico tiene un <strong>código QR único EQ-NNN</strong> (RF02). Pulse <em>${icon('tag')} QR</em> para ver e imprimir su etiqueta.</p>
      ${PERMISOS.equipos() ? '<button class="btn btn-primary" id="newEqBtn">+ Registrar equipo</button>' : '<span class="tag tag-rf">Solo Responsable / Administrador registra</span>'}
    </div>
    <div class="filters">
      <label class="field">Buscar<input id="f-eqQ" value="${esc(F.eqQ)}" placeholder="EQ-, serie, marca…"></label>
      <label class="field">Tipo<select id="f-eqTipo">${tipoOpts}</select></label>
      <label class="field">Estado<select id="f-eqEstado">${estadoOpts}</select></label>
      <button class="btn btn-primary" id="f-eqBtn">Filtrar</button>
    </div>
    ${equipoTable(list, {page:F.eqPage})}
  </div>`;
}

function viewSolicitudes() {
  const instructors = S.users.filter(u=>u.rol==='Instructor');
  const mySolicitudes = me()?.rol==='Instructor' ? S.solicitudes.filter(s=>s.instructorId===me().id) : S.solicitudes;
  const rows = mySolicitudes.map(s=>`<tr><td><strong>#${s.id}</strong><br><small class="muted">${fmtDT(s.fecha)}</small></td>
    <td>${esc(s.instructorNombre)}</td><td>${esc(s.actividad)}</td>
    <td>${s.detalles.map(d=>`${icon(TIPOS_ICON[tipoNombre(d.tipoId)]||'package')} ${esc(tipoNombre(d.tipoId))} × ${d.cantidad}`).join('<br>')}</td>
    <td><span class="estado e-${s.estado}">${s.estado}</span></td>
    <td>${s.estado==='PENDIENTE' && canOperar() ? `<button class="btn btn-primary btn-sm" data-atender="${s.id}">Asignar equipos →</button>` : '<span class="muted small">—</span>'}</td></tr>`).join('');
  const form = (me()?.rol==='Instructor' || canOperar()) ? `
    <div class="card"><h3>${icon('send')} Nueva solicitud (RF04)</h3>
    <form id="solForm">
      ${me()?.rol!=='Instructor' ? `<label class="field">Instructor<select id="solInstructor">${instructors.map(u=>`<option value="${u.id}">${esc(u.nombre)}</option>`).join('')}</select></label>` : ''}
      <label class="field">Actividad<select id="solActividad">${ACTIVIDADES.map(a=>`<option>${a}</option>`).join('')}</select></label>
      <div id="solLines">
        <div class="flex sol-line" style="align-items:end;margin-bottom:.5rem">
          <label class="field" style="flex:1">Tipo de equipo<select class="sol-tipo">${S.tipos.map(t=>`<option value="${t.id}">${esc(t.nombre)}</option>`).join('')}</select></label>
          <label class="field">Cantidad<input type="number" class="sol-cant" value="5" min="1" max="999" style="width:100px"></label>
        </div>
      </div>
      <div class="flex"><button type="button" class="btn btn-light btn-sm" id="solAddLine">+ Agregar línea</button>
      <button type="submit" class="btn btn-primary" id="solSubmit">Registrar solicitud</button></div>
    </form></div>` : '';
  return `<div class="grid g2" style="grid-template-columns:380px 1fr;align-items:start">${form}
    <div class="card"><h3>Solicitudes</h3><div class="table-wrap" style="border:0"><table><thead><tr><th>#</th><th>Instructor</th><th>Actividad</th><th>Detalle</th><th>Estado</th><th></th></tr></thead><tbody>${rows||'<tr><td colspan="6"><div class="empty">Sin solicitudes.</div></td></tr>'}</tbody></table></div></div></div>`;
}

function scannedChip(qr) {
  const e = eqByQR(qr);
  if (!e) return `<span class="scan-chip bad">${qr} · no existe <button type="button" data-unscan="${qr}"></button></span>`;
  const ok = e.estado==='DISPONIBLE';
  return `<span class="scan-chip ${ok?'':'bad'}">${equipoIcon(e)} ${qr} · ${esc(tipoNombre(e.tipoId))} — ${e.estado.replace('_',' ')} <button type="button" data-unscan="${qr}"></button></span>`;
}

function viewAsignaciones() {
  const instructors = S.users.filter(u=>u.rol==='Instructor');
  const pendientes = S.solicitudes.filter(s=>s.estado==='PENDIENTE');
  const recientes = S.asignaciones.slice(0,5).map(a=>`<div class="flex space-between" style="padding:.55rem 0;border-bottom:1px solid #eef2ee"><span><strong>#${a.id}</strong> · ${esc(a.instructorNombre)}<br><small class="muted">${esc(a.actividad)} · ${fmtDT(a.fechaSalida)}</small></span><span class="estado e-${a.estado}">${a.estado}</span></div>`).join('');
  const demoSugeridos = S.equipos.filter(e=>e.estado==='DISPONIBLE').slice(0,5);
  return `<div class="grid g2" style="grid-template-columns:1.15fr .85fr;align-items:start">
  <div class="card">
    <h3>${icon('scan')} Asignación por escaneo</h3>
    <p class="muted small">El responsable escanea cada equipo entregado. El sistema valida que esté <strong>DISPONIBLE</strong>; si está dañado o asignado responde <strong>409</strong> (RF05).</p>
    <form id="asigForm">
      <label class="field">Solicitud vinculada (opcional)<select id="asigSolicitud"><option value="">— Sin solicitud —</option>${pendientes.map(s=>`<option value="${s.id}" ${prefillSolicitud===s.id?'selected':''}>#${s.id} · ${esc(s.instructorNombre)} · ${esc(s.actividad)}</option>`).join('')}</select></label>
      <div class="grid g2">
        <label class="field">Instructor receptor<select id="asigInstructor">${instructors.map(u=>`<option value="${u.id}" ${me().id===u.id?'selected':''}>${esc(u.nombre)}</option>`).join('')}</select></label>
        <label class="field">Actividad<select id="asigActividad">${ACTIVIDADES.map(a=>`<option>${a}</option>`).join('')}</select></label>
      </div>
      <label class="field">Fecha límite de devolución<input type="datetime-local" id="asigLimite" value="${enHoras(8)}"></label>
      <div class="field"><label>Código QR del equipo</label>
        <div class="flex"><input id="asigScanInput" placeholder="EQ-001" style="text-transform:uppercase;flex:1">
        <button type="button" class="btn btn-light" id="asigAddQr">+ Agregar</button>
        <button type="button" class="btn btn-amber" id="asigCamera">${icon('camera')} Escanear</button></div>
      </div>
      <div class="demo-chips" style="margin:.2rem 0 .6rem"><span class="muted small">Demo — disponibles:</span>${demoSugeridos.map(e=>`<button type="button" data-addqr="${e.codigoQR}">${equipoIcon(e)} ${e.codigoQR}</button>`).join('')}</div>
      <div id="scannedList" class="scanned-list">${scanned.map(scannedChip).join('') || '<span class="muted small">Aún no se escanea ningún equipo.</span>'}</div>
      <button type="submit" class="btn btn-primary btn-block" ${canOperar()?'':'disabled'}>Confirmar asignación · registrar SALIDA →</button>
      ${canOperar()?'':'<p class="error-msg small">Tu rol (Instructor) puede solicitar equipos, pero la entrega la registra el Responsable de almacén.</p>'}
    </form>
  </div>
  <div>
    <div class="alert-box alert-warn" style="margin-bottom:1rem">${icon('alert-triangle')}<span><strong>PA1 · OE4:</strong> si escanea un equipo <em>EN_MANTENIMIENTO</em> (p. ej. <button class="btn btn-light btn-sm" data-addqr="EQ-015">EQ-015</button>) la asignación se bloquea con HTTP 409.</span></div>
    <div class="card"><h3>Asignaciones recientes</h3>${recientes||'<p class="muted">Sin asignaciones aún.</p>'}</div>
  </div></div>`;
}

function viewDevoluciones() {
  const activas = S.asignaciones.filter(a=>a.estado==='ACTIVA');
  if (!activas.length) return `<div class="card empty"><span class="big">${icon('undo')}</span><h3>Sin asignaciones activas</h3><p>Cuando se asignen equipos (RF05) aparecerán aquí para su devolución (RF06).</p><button class="btn btn-primary" data-goto="asignaciones">Ir a Asignaciones</button></div>`;
  const cards = activas.map(a=>{
    const vencida = a.fechaLimite && new Date(a.fechaLimite) < new Date();
    const rows = a.detalles.filter(d=>!d.fechaDevolucion).map(d=>{
      const e = eqByQR(d.codigoQR);
      return `<tr><td><div class="flex"><span class="eq-badge">${equipoIcon(e)}</span><span><strong>${d.codigoQR}</strong><br><small class="muted">${esc(tipoNombre(e?.tipoId))} · ${esc(e?.marca||'')}</small></span></div></td>
      <td><select id="dev-${d.codigoQR}" class="dev-estado"><option value="BUENO"> Bueno</option><option value="CON_DANO"> Con daño</option></select></td></tr>`;
    }).join('');
    return `<div class="card">
      <div class="flex space-between wrap"><h3>Asignación #${a.id} · ${esc(a.instructorNombre)}</h3>
      ${vencida?'<span class="tag" style="background:#fee2e2;color:#991b1b">' + icon('clock') + ' DEVOLUCIÓN VENCIDA</span>':''}</div>
      <p class="muted small">${esc(a.actividad)} · salida ${fmtDT(a.fechaSalida)} · límite ${a.fechaLimite?fmtDT(a.fechaLimite):'—'}</p>
      <div class="table-wrap" style="border:0;margin:.6rem 0"><table><thead><tr><th>Equipo devuelto</th><th>Estado de retorno</th></tr></thead><tbody>${rows}</tbody></table></div>
      <button class="btn btn-primary" data-devolver="${a.id}" ${canOperar()?'':'disabled'}>Registrar devolución</button>
      ${canOperar()?'':'<span class="muted small">· Solo el Responsable registra devoluciones</span>'}
    </div>`;
  }).join('');
  return `<div class="grid g2" style="align-items:start">${cards}</div>`;
}

function viewDanos() {
  const form = canOperar() ? `<div class="card"><h3>${icon('alert-triangle')} Reportar daño (RF07)</h3>
    <form id="danoForm">
      <label class="field">Código QR del equipo<input id="danoQR" placeholder="EQ-015" style="text-transform:uppercase" required></label>
      <div id="danoLookup" class="muted small" style="margin-bottom:.7rem">Al escribir el QR se verifica el equipo. Al guardar, pasa a <strong>EN_MANTENIMIENTO</strong> y se bloquea (PA1).</div>
      <label class="field">Descripción del daño<textarea id="danoDesc" rows="3" required placeholder="Ej. Hebilla con fisura…"></textarea></label>
      <div class="grid g2">
        <label class="field">Severidad<select id="danoSev"><option>LEVE</option><option selected>MODERADA</option><option>GRAVE</option></select></label>
        <label class="field">Foto del daño (opcional)<input type="file" id="danoFoto" accept="image/*"></label>
      </div>
      <img id="danoFotoPrev" class="photo-thumb" hidden alt="Foto del daño">
      <button type="submit" class="btn btn-danger" style="margin-top:.7rem">Reportar y bloquear equipo</button>
    </form></div>` : `<div class="card empty"><span class="big">${icon('lock')}</span><p>Solo Responsable / Administrador reporta daños. Los instructores reportan el daño al momento de la devolución.</p></div>`;
  const list = S.danos.map(d=>{
    const e = eqByQR(d.codigoQR);
    return `<tr><td>${d.foto?`<img src="${d.foto}" class="photo-thumb" alt="Foto del daño">`:'<span class="eq-badge">' + icon('alert-triangle') + '</span>'}</td>
    <td><strong>${d.codigoQR}</strong><br><small class="muted">${esc(tipoNombre(e?.tipoId))} · ${esc(e?.marca||'')}</small></td>
    <td>${esc(d.descripcion)}<br><small class="muted">Reportado por ${esc(d.reportadoPor)} · ${fmtDT(d.fecha)}${d.resolucion?'<br>Resolución: '+esc(d.resolucion):''}</small></td>
    <td><span class="tag" style="${sevColor(d.severidad)}">${d.severidad}</span></td>
    <td><span class="estado e-${d.estado}">${d.estado}</span></td>
    <td style="white-space:nowrap">${d.estado==='ABIERTO' ? `<button class="btn btn-light btn-sm" data-resolver="${d.id}">Reparar </button> ${isAdmin()?`<button class="btn btn-danger btn-sm" data-baja="${d.id}">Dar de baja</button>`:'<span class="muted small" title="La baja la aprueba el Administrador">baja: solo Admin</span>'}` : '<span class="muted small">—</span>'}</td></tr>`;
  }).join('');
  return `<div class="grid g2" style="grid-template-columns:.9fr 1.1fr;align-items:start">${form}
  <div class="card"><h3>Reportes de daño</h3><div class="table-wrap" style="border:0"><table><thead><tr><th>Foto</th><th>Equipo</th><th>Descripción</th><th>Severidad</th><th>Estado</th><th>Acción</th></tr></thead><tbody>${list||'<tr><td colspan="6"><div class="empty">Sin daños reportados.</div></td></tr>'}</tbody></table></div></div></div>`;
}

function viewMovimientos() {
  const tipos = ['','ENTRADA','SALIDA','DEVOLUCION','DANO','BAJA','AJUSTE'];
  let list = [...S.movimientos].reverse().filter(m =>
    (!F.movQ || m.codigoQR.toLowerCase().includes(F.movQ.toLowerCase())) &&
    (!F.movTipo || m.tipo===F.movTipo) &&
    (!F.movDesde || m.fecha.slice(0,10) >= F.movDesde) &&
    (!F.movHasta || m.fecha.slice(0,10) <= F.movHasta));
  const rows = list.slice(0,80).map(m=>`<tr><td style="white-space:nowrap">${fmtDT(m.fecha)}</td><td><strong>${m.codigoQR}</strong><br><small class="muted">${esc(tipoNombre(eqByQR(m.codigoQR)?.tipoId))}</small></td><td><span class="tag tag-rf">${m.tipo}</span></td><td>${esc(m.usuario)}</td><td class="muted">${esc(m.detalle)}</td></tr>`).join('');
  return `<div class="card">
    <div class="alert-box alert-info" style="margin-bottom:1rem">${icon('lock')}<span><strong>Bitácora inmutable (RF08 · RNF02):</strong> ningún rol puede editar ni borrar movimientos. El 100% registra equipo, usuario, fecha y hora.</span></div>
    <div class="filters">
      <label class="field">QR<input id="f-movQ" value="${esc(F.movQ)}" placeholder="EQ-001"></label>
      <label class="field">Tipo<select id="f-movTipo">${tipos.map(t=>`<option value="${t}" ${F.movTipo===t?'selected':''}>${t||'Todos'}</option>`).join('')}</select></label>
      <label class="field">Desde<input type="date" id="f-movDesde" value="${F.movDesde}"></label>
      <label class="field">Hasta<input type="date" id="f-movHasta" value="${F.movHasta}"></label>
      <button class="btn btn-primary" id="f-movBtn">Filtrar</button>
      <button class="btn btn-light" id="movCsvBtn">${icon('download')} Exportar CSV</button>
    </div>
    <p class="muted small">Mostrando ${Math.min(80,list.length)} de ${list.length} movimientos.</p>
    <div class="table-wrap"><table><thead><tr><th>Fecha y hora</th><th>Equipo</th><th>Tipo</th><th>Usuario</th><th>Detalle</th></tr></thead><tbody>${rows||'<tr><td colspan="5"><div class="empty">Sin movimientos con esos filtros.</div></td></tr>'}</tbody></table></div>
  </div>`;
}

function viewAuditoria() {
  const enCurso = S.auditorias.find(a=>a.estado==='EN_CURSO');
  const activos = S.equipos.filter(e=>e.estado!=='DADO_DE_BAJA').length;
  let top = '';
  if (!enCurso) {
    top = `<div class="card"><h3>${icon('clipboard-check')} Iniciar auditoría por escaneo (RF10)</h3>
      <p class="muted">Reemplaza el conteo manual de 6–8 h (P6). Objetivo OE2: <strong>≤ 3 h</strong>. Escanee cada QR presente en el almacén; al cierre se calculan las diferencias contra el stock teórico.</p>
      ${canOperar() ? `<form id="auditStartForm" class="flex wrap" style="align-items:end"><label class="field" style="flex:1;min-width:260px">Nombre de la auditoría<input id="auditNombre" value="Auditoría ${new Date().toLocaleDateString('es-PE',{month:'long'})} — conteo por escaneo"></label><button class="btn btn-primary">Iniciar conteo ${icon('scan')}</button></form>`
      : '<p class="error-msg">Solo el Responsable inicia y cuenta la auditoría; el Administrador aprueba los ajustes.</p>'}</div>`;
  } else {
    const pct = Math.round(enCurso.conteos.length/activos*100);
    const ultimo = enCurso.conteos[enCurso.conteos.length-1];
    const sugeridos = S.equipos.filter(e=>e.estado!=='DADO_DE_BAJA' && !enCurso.conteos.includes(e.codigoQR)).slice(0,5);
    top = `<div class="card">
      <div class="flex space-between wrap"><h3>${icon('clipboard-check')} ${esc(enCurso.nombre)}</h3><span class="tag tag-rf">EN CURSO · inicio ${fmtDT(enCurso.fechaInicio)}</span></div>
      <div class="progress" style="margin:.7rem 0"><div style="width:${pct}%"></div></div>
      <p><strong>${enCurso.conteos.length}</strong> contados de ${activos} equipos activos (${pct}%). ${ultimo?`Último escaneo: <strong>${ultimo}</strong>`:''}</p>
      <div class="demo-chips"><span class="muted small">Demo — escanear completando:</span>${sugeridos.map(e=>`<button type="button" data-audit-scan="${e.codigoQR}">${equipoIcon(e)} ${e.codigoQR}</button>`).join('')}</div>
      <div class="flex wrap" style="margin-top:.9rem">
        <input id="auditScanInput" placeholder="EQ-001" style="text-transform:uppercase;padding:.6rem .8rem;border:1.5px solid var(--line);border-radius:10px;font-weight:800;flex:1;min-width:160px">
        <button class="btn btn-light" id="auditScanBtn">+ Contar escaneado</button>
        <button class="btn btn-amber" id="auditCameraBtn">${icon('camera')} Escanear QR</button>
        <button class="btn btn-primary" id="auditCloseBtn" ${canOperar()?'':'disabled'}>Cerrar auditoría y calcular diferencias</button>
      </div></div>`;
  }
  const historial = [...S.auditorias].reverse().map(a=>{
    if (a.estado==='EN_CURSO') return '';
    const r = a.resultado;
    const ajusteDe = qr => (a.ajustes||[]).find(x=>x.codigoQR===qr);
    const filas = r ? r.faltantes.slice(0,12).map(qr=>{
      const aj = ajusteDe(qr); const e = eqByQR(qr);
      return `<tr><td><strong>${qr}</strong> ${esc(tipoNombre(e?.tipoId))}</td><td>${esc(ultimoResponsable(qr))}</td>
      <td>${aj ? `<span class="estado ${aj.estado==='APROBADO'?'e-DADO_DE_BAJA':'e-PENDIENTE'}">${aj.estado}</span> <small class="muted">propuso ${esc(aj.propuestoPor)}${aj.aprobadoPor?' · aprobó '+esc(aj.aprobadoPor):''}</small>`
               : canOperar() ? (isAdmin() ? `<button class="btn btn-danger btn-sm" data-ajuste-aprobar="${a.id}|${qr}">Aprobar ajuste (baja)</button>` : `<button class="btn btn-light btn-sm" data-ajuste-proponer="${a.id}|${qr}">Proponer ajuste</button>`) : '<span class="muted small">—</span>'}</td></tr>`;
    }).join('') : '';
    return `<div class="card" style="margin-top:1rem">
      <div class="flex space-between wrap"><h3>${esc(a.nombre)}</h3><span class="muted small">Cerrada ${fmtDT(a.fechaCierre)} · duración ${a.duracionHoras} h · por ${esc(a.usuario)}</span></div>
      ${r ? `<div class="grid g4" style="margin:.8rem 0">
        ${kpiCard('Contados físicamente', r.contados, 'escaneados en almacén','scan')}
        ${kpiCard('Faltantes (revisar)', r.faltantes.length, 'no contados ni asignados','alert-triangle', r.faltantes.length?'bad':'')}
        ${kpiCard('Fuera justificado', r.fueraAsignados.length, 'asignados a instructores','users')}
        ${kpiCard('En mantenimiento', r.enMantenimiento.length, 'bloqueados por daño','wrench','amber')}
      </div>
      ${r.faltantes.length ? `<h4>Faltantes sin justificar — último responsable y ajuste (RF11)</h4><div class="table-wrap"><table><thead><tr><th>Equipo</th><th>Último responsable</th><th>Ajuste</th></tr></thead><tbody>${filas}</tbody></table></div>${r.faltantes.length>12?`<p class="muted small">…y ${r.faltantes.length-12} más (use el historial por QR).</p>`:''}`
      : '<div class="alert-box alert-ok">' + icon('check-circle') + '<span>Auditoría cuadrada: sin faltantes injustificados.</span></div>'}` : '<p class="muted">Auditoría histórica de referencia (conteo manual).</p>'}
    </div>`;
  }).join('');
  return top + historial;
}

function viewAlertas() {
  const alertas = computeAlertas();
  const cards = alertas.length ? alertas.map(a=>`<div class="card" style="border-left:6px solid ${a.nivel==='danger'?'var(--red)':'var(--amber-dark)'}">
    <div class="flex space-between"><h3>${icon(a.icono)} ${esc(a.titulo)}</h3><button class="btn btn-light btn-sm" data-goto="${a.target}">Ir →</button></div><p class="muted" style="margin:.2rem 0">${esc(a.detalle)}</p></div>`).join('')
    : '<div class="card empty"><span class="big">' + icon('check-circle') + '</span><h3>Sin alertas activas</h3><p>Stock mínimo, devoluciones y daños bajo control (RF12).</p></div>';
  return `<div class="sec-head"><div><h3>${alertas.length} alerta(s) activa(s)</h3><p class="muted">Generadas automáticamente (RF12): stock bajo el mínimo, devoluciones vencidas y daños abiertos. En producción también se envían por correo (SMTP).</p></div>
  <button class="btn btn-light" id="alertMailBtn">${icon('mail')} Enviar resumen por correo (simulado)</button></div>
  <div class="grid g2">${cards}</div>`;
}

function viewReportes() {
  const bajasList = S.equipos.filter(e=>e.estado==='DADO_DE_BAJA');
  const costoPerdidas = bajasList.reduce((s,e)=>s + (tipoById(e.tipoId)?.precioReferencial||0), 0);
  const movs = S.movimientos.length;
  const traz = movs ? Math.round(S.movimientos.filter(m=>m.usuario&&m.fecha).length/movs*100) : 100;
  const bajasRows = bajasList.map(e=>`<tr><td><strong>${e.codigoQR}</strong></td><td>${esc(tipoNombre(e.tipoId))}</td><td>${esc(e.marca)}</td><td>${money(tipoById(e.tipoId)?.precioReferencial)}</td><td class="muted">${esc(ultimoResponsable(e.codigoQR))}</td></tr>`).join('');
  const trazRows = [
    ['RF01','Usuarios y roles','Login + vista Usuarios','POST /auth/login · /usuarios'],
    ['RF02','Catálogo y QR','Equipos y QR','GET/POST /equipos'],
    ['RF03','Tipos y stock mínimo','Inventario (tarjetas por tipo)','PATCH /tipos-equipo/{id}'],
    ['RF04','Solicitud de equipos','Solicitudes','POST /solicitudes'],
    ['RF05','Asignación por escaneo','Asignaciones','POST /asignaciones'],
    ['RF06','Devolución','Devoluciones','POST /asignaciones/{id}/devolucion'],
    ['RF07','Daños y bajas','Daños y bajas','POST /equipos/{qr}/danos'],
    ['RF08','Historial inmutable','Historial','GET /movimientos'],
    ['RF09','Inventario en tiempo real','Inventario','GET /inventario'],
    ['RF10','Auditoría por escaneo','Auditoría','POST /auditorias · /conteos · /cierre'],
    ['RF11','Ajustes aprobados','Auditoría (solo Admin aprueba)','PATCH /auditorias/{id}/ajustes/{ajusteId}'],
    ['RF12','Alertas','Alertas','GET /alertas'],
    ['RF13','Reportes y KPI','Esta vista','GET /reportes/perdidas'],
    ['RF14','Sin conexión','Toggle lateral + cola ID','Idempotency-Key'],
  ].map(r=>`<tr><td><span class="tag tag-rf">${r[0]}</span></td><td>${r[1]}</td><td>${r[2]}</td><td><code>/api/v1${r[3].includes('/') ? r[3].slice(r[3].indexOf('/')) : r[3]}</code><br><small class="muted">${esc(r[3])}</small></td></tr>`).join('');
  return `
  <div class="grid g4">
    ${kpiCard('OE1 · Equipos extraviados/baja', bajasList.length, 'meta: −90% a 12 meses','','bad')}
    ${kpiCard('Costo referencial de pérdidas', money(costoPerdidas), 'a precio de reposición por tipo','banknote','amber')}
    ${kpiCard('OE3 · Trazabilidad', traz+'%', `${movs} movimientos registrados`,'history')}
    ${kpiCard('OE4 · Dañados reasignados', '0', 'bloqueo automático PA1','shield')}
  </div>
  <div class="card" style="margin-top:1rem">
    <div class="flex space-between wrap"><h3>${icon('trending-down')} Pérdidas y bajas</h3>
    <span class="flex"><button class="btn btn-light btn-sm" id="repCsvBtn">${icon('download')} Movimientos CSV</button>
    <button class="btn btn-light btn-sm" id="repJsonBtn">${icon('download')} Pérdidas JSON</button>
    <button class="btn btn-primary btn-sm" id="repPrintBtn">${icon('printer')} Imprimir / PDF</button></span></div>
    <div class="table-wrap" style="border:0"><table><thead><tr><th>QR</th><th>Tipo</th><th>Marca</th><th>Reposición ref.</th><th>Último responsable</th></tr></thead><tbody>${bajasRows||'<tr><td colspan="5"><div class="empty">Sin bajas registradas.</div></td></tr>'}</tbody></table></div>
  </div>
  <div class="card" style="margin-top:1rem"><h3>Matriz de trazabilidad RF → vista → endpoint (Tabla 8 del informe)</h3>
    <div class="table-wrap" style="border:0"><table><thead><tr><th>RF</th><th>Requerimiento</th><th>Vista del prototipo</th><th>Recurso REST /api/v1</th></tr></thead><tbody>${trazRows}</tbody></table></div></div>`;
}

function viewUsuarios() {
  if (!isAdmin()) return `<div class="card" style="text-align:center;padding:2rem"><div style="font-size:2.2rem">${icon('lock')}</div><h3>Acceso restringido (HTTP 403)</h3><p class="muted">La gestión de usuarios y roles (RF01) es exclusiva del Administrador. Tu rol actual: <strong>${esc(me()?.rol||'—')}</strong>.</p></div>`;
  const rows = S.users.map(u=>`<tr><td><div class="flex"><span class="avatar ${u.rol==='Administrador'?'a-admin':u.rol==='Responsable'?'a-resp':'a-inst'}">${esc(u.nombre.split(' ').map(x=>x[0]).slice(0,2).join(''))}</span><span><strong>${esc(u.nombre)}</strong><br><small class="muted">${esc(u.email)}</small></span></div></td><td>${u.rol==='Administrador'?'<span class="pill pill-admin">ADMINISTRADOR</span>':u.rol==='Responsable'?'<span class="pill pill-resp">RESPONSABLE</span>':'<span class="pill pill-inst">INSTRUCTOR</span>'}</td><td class="muted">bcrypt + JWT 15 min (simulado)</td></tr>`).join('');
  return `<div class="grid g2" style="grid-template-columns:1.1fr .9fr;align-items:start">
  <div class="card"><h3>Usuarios del sistema</h3><div class="table-wrap" style="border:0"><table><thead><tr><th>Usuario</th><th>Rol (RBAC)</th><th>Seguridad</th></tr></thead><tbody>${rows}</tbody></table></div></div>
  <div class="card"><h3>${icon('user-plus')} Nuevo usuario</h3><form id="userForm">
    <label class="field">Nombre completo<input id="uNombre" required></label>
    <label class="field">Correo<input id="uEmail" type="email" required placeholder="nombre@siex.pe"></label>
    <label class="field">Contraseña temporal<input id="uPass" required minlength="6" value="inst123"></label>
    <label class="field">Rol<select id="uRol"><option>Instructor</option><option>Responsable</option><option>Administrador</option></select></label>
    <button class="btn btn-primary btn-block">Crear usuario</button>
  </form></div></div>`;
}

/* ---------------- Render principal ---------------- */
function render() {
  if (!me()) return;
  const [title, sub] = VIEW_META[view] || VIEW_META.dashboard;
  $('#viewTitle').textContent = title;
  $('#viewSub').textContent = sub;
  $$('#sideNav button[data-view]').forEach(b=>b.classList.toggle('active', b.dataset.view===view));
  const V = { dashboard:viewDashboard, inventario:viewInventario, equipos:viewEquipos, solicitudes:viewSolicitudes,
    asignaciones:viewAsignaciones, devoluciones:viewDevoluciones, danos:viewDanos, movimientos:viewMovimientos,
    auditoria:viewAuditoria, alertas:viewAlertas, reportes:viewReportes, usuarios:viewUsuarios };
  $('#content').innerHTML = (V[view] || viewDashboard)();
  bindView();
  bindCommon();
  updateChrome();
}
function updateChrome() {
  if (!me()) return;
  const u = me();
  $('#sideUser').innerHTML = `<span class="avatar ${u.rol==='Administrador'?'a-admin':u.rol==='Responsable'?'a-resp':'a-inst'}">${esc(u.nombre.split(' ').map(x=>x[0]).slice(0,2).join(''))}</span><span><strong>${esc(u.nombre)}</strong><small>${esc(u.rol)} · ${esc(u.email)}</small></span>`;
  const badge = (k, n) => { const el = $(`[data-badge="${k}"]`); if (el){ el.textContent=n; el.classList.toggle('show', n>0); } };
  badge('danos', S.danos.filter(d=>d.estado==='ABIERTO').length);
  badge('alertas', computeAlertas().length);
  badge('asignaciones', S.asignaciones.filter(a=>a.estado==='ACTIVA').length);
  const off = $('#offlineToggle'); if (off) off.checked = !!S.offline;
  const conn = $('#connStatus');
  conn.className = 'conn' + (S.offline ? ' off' : '');
  conn.textContent = S.offline ? ` Sin conexión · cola: ${S.queue.length}` : ' En línea';
  const sync = $('#syncBtn');
  sync.hidden = !S.queue.length; // visible en cola, antes y después de reconectar
  $('#queueCount').textContent = S.queue.length ? `(${S.queue.length})` : '';
  const usrBtn = $('[data-role="Administrador"]'); if (usrBtn) usrBtn.hidden = !isAdmin();
}
function goto(v){ view = v; render(); window.scrollTo({top:0, behavior:'smooth'}); }

/* ---------------- Detalle de equipo + etiqueta QR ---------------- */
function equipoDetailModal(qr) {
  const e = eqByQR(qr);
  if (!e) { toast(`HTTP 404 · Código QR ${esc(qr)} no existe.`, 'err'); return; }
  const hist = [...S.movimientos].reverse().filter(m=>m.codigoQR===qr).slice(0,10)
    .map(m=>`<div class="timeline-item"><strong>${m.tipo}</strong> · ${fmtDT(m.fecha)}<br><span class="muted">${esc(m.detalle)} — ${esc(m.usuario)}</span></div>`).join('');
  const dano = S.danos.find(d=>d.codigoQR===qr && d.estado==='ABIERTO');
  openModal(`${modalHead(`${equipoIcon(e)} ${e.codigoQR} · ${esc(tipoNombre(e.tipoId))}`)}
    <div class="grid g2">
      <div style="text-align:center"><canvas id="qrCanvas" class="qr-canvas" width="250" height="250"></canvas><p class="muted small">Etiqueta QR del ítem (RF02)</p></div>
      <div>
        <p>${estadoPill(e.estado)}</p>
        <table><tbody>
          <tr><td class="muted">Marca</td><td><strong>${esc(e.marca)}</strong></td></tr>
          <tr><td class="muted">N.º de serie</td><td>${esc(e.serie)}</td></tr>
          <tr><td class="muted">Fecha de compra</td><td>${fmtD(e.fechaCompra)}</td></tr>
          <tr><td class="muted">Ubicación</td><td>${esc(e.ubicacion||'—')}</td></tr>
          <tr><td class="muted">Último responsable</td><td>${esc(ultimoResponsable(qr))}</td></tr>
        </tbody></table>
        ${dano?`<div class="alert-box alert-danger" style="margin-top:.7rem">${icon('alert-triangle')}<span><strong>Daño abierto:</strong> ${esc(dano.descripcion)}</span></div>`:''}
        <div class="flex wrap" style="margin-top:.8rem">
          <button class="btn btn-light btn-sm" id="labelPrintBtn">${icon('tag')} Imprimir etiqueta</button>
          ${canOperar() && e.estado==='DISPONIBLE' ? `<button class="btn btn-primary btn-sm" id="detailAssignBtn">Asignar este equipo</button>` : ''}
        </div>
      </div>
    </div>
    <h4 style="margin:1.1rem 0 .5rem">Historial del equipo (RF08)</h4>
    <div class="timeline">${hist || '<p class="muted">Sin movimientos registrados.</p>'}</div>`, true);
  drawQR($('#qrCanvas'), qr);
  $('#labelPrintBtn')?.addEventListener('click', ()=>window.print());
  $('#detailAssignBtn')?.addEventListener('click', ()=>{ closeModal(); scanned=[qr]; goto('asignaciones'); });
}
function equipoLabelModal(qr) {
  const e = eqByQR(qr); if (!e) return;
  openModal(`${modalHead(icon('tag') + ' Etiqueta QR — lista para imprimir')}
    <div class="label-print" style="border:2px dashed var(--green-700);border-radius:14px;padding:1.4rem;margin-top:.6rem">
      <canvas id="qrCanvas2" class="qr-canvas" width="220" height="220"></canvas>
      <div class="qr-big">${e.codigoQR}</div>
      <p style="margin:.2rem 0"><strong>${esc(tipoNombre(e.tipoId))} · ${esc(e.marca)}</strong></p>
      <p class="muted small" style="margin:.1rem 0">Serie ${esc(e.serie)} · San Ignacio Extremo</p>
    </div>
    <button class="btn btn-primary btn-block" style="margin-top:1rem" onclick="window.print()">${icon('printer')} Imprimir etiqueta</button>`);
  drawQR($('#qrCanvas2'), qr);
}
function nuevoEquipoModal() {
  if (!PERMISOS.equipos()) { toast('HTTP 403 · Solo Responsable o Administrador registra equipos (RF02).', 'err'); return; }
  openModal(`${modalHead(icon('qr') + ' Registrar equipo en el catálogo (RF02)')}
    <form id="newEqForm">
      <label class="field">Tipo de equipo<select id="neTipo">${S.tipos.map(t=>`<option value="${t.id}">${esc(t.nombre)}</option>`).join('')}</select></label>
      <label class="field">Marca / modelo<input id="neMarca" required placeholder="Ej. Petzl Adjama"></label>
      <div class="grid g2">
        <label class="field">N.º de serie (opcional)<input id="neSerie" placeholder="SER-…"></label>
        <label class="field">Fecha de compra<input id="neFecha" type="date" value="${new Date().toISOString().slice(0,10)}"></label>
      </div>
      <label class="field">Ubicación en almacén<input id="neUbic" value="Almacén A · Estante 1"></label>
      <p class="muted small">Se generará el siguiente código QR libre (<strong>EQ-${String(S.seq.equipo).padStart(3,'0')}</strong>) y se registrará el movimiento ENTRADA.</p>
      <button class="btn btn-primary btn-block">Registrar y generar QR</button>
    </form>`);
  $('#newEqForm').addEventListener('submit', ev=>{
    ev.preventDefault();
    try {
      const r = dispatch('equipoNuevo', { tipoId:Number($('#neTipo').value), marca:$('#neMarca').value.trim(), serie:$('#neSerie').value.trim(), fechaCompra:new Date($('#neFecha').value||Date.now()).toISOString(), ubicacion:$('#neUbic').value.trim() }, 'Registro de equipo');
      if (!r.queued) { toast(` Equipo ${r.equipo.codigoQR} registrado con código QR único.`); closeModal(); equipoLabelModal(r.equipo.codigoQR); }
      else closeModal();
      render();
    } catch(e) {}
  });
}

/* ---------------- Escáner QR (cámara real si está disponible) ---------------- */
function stopScan() {
  if (scanTimer) clearInterval(scanTimer);
  scanStream?.getTracks?.().forEach(t=>t.stop());
  scanStream = null; scanTimer = null;
}
async function openScanner(cb) {
  scanCallback = cb;
  const m = $('#scanModal'); m.hidden = false;
  $('#scanInput').value = '';
  const demo = [eqByQR('EQ-001'), eqByQR('EQ-015'), S.equipos.find(e=>e.estado==='ASIGNADO'), S.equipos.find(e=>e.estado==='DISPONIBLE' && e.codigoQR!=='EQ-001')].filter(Boolean);
  $('#scanDemoChips').innerHTML = '<span class="muted small">Demo:</span>' + demo.map(e=>`<button type="button" data-scan-demo="${e.codigoQR}">${equipoIcon(e)} ${e.codigoQR}</button>`).join('') + '<button type="button" data-scan-demo="EQ-999"> EQ-999 (inexistente)</button>';
  $$('#scanDemoChips [data-scan-demo]').forEach(b=>b.addEventListener('click', ()=>submitScan(b.dataset.scanDemo)));
  const video = $('#scanVideo'), msg = $('#scanMsg');
  video.hidden = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('sin cámara');
    scanStream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:'environment' } });
    video.srcObject = scanStream; video.hidden = false; await video.play();
    if ('BarcodeDetector' in window) {
      const det = new BarcodeDetector({ formats:['qr_code'] });
      msg.textContent = ' Cámara activa: apunte al QR…';
      scanTimer = setInterval(async()=>{
        try { const codes = await det.detect(video); if (codes.length) submitScan(codes[0].rawValue); } catch(e){}
      }, 400);
    } else msg.textContent = ' Cámara activa (este navegador no decodifica QR: ingrese el código manualmente).';
  } catch(e) {
    msg.textContent = ' Cámara no disponible o sin permiso: ingrese el código manualmente o use un botón de demo.';
  }
  setTimeout(()=>$('#scanInput').focus(), 60);
}
function closeScanner(){ stopScan(); $('#scanModal').hidden = true; scanCallback = null; }
function submitScan(code) {
  const qr = String(code||'').trim().toUpperCase();
  if (!qr) return;
  const cb = scanCallback; closeScanner();
  if (cb) cb(qr); else equipoDetailModal(qr);
}

/* ---------------- Enlaces comunes ---------------- */
function bindCommon() {
  $$('#content [data-goto]').forEach(b=>b.addEventListener('click', ()=>goto(b.dataset.goto)));
  $$('#content [data-eq-detail]').forEach(b=>b.addEventListener('click', ()=>equipoDetailModal(b.dataset.eqDetail)));
  $$('#content [data-eq-label]').forEach(b=>b.addEventListener('click', ()=>equipoLabelModal(b.dataset.eqLabel)));
  $$('#content [data-page]').forEach(b=>b.addEventListener('click', ()=>{
    const key = view==='inventario' ? 'invPage' : 'eqPage';
    F[key] = Math.max(1, (F[key]||1) + (b.dataset.page==='next' ? 1 : -1)); render();
  }));
}

/* ---------------- Bindings por vista ---------------- */
function bindView() {
  const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };

  /* Inventario */
  on('#f-invBtn','click', ()=>{ F.invQ=$('#f-invQ').value; F.invTipo=$('#f-invTipo').value; F.invEstado=$('#f-invEstado').value; F.invPage=1; render(); });
  $$('#content [data-stockmin]').forEach(b=>b.addEventListener('click', ()=>{
    const id = b.dataset.stockmin;
    try { dispatch('stockMinimo', { tipoId:Number(id), stockMinimo:Number($('#stockmin-'+id).value) }, 'Stock mínimo'); toast(` Stock mínimo de ${tipoNombre(id)} actualizado.`); render(); } catch(e){}
  }));

  /* Equipos */
  on('#f-eqBtn','click', ()=>{ F.eqQ=$('#f-eqQ').value; F.eqTipo=$('#f-eqTipo').value; F.eqEstado=$('#f-eqEstado').value; F.eqPage=1; render(); });
  on('#newEqBtn','click', nuevoEquipoModal);

  /* Solicitudes */
  on('#solAddLine','click', ()=>{
    const div = document.createElement('div');
    div.className = 'flex sol-line'; div.style.cssText = 'align-items:end;margin-bottom:.5rem';
    div.innerHTML = `<label class="field" style="flex:1">Tipo de equipo<select class="sol-tipo">${S.tipos.map(t=>`<option value="${t.id}">${esc(t.nombre)}</option>`).join('')}</select></label>
      <label class="field">Cantidad<input type="number" class="sol-cant" value="3" min="1" style="width:100px"></label>
      <button type="button" class="btn btn-light btn-sm" onclick="this.closest('.sol-line').remove()"></button>`;
    $('#solLines').appendChild(div);
  });
  on('#solForm','submit', ev=>{
    ev.preventDefault();
    const instId = me()?.rol==='Instructor' ? me().id : Number($('#solInstructor').value);
    const inst = S.users.find(u=>u.id===instId);
    const detalles = $$('.sol-line').map(l=>({ tipoId:Number($('.sol-tipo',l).value), cantidad:Math.max(1, Number($('.sol-cant',l).value)||1) }));
    try { const r = dispatch('solicitud', { instructorId:instId, instructorNombre:inst?.nombre, actividad:$('#solActividad').value, detalles }, 'Solicitud de equipos');
      if (!r.queued) toast(' Solicitud registrada (RF04). El Responsable la atiende escaneando los equipos.'); render(); } catch(e){}
  });
  $$('#content [data-atender]').forEach(b=>b.addEventListener('click', ()=>{ prefillSolicitud = Number(b.dataset.atender); scanned=[]; goto('asignaciones'); }));

  /* Asignaciones */
  const addQr = qr => {
    qr = String(qr||'').trim().toUpperCase(); if (!qr) return;
    if (!scanned.includes(qr)) scanned.push(qr);
    $('#scannedList').innerHTML = scanned.map(scannedChip).join('');
    bindUnscan(); $('#asigScanInput').value='';
  };
  const bindUnscan = () => $$('#content [data-unscan]').forEach(b=>b.addEventListener('click', ()=>{ scanned = scanned.filter(q=>q!==b.dataset.unscan); render(); }));
  bindUnscan();
  $$('#content [data-addqr]').forEach(b=>b.addEventListener('click', ()=>addQr(b.dataset.addqr)));
  on('#asigAddQr','click', ()=>addQr($('#asigScanInput').value));
  on('#asigScanInput','keydown', e=>{ if (e.key==='Enter'){ e.preventDefault(); addQr(e.target.value); } });
  on('#asigCamera','click', ()=>openScanner(addQr));
  on('#asigForm','submit', ev=>{
    ev.preventDefault();
    const instSel = S.users.find(u=>u.id===Number($('#asigInstructor').value));
    const solId = $('#asigSolicitud').value ? Number($('#asigSolicitud').value) : null;
    const payload = { solicitudId:solId, instructorId:instSel.id, instructorNombre:instSel.nombre, actividad:$('#asigActividad').value,
      fechaLimite: $('#asigLimite').value ? new Date($('#asigLimite').value).toISOString() : null, codigosQR:[...scanned] };
    try { const r = dispatch('asignacion', payload, 'Asignación de equipos');
      if (!r.queued) { toast(` Asignación #${r.asignacion.id} confirmada: ${payload.codigosQR.length} equipo(s) → ${instSel.nombre}. Movimiento SALIDA registrado.`); scanned=[]; prefillSolicitud=null; }
      render(); } catch(e){ render(); }
  });

  /* Devoluciones */
  $$('#content [data-devolver]').forEach(b=>b.addEventListener('click', ()=>{
    const a = S.asignaciones.find(x=>x.id===Number(b.dataset.devolver));
    const retornos = {}; a.detalles.filter(d=>!d.fechaDevolucion).forEach(d=>{ retornos[d.codigoQR] = $('#dev-'+CSS.escape(d.codigoQR)).value; });
    try { const r = dispatch('devolucion', { asignacionId:a.id, instructorNombre:a.instructorNombre, retornos }, 'Devolución');
      if (!r.queued) toast(' Devolución registrada. Equipos buenos → DISPONIBLE; con daño → bloqueados en mantenimiento.');
      render(); } catch(e){}
  }));

  /* Daños */
  on('#danoQR','input', e=>{
    const qr = e.target.value.trim().toUpperCase(); const box = $('#danoLookup'); if (!box) return;
    const eq = eqByQR(qr);
    box.innerHTML = qr ? (eq ? `${equipoIcon(eq)} <strong>${qr}</strong> · ${esc(tipoNombre(eq.tipoId))} · ${esc(eq.marca)} · ${estadoPill(eq.estado)}` : `<span class="error-msg">QR ${esc(qr)} no existe (HTTP 404).</span>`) : 'Al escribir el QR se verifica el equipo.';
  });
  on('#danoFoto','change', e=>{
    const file = e.target.files?.[0]; danoFotoTemp = null;
    if (!file) return;
    const rd = new FileReader();
    rd.onload = ()=>{ danoFotoTemp = rd.result; const img = $('#danoFotoPrev'); img.src = danoFotoTemp; img.hidden = false; };
    rd.readAsDataURL(file);
  });
  on('#danoForm','submit', ev=>{
    ev.preventDefault();
    try { const r = dispatch('dano', { codigoQR:$('#danoQR').value.trim().toUpperCase(), descripcion:$('#danoDesc').value.trim(), severidad:$('#danoSev').value, foto:danoFotoTemp }, 'Reporte de daño');
      if (!r.queued) { toast(' Daño reportado: el equipo quedó EN MANTENIMIENTO y bloqueado (PA1/OE4).'); danoFotoTemp=null; }
      render(); } catch(e){}
  });
  $$('#content [data-resolver]').forEach(b=>b.addEventListener('click', ()=>{
    try { dispatch('resolverDano', { danoId:Number(b.dataset.resolver), resolucion:'Reparado e inspeccionado por Responsable' }, 'Resolución de daño'); toast(' Daño resuelto: el equipo vuelve a DISPONIBLE.'); render(); } catch(e){}
  }));
  $$('#content [data-baja]').forEach(b=>b.addEventListener('click', ()=>{
    const d = S.danos.find(x=>x.id===Number(b.dataset.baja));
    openModal(`${modalHead('Dar de baja el equipo')}
      <p>¿Confirmas la baja de <strong>${d.codigoQR}</strong>? Esta acción la aprueba el Administrador y registra el movimiento BAJA (RF07).</p>
      <label class="field">Motivo<input id="bajaMotivo" value="Daño irreparable · baja aprobada"></label>
      <div class="flex"><button class="btn btn-light" data-close style="flex:1">Cancelar</button><button class="btn btn-danger" id="bajaOk" style="flex:1">Sí, dar de baja</button></div>`);
    $('#bajaOk').addEventListener('click', ()=>{
      try { dispatch('bajaEquipo', { danoId:d.id, codigoQR:d.codigoQR, motivo:$('#bajaMotivo').value }, 'Baja de equipo'); toast(`Equipo ${d.codigoQR} dado de baja.`); } catch(e){}
      closeModal(); render();
    });
    $$('#modalRoot [data-close]').forEach(x=>x.addEventListener('click', closeModal));
  }));

  /* Movimientos */
  on('#f-movBtn','click', ()=>{ F.movQ=$('#f-movQ').value; F.movTipo=$('#f-movTipo').value; F.movDesde=$('#f-movDesde').value; F.movHasta=$('#f-movHasta').value; render(); });
  on('#movCsvBtn','click', exportMovCsv);

  /* Auditoría */
  on('#auditStartForm','submit', ev=>{
    ev.preventDefault();
    S.auditorias.unshift({ id:S.seq.auditoria++, nombre:$('#auditNombre').value.trim(), fechaInicio:new Date().toISOString(), fechaCierre:null, estado:'EN_CURSO', conteos:[], ajustes:[], duracionHoras:null, usuario:me().nombre, resultado:null });
    save(); toast(' Auditoría iniciada. Escanee cada equipo presente en el almacén.'); render();
  });
  const contar = qr => {
    qr = String(qr||'').trim().toUpperCase(); if (!qr) return;
    const a = S.auditorias.find(x=>x.estado==='EN_CURSO'); if (!a) return;
    if (a.conteos.includes(qr)) { toast(` ${qr} ya fue contado en esta auditoría.`); return; }
    try { dispatch('conteo', { codigoQR:qr }, 'Conteo de auditoría'); } catch(e){}
    render();
  };
  $$('#content [data-audit-scan]').forEach(b=>b.addEventListener('click', ()=>contar(b.dataset.auditScan)));
  on('#auditScanBtn','click', ()=>contar($('#auditScanInput').value));
  on('#auditCameraBtn','click', ()=>openScanner(contar));
  on('#auditCloseBtn','click', ()=>{
    const a = S.auditorias.find(x=>x.estado==='EN_CURSO');
    const activos = S.equipos.filter(e=>e.estado!=='DADO_DE_BAJA').length;
    const doClose = () => {
      try { const r = dispatch('cierreAuditoria', {}, 'Cierre de auditoría');
        if (!r.queued) toast(` Auditoría cerrada: ${r.resultado.contados} contados · ${r.resultado.faltantes.length} faltantes por revisar (RF11).`);
        closeModal(); render(); } catch(e){}
    };
    if (a && a.conteos.length < activos * 0.9) {
      openModal(`${modalHead('Cerrar auditoría con conteo parcial')}
        <p>Solo se han escaneado <strong>${a.conteos.length} de ${activos}</strong> equipos activos. Al cerrar, los no escaneados ni asignados aparecerán como <strong>faltantes</strong> para revisión y ajuste (RF10/RF11).</p>
        <p class="muted">En la demostración es normal cerrar con pocos escaneos; en operación real se cuenta la totalidad del almacén.</p>
        <div class="flex"><button class="btn btn-light" data-close style="flex:1">Seguir contando</button><button class="btn btn-primary" id="auditCloseOk" style="flex:1">Cerrar y calcular diferencias</button></div>`);
      $('#auditCloseOk').addEventListener('click', doClose);
      $$('#modalRoot [data-close]').forEach(x=>x.addEventListener('click', closeModal));
    } else doClose();
  });
  $$('#content [data-ajuste-proponer], #content [data-ajuste-aprobar]').forEach(b=>b.addEventListener('click', ()=>{
    const aprobar = b.hasAttribute('data-ajuste-aprobar');
    const [audId, qr] = (b.dataset.ajusteAprobar || b.dataset.ajusteProponer).split('|');
    try { dispatch('ajuste', { auditoriaId:Number(audId), codigoQR:qr, aprobar }, aprobar ? 'Aprobación de ajuste' : 'Propuesta de ajuste');
      toast(aprobar ? ` Ajuste aprobado: ${qr} marcado como extraviado/baja.` : ' Ajuste propuesto. El Administrador debe aprobarlo (separación de funciones).');
      render(); } catch(e){}
  }));

  /* Alertas */
  on('#alertMailBtn','click', ()=>toast(' Resumen de alertas enviado por SMTP (simulado) al Responsable y al Administrador — RF12.'));

  /* Reportes */
  on('#repPrintBtn','click', ()=>window.print());
  on('#repCsvBtn','click', exportMovCsv);
  on('#repJsonBtn','click', ()=>{
    const data = S.equipos.filter(e=>e.estado==='DADO_DE_BAJA').map(e=>({ codigoQR:e.codigoQR, tipo:tipoNombre(e.tipoId), marca:e.marca, reposicionReferencial:tipoById(e.tipoId)?.precioReferencial, ultimoResponsable:ultimoResponsable(e.codigoQR) }));
    download('siex-perdidas.json', JSON.stringify(data, null, 2), 'application/json');
    toast(' pérdidas.json descargado (RF13).');
  });

  /* Usuarios */
  on('#userForm','submit', ev=>{
    ev.preventDefault();
    try { dispatch('usuarioNuevo', { nombre:$('#uNombre').value.trim(), email:$('#uEmail').value.trim(), password:$('#uPass').value, rol:$('#uRol').value }, 'Creación de usuario');
      toast(' Usuario creado. Ya puede iniciar sesión.'); render(); } catch(e){}
  });
}
function exportMovCsv() {
  const csv = 'fecha,codigoQR,tipo,usuario,detalle\n' + S.movimientos.map(m=>[m.fecha,m.codigoQR,m.tipo,`"${m.usuario}"`,`"${String(m.detalle).replaceAll('"','""')}"`].join(',')).join('\n');
  download('siex-movimientos.csv', csv);
  toast(' Movimientos exportados a CSV (RF08/RF13).');
}

/* ---------------- Autenticación (RF01 · RNF01 simulado) ---------------- */
function fakeJWT(u) {
  const b64 = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replaceAll('=','').replaceAll('+','-').replaceAll('/','_');
  const payload = { sub:u.id, rol:u.rol, exp:Math.floor(Date.now()/1000)+15*60 };
  return `${b64({alg:'HS256',typ:'JWT'})}.${b64(payload)}.demo-signature`;
}
function doLogin(email, password) {
  const u = S.users.find(x=>x.email.toLowerCase()===String(email).trim().toLowerCase() && x.password===password);
  if (!u) { const e=$('#loginError'); e.hidden=false; e.textContent=' HTTP 401 · Credenciales inválidas. Verifique correo y contraseña.'; return false; }
  session = { userId:u.id, token:fakeJWT(u), loginAt:new Date().toISOString() };
  localStorage.setItem(LS_SESSION, JSON.stringify(session));
  enterApp();
  toast(` Bienvenido, <strong>${esc(u.nombre)}</strong> (${esc(u.rol)}). Token JWT emitido (15 min).`);
  return true;
}
function enterApp() {
  $('#loginScreen').hidden = true; $('#app').hidden = false;
  scanned = []; render();
}
function logout() {
  session = null; localStorage.removeItem(LS_SESSION); stopScan();
  $('#app').hidden = true; $('#loginScreen').hidden = false;
}

/* ---------------- Eventos globales ---------------- */
$('#loginForm').addEventListener('submit', e=>{ e.preventDefault(); doLogin($('#loginEmail').value, $('#loginPass').value); });
$$('[data-login]').forEach(b=>b.addEventListener('click', ()=>{ const [em,pw] = b.dataset.login.split('|'); $('#loginEmail').value=em; $('#loginPass').value=pw; doLogin(em,pw); }));
$$('#sideNav button[data-view]').forEach(b=>b.addEventListener('click', ()=>goto(b.dataset.view)));
$('#logoutBtn').addEventListener('click', logout);
$('#quickScanBtn').addEventListener('click', ()=>openScanner(qr=>equipoDetailModal(qr)));
$('#quickNewBtn').addEventListener('click', nuevoEquipoModal);
$('#offlineToggle').addEventListener('change', e=>{
  S.offline = e.target.checked; save(); updateChrome();
  toast(S.offline ? ' Modo sin conexión activado (RF14/RNF06): las operaciones se guardarán en cola local.' : ' Conexión restaurada.', S.offline?'warn':'');
  if (!S.offline && S.queue.length) toast(`Hay ${S.queue.length} operación(es) en cola: pulse “Sincronizar cola”.`, 'warn');
});
$('#syncBtn').addEventListener('click', syncQueue);
$('#resetBtn').addEventListener('click', ()=>{
  openModal(`${modalHead(icon('rotate-ccw') + ' Restablecer datos de demostración')}
    <p>Se regenerarán los <strong>420 equipos</strong>, usuarios, asignaciones y movimientos semilla del informe. Se perderán los cambios actuales.</p>
    <div class="flex"><button class="btn btn-light" data-close style="flex:1">Cancelar</button><button class="btn btn-danger" id="resetOk" style="flex:1">Sí, restablecer</button></div>`);
  $('#resetOk').addEventListener('click', ()=>{ S = seed(); save(); scanned=[]; prefillSolicitud=null; closeModal(); render(); toast(' Datos demo restablecidos (420 equipos).'); });
  $$('#modalRoot [data-close]').forEach(x=>x.addEventListener('click', closeModal));
});
$('#scanForm').addEventListener('submit', e=>{ e.preventDefault(); submitScan($('#scanInput').value); });
$$('[data-close-scan]').forEach(b=>b.addEventListener('click', closeScanner));
$('#scanModal').addEventListener('click', e=>{ if (e.target.id==='scanModal') closeScanner(); });
document.addEventListener('keydown', e=>{ if (e.key==='Escape'){ closeScanner(); closeModal(); } });

/* PWA: registrar service worker si el navegador lo permite */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});

/* Arranque: hidratar iconos estáticos del shell + sesión */
$$('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
if (session && me()) enterApp();
