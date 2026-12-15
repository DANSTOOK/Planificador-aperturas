/* ==========================================================================
   Aperturas · Check list por plataforma
   Tienda (raíz) → plataformas → pasos del check list.
   Todo se guarda en el navegador (IndexedDB). Para compartir entre
   plataformas se exporta un respaldo y se combina en la otra computadora.
   ========================================================================== */
'use strict';

/* ---------- Utilidades ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => toISO(new Date());
const parseISO = iso => { if (!iso) return null; const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
const daysFrom = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5); // b − a
const fmtDate = (iso, o = { day: 'numeric', month: 'short', year: 'numeric' }) => iso ? parseISO(iso).toLocaleDateString('es-MX', o) : '—';
const fmtShort = iso => fmtDate(iso, { day: 'numeric', month: 'short' });
const fmtDateTime = ts => { const d = new Date(ts); return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }); };
const rel = ts => { const s = (Date.now() - ts) / 1000; if (s < 60) return 'hace un momento'; if (s < 3600) return `hace ${Math.floor(s / 60)} min`; if (s < 86400) return `hace ${Math.floor(s / 3600)} h`; if (s < 604800) return `hace ${Math.floor(s / 86400)} d`; return fmtDateTime(ts); };
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const trunc = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
const safeColor = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#137b5f';
const Pref = {
  get(k, f = '') { try { return localStorage.getItem(k) ?? f; } catch { return f; } },
  set(k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* sin almacenamiento */ } },
};

const STATUS = {
  pendiente: { label: 'Pendiente', hint: 'Aún no se empieza' },
  proceso: { label: 'En proceso', hint: 'Ya se está trabajando' },
  bloqueado: { label: 'Bloqueado', hint: 'No se puede avanzar' },
  completado: { label: 'Completado', hint: 'Terminado' },
  na: { label: 'No aplica', hint: 'No aplica en esta tienda' },
};
const stLabel = k => STATUS[k].label;
const STATUS_KEYS = Object.keys(STATUS);
const PALETTE = ['#137b5f', '#2563eb', '#c2410c', '#7c3aed', '#0891b2', '#b91c1c', '#a16207', '#be185d', '#4d7c0f', '#475569'];

/* Plantillas de ejemplo: se editan en la vista Plantillas */
/* Cada plataforma tiene pasos generales (plantilla) y, si se requiere,
   subdepartamentos con su rol y su propio check list (subs). */
const CATALOG_VERSION = 11;
/* Check list de Procesos Comerciales (Comercial). Fuente: "Check List Procesos Comerciales" (aperturas POS). */
const PROCESOS_STEPS = [
  { titulo: 'Reenvío de catálogo completo', descripcion: 'Se comparte el folio a TI para validar la recepción correcta de los documentos.' },
  { titulo: 'Validar en HC los proveedores asignados a la tienda', descripcion: 'Se realiza antes de que la máquina de procesos llegue a la tienda.' },
  { titulo: 'Reenvío de catálogo completo por proveedores pendientes', descripcion: 'Se alinea con el Gantt proporcionado por Abasto.' },
  { titulo: 'Comparativo de artículos por proveedor vs catálogo de la tienda', descripcion: 'Para validar que la cantidad de artículos esté cargada correctamente en la tienda.' },
  { titulo: 'Activación de artículos o proveedores', descripcion: 'En caso de que haya discrepancias con artículos inactivos de proveedores.' },
  { titulo: 'Validar que las opciones de devoluciones estén activas', descripcion: 'Aplica para devolución a CEDIS.' },
  { titulo: 'Validar en POS Servicios', descripcion: 'Se realiza antes de que la máquina de procesos llegue a la tienda.' },
  { titulo: 'Validación TAE', descripcion: 'Se realiza antes de que la máquina de procesos llegue a la tienda.' },
  { titulo: 'Validación de devolución a CEDIS', descripcion: 'Se valida con el líder de tienda que pueda realizar devoluciones a CEDIS.' },
];
/* Proceso completo de aperturas de la región. Fuente: "Proceso Completo Aperturas",
   hoja Actividades Región TIJ. dias = fecha límite (N-#); la descripción indica desde cuándo se ejecuta.
   Al check list de Seguimiento Abasto solo van las actividades donde Abasto es responsable. */
const PROCESO_REGION = [
  { titulo: 'Tienda notificada: colocar la tienda como "Notificada" en CNT', responsable: 'Jefe Administrativo Plaza', dias: 25, descripcion: 'Se ejecuta desde N-40. El jefe administrativo coloca el estatus Notificada en CNT.' },
  { titulo: 'Asignación de segmento: asignar el segmento de la tienda según sus características (ej. entorno)', responsable: 'C. Ejecución C. / Variedad OS', dias: 24, descripcion: 'Se ejecuta desde N-35. Enviar por correo a OS el CR y el segmento a asignar (respuesta máx. 2 días hábiles).' },
  { titulo: 'Captura de mobiliario y equipo', responsable: 'C. Ejecución C.', dias: 19, descripcion: 'Se ejecuta desde N-35. Se puede hacer en cuanto se tenga la asignación de segmento.' },
  { titulo: 'Sembrado: realizar el sembrado de la tienda nueva', responsable: 'C. Ejecución C. / Variedad OS', dias: 11, descripcion: 'Se ejecuta desde N-30. Sembrar de acuerdo al espacio del Mapa Legos (5 días hábiles para recibir retroalimentación). Lo que se siembre después de esta fecha debe esperar 21 días en artículos de CEDIS. Límite N-11.' },
  { titulo: 'Cambio de estatus a tienda operativa: gestionar que la tienda quede Operativa y Autorizada', responsable: 'A. Abasto / Jefe Administrativo Plaza', dias: 10, descripcion: 'Se ejecuta desde N-25. El área administrativa coloca la tienda como operativa en RMS (validar con administrativo).' },
  { titulo: 'Formato de comunicación de apertura: llenar el formato inicial de CEDIS y proveedores (incluye tienda espejo)', responsable: 'C. Ejecución C. / A. Abasto', dias: 10, descripcion: 'Se ejecuta desde N-25. Incluye datos técnicos de la tienda, dirección, fechas de apertura, ubicación y si abre o no con permiso de alcohol.' },
  { titulo: 'Alta en RDM / flexibilidad CEDIS: solicitar y validar el alta de la tienda en RDM de CEDIS', responsable: 'Sistemas CEDIS / A. Solistica', dias: 10, descripcion: 'Se ejecuta desde N-25. Validar el alta en RDM y la alineación de PMO; sin esto no se genera el pedido inicial (de RMS V16 a RDM). Validar también la flexibilidad de CEDIS si la tienda aplica.' },
  { titulo: 'Tienda enviada: validar que la tienda esté enviada en el sembrado', responsable: 'C. Ejecución C. / C. Procesos Comerciales', dias: 15, descripcion: 'Se ejecuta desde N-20. Verificar que la tienda esté enviada y sembrada según el lineamiento (archivo Planogramas Sembrados y Sembrado en Excel).' },
  { titulo: 'Pedido inicial: generar el pedido inicial / catálogo', responsable: 'Abasto OS / A. Abasto', dias: 7, descripcion: 'Se ejecuta desde N-10. Se genera el catálogo con la carga inicial de constantes de la tienda (actividad exclusiva de Región).' },
  { titulo: 'Catálogo vs sembrado: revisar el pedido inicial contra el sembrado', responsable: 'C. Ejecución C. / Procesos Comerciales / A. Abasto', dias: 7, descripcion: 'Se ejecuta desde N-8. Que la variedad del pedido sea la misma que la sembrada, para detectar a tiempo productos que no llegarían para la apertura.' },
  { titulo: 'Carga de constantes del pedido inicial', responsable: 'A. Abasto / Abasto OS', dias: 7, descripcion: 'Se ejecuta en N-7. Solicitar la carga de las constantes iniciales según el pedido tipo de la región; Abasto OS genera el primer pedido.' },
  { titulo: 'Validación de transferencia: validar las cantidades cargadas en la primera transferencia', responsable: 'Abasto OS', dias: 5, descripcion: 'Se ejecuta desde N-6. Revisar que la carga de constantes coincida con lo solicitado por Abasto Región.' },
  { titulo: 'Programación de entrega: programar el recordatorio del aviso de entrega a la tienda', responsable: 'A. Abasto', dias: 6, descripcion: 'Se ejecuta desde N-7. Correo a todos los involucrados con la fecha de recepción del pedido inicial.' },
  { titulo: 'Entrega del pedido inicial de CEDIS a la tienda', responsable: 'CEDIS / Solistica', dias: 4, descripcion: 'Se ejecuta desde N-5. Día de recepción del pedido inicial por parte del equipo de tienda.' },
];
const ABASTO_STEPS = PROCESO_REGION.filter(x => /abasto/i.test(x.responsable));
const NO_ABASTO = PROCESO_REGION.filter(x => !/abasto/i.test(x.responsable)).map(x => x.titulo);
/* Check list de Precios y Promociones (Comercial) */
const PP_STEPS = [
  'Confirmación de TI: TI nos indica cuándo realizar el reenvío de catálogos de P&P',
  'Envío de catálogos: enviar los catálogos correspondientes de precios y promociones',
  'Validación de promociones: TI confirma el consumo correcto y se revisan 5 promociones de diferentes categorías (banner, cabecera, comida rápida, CF y local)',
  'Comunicación de vigencia: compartir la fecha de inicio del siguiente periodo promocional',
  'Validación en punto de venta: comprobar en las cajas de venta que pasen las promociones',
];
const PP_OLD = ['Precios cargados en el sistema', 'Promociones de apertura cargadas', 'Etiquetas de precio colocadas'];
const TI_STEPS = [
  'Alta de tienda en la plataforma ServiceNow (se requiere el número de Retek; solicitarlo a Sadot o Admin)',
  'Alta de los equipos de comunicación (switch, router y AP) y alta de la segmentación de la tienda',
  'Transición y planchado una vez recibido el equipo POS por parte de Aperturas',
  'Asignación de red y nombre de caja para empezar el check list de xPOS',
  'Check list / configuración de xPOS hasta el paso donde se deja escuchando DS50 para recepción de catálogos',
  'Asegurar precios, promociones y catálogos con Galeana y Abril; solicitar reenvío en caso de requerir',
  'Alta de teléfono IP (teléfono negro)',
  'Planchado de caja de ventas 1',
  'Validación física en tienda de la instalación de muebles e infraestructura de red',
  'Instalación de servicios de internet (Telnor, Totalplay)',
  'Instalación de equipos en tienda',
  'Alta de equipos de movilidad',
  'Alta de OXXO Top con EXO, cuenta Microsoft para Teams y cuenta de Tableau',
  'Migración de servicios de la tienda espejo o de la última apertura',
  'Validación de retiros sin tarjeta Spin',
  'Validación de activaciones Spin',
  'Validación y reenvío de promociones y precios'
];
/* Check list de Ejecución Comercial (Comercial). dias = N-# (días antes de la apertura). */
const EJECUCION_STEPS = [
  { titulo: 'Sembrar la tienda en base al layout', responsable: 'Luis Carrillo', dias: 35, descripcion: 'Área: Comercial Plaza Este. GC y CF van con OS.' },
  { titulo: 'Sembrado de mobiliario adicional', responsable: 'Luis Carrillo', dias: 35, descripcion: 'Área: Comercial Plaza Este. Para que llegue la mercancía correcta de CEDIS.' },
  { titulo: 'Solicitar al prestador la instalación de banners', responsable: 'Vale Avilez', dias: 20, descripcion: 'Área: Hab. Comerciales. Una vez identificados los tamaños de los banners, solicitar al prestador la instalación.' },
  { titulo: 'Pedir a Administrativo colocar la tienda como operativa', responsable: 'Administrativo', dias: 20, descripcion: 'Lo solicita Comercial Plaza Este una vez que OS confirme el sembrado.' },
  { titulo: 'Validar catálogos de proveedores top y que aparezca la variedad completa', responsable: 'Luis, Edgar, Charly/Dany', dias: 10, descripcion: 'Área: Procesos Comerciales y TI.' },
  { titulo: 'Armado de tienda con Raúl Escudero y caja kit de apertura', responsable: 'Vale Avilez', dias: 10, descripcion: 'Área: Hab. Comerciales. La caja kit incluye señalizaciones, despachador de salsa, etc.' },
  { titulo: 'Revisar el catálogo que generó la tienda vía CEDIS', responsable: 'Sadot', dias: 10, descripcion: 'Área: Abasto. Sadot comparte el catálogo que generó la tienda vía CEDIS para detectar artículos top relevantes faltantes.' },
  { titulo: 'Visitar la tienda en la entrega con Raúl Escudero', responsable: 'Luis Carrillo', dias: 8, descripcion: 'Área: Comercial Plaza Este. Validar mobiliario faltante: parrillas, góndolas, etc.' },
];
/* Food Service (Comercial). dias = días antes de la apertura (N-5 = 5 días antes). */
const FV_SUB = { id: 'com-fv', nombre: 'Food Service', rol: 'Equipo FV', plantilla: [
  { titulo: 'Habilitación de termos y utensilios FV (membranas, condimenteros, portavasos, etc.)', responsable: 'Equipo FV', dias: 5 },
  { titulo: 'Validar que las recetas de las bebidas estén activas y descarguen el agua que utiliza la tienda para evitar merma de agua en tienda', responsable: 'Equipo FV', dias: 2 },
  { titulo: 'Validar con Caffenio las máquinas con las que empezará la tienda a vender', responsable: 'Equipo FV/Caffenio', dias: 10 },
] };
/* Mercadeo incluye el check list de Food Venience (antes subdepartamento aparte: Food Service) */
const MERCADEO_FV = 'Mercadeo · Food Venience';
const DEFAULT_CATALOG = [
  { id: 'mtto', nombre: 'Conservación (Mtto)', color: '#a16207', plantilla: ['Refrigeradores y enfriadores instalados y probados', 'Aire acondicionado funcionando', 'Iluminación interior y exterior', 'Instalación eléctrica y regulador revisados', 'Instalación hidráulica sin fugas'], subs: [] },
  { id: 'adm', nombre: 'Administrativo', color: '#7c3aed', plantilla: ['Alta de la tienda (CR) en sistemas administrativos', 'Fondo de caja asignado', 'Alta del personal en nómina', 'Documentación y permisos en tienda'], subs: [] },
  { id: 'com', nombre: 'Comercial', color: '#be185d', plantilla: ['Surtido inicial definido para la tienda'], subs: [
    { id: 'com-precios', nombre: 'Precios y Promociones', rol: 'Analista Precios y Promociones', plantilla: PP_STEPS },
    { id: 'com-abasto', nombre: 'Seguimiento Abasto', rol: 'Analista Seguimiento Abasto', plantilla: ABASTO_STEPS },
    { id: 'com-ejecucion', nombre: 'Ejecución Comercial', rol: 'Coordinador Ejecución Comercial', plantilla: EJECUCION_STEPS },
    { id: 'com-mercadeo', nombre: MERCADEO_FV, rol: 'Practicante Mercadeo', plantilla: FV_SUB.plantilla },
    { id: 'com-procesos', nombre: 'Procesos Comerciales', rol: '', plantilla: PROCESOS_STEPS },
  ] },
  { id: 'ti', nombre: 'TI', color: '#2563eb', plantilla: TI_STEPS, subs: [] },
];

/* ---------- Almacenamiento (IndexedDB, con respaldo en memoria) ---------- */
const DB = (() => {
  let db = null;
  const mem = { kv: new Map(), img: new Map() };
  const open = () => new Promise(res => {
    if (!('indexedDB' in window)) return res(null);
    let req;
    try { req = indexedDB.open('aperturas-checklist', 1); } catch { return res(null); }
    req.onupgradeneeded = () => { req.result.createObjectStore('kv'); req.result.createObjectStore('img'); };
    req.onsuccess = () => res(req.result);
    req.onerror = () => res(null);
    req.onblocked = () => res(null);
  });
  const tx = (name, mode, fn) => new Promise((res, rej) => {
    const t = db.transaction(name, mode); const r = fn(t.objectStore(name));
    t.oncomplete = () => res(r.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
  return {
    async init() { db = await open(); return !!db; },
    get persistent() { return !!db; },
    async get(name, key) {
      if (db) return tx(name, 'readonly', s => s.get(key));
      if (name === 'kv') { try { return JSON.parse(localStorage.getItem('ap-' + key)); } catch { return null; } }
      return mem[name].get(key);
    },
    async set(name, key, val) {
      if (db) return tx(name, 'readwrite', s => s.put(val, key));
      if (name === 'kv') { try { localStorage.setItem('ap-' + key, JSON.stringify(val)); } catch { /* lleno */ } return; }
      mem[name].set(key, val);
    },
    async del(name, key) { if (db) return tx(name, 'readwrite', s => s.delete(key)); mem[name].delete(key); },
  };
})();

const imgCache = new Map();
async function imgData(id) {
  if (imgCache.has(id)) return imgCache.get(id);
  const d = await DB.get('img', id).catch(() => null);
  if (d) imgCache.set(id, d);
  return d;
}
async function putImg(id, data) { imgCache.set(id, data); await DB.set('img', id, data); }
function dropImgs(ids) { ids.forEach(id => { imgCache.delete(id); DB.del('img', id).catch(() => {}); }); }
function hydrate(root) {
  $$('img[data-img]', root).forEach(async im => {
    const d = await imgData(im.dataset.img);
    if (d) im.src = d; else im.closest('.thumb, .task-thumb')?.classList.add('missing');
  });
}
async function compressImage(file, max = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    let out = c.toDataURL('image/webp', 0.82);
    if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/jpeg', 0.82);
    return out;
  } finally { URL.revokeObjectURL(url); }
}
async function filesToImgs(files) {
  const out = [];
  for (const f of files) {
    if (!f.type.startsWith('image/')) continue;
    try { out.push({ id: uid('i'), data: await compressImage(f) }); } catch { toast(`No se pudo leer ${f.name || 'la imagen'}`, true); }
  }
  return out;
}

/* ---------- Estado ---------- */
let S = null;
const ui = { selMode: false, sel: new Set(), tipsSeen: new Set(), plaza: '', homeMonth: '', monthScope: 'todas', calMonth: {}, openCrono: false, openActs: false, subSel: {}, curSub: '', selPlat: null, storeTab: 'plats', editPlat: false, nextTask: null, q: '', homeFilter: 'todas', taskFilter: 'todos', open: new Set(), drafts: {}, pending: {}, focusComposer: null };

let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { DB.set('kv', 'state', S).then(savedPing).catch(() => toast('No se pudieron guardar los cambios', true)); window.APSync?.push(); }, 60);
}
function commit() { save(); render(); }
/* Aviso discreto "Guardado" después de cada cambio */
let savedTimer = 0;
function savedPing() {
  if (!ui.booted) return;
  const el = $('#savedPill'); el.classList.add('show');
  clearTimeout(savedTimer); savedTimer = setTimeout(() => el.classList.remove('show'), 1400);
}

function me() {
  const n = Pref.get('ap-user').trim(); if (!n) return '';
  const area = userArea();
  return area ? `${n} · ${area}` : n;
}
function userArea() {
  const [pid, sid] = Pref.get('ap-user-plat').split(':');
  const c = S?.catalogo.find(x => x.id === pid); if (!c) return '';
  const s = sid && c.subs?.find(x => x.id === sid);
  return s ? `${c.nombre} › ${s.nombre}` : c.nombre;
}
const author = () => me() || 'Sin nombre';

function newTask(titulo, extra = {}) {
  const now = Date.now();
  return { id: uid('k'), sub: '', titulo, descripcion: '', responsable: '', limite: '', estado: 'pendiente', imagenes: [], historial: [], creado: now, actualizado: now, ...extra };
}
/* Días respecto a la apertura (N): N-5 = 5 días antes, N = día de apertura,
   N+2 = 2 días después. Internamente: número de días ANTES de la apertura. */
const nTxt = d => d == null ? '' : d > 0 ? `N-${d}` : d === 0 ? 'N' : `N+${-d}`;
function parseN(v) {
  const m = /^\s*N\s*(?:([-+])\s*(\d+))?\s*$/i.exec(v || '');
  if (!m) return null;
  return m[1] ? (m[1] === '-' ? Number(m[2]) : -Number(m[2])) : 0;
}
const nOf = (iso, apertura) => iso && apertura ? daysFrom(iso, apertura) : null;
const nChip = (iso, apertura) => { const d = nOf(iso, apertura); return d == null ? '' : `<span class="n-chip" title="${d > 0 ? `${plural(d, 'día', 'días')} antes de la apertura` : d === 0 ? 'Día de la apertura' : `${plural(-d, 'día', 'días')} después de la apertura`}">${nTxt(d)}</span>`; };

/* Paso de plantilla: texto simple o { titulo, responsable, dias }.
   dias = días antes de la apertura ("N-5"); la fecha límite se calcula sola. */
const tplStep = x => typeof x === 'string' ? { titulo: x, responsable: '', dias: null, descripcion: '' } : { titulo: x.titulo || '', responsable: x.responsable || '', dias: Number.isFinite(x.dias) ? x.dias : null, descripcion: x.descripcion || '' };
function taskFromTpl(x, apertura, extra = {}) {
  const t = tplStep(x);
  return newTask(t.titulo, { descripcion: t.descripcion, responsable: t.responsable, diasN: t.dias, limite: apertura && t.dias != null ? addDays(apertura, -t.dias) : '', ...extra });
}
const tplToLine = x => { const t = tplStep(x); if (!t.responsable && t.dias == null) return t.titulo; return `${t.titulo} | ${t.responsable} | ${nTxt(t.dias)}`.replace(/\s*\|\s*$/, ''); };
function lineToTpl(line) {
  const [titulo, responsable = '', plazo = ''] = line.split('|').map(x => x.trim());
  const dias = parseN(plazo);
  return responsable || dias != null ? { titulo, responsable, dias } : titulo;
}
function newSub(cs, plantilla = true) {
  return { id: cs.id || uid('s'), nombre: cs.nombre, rol: cs.rol || '', responsable: cs.responsable || '', correo: cs.correo || '', telefono: cs.telefono || '', editado: Date.now(), _tasks: plantilla ? (cs.plantilla || []) : [] };
}
function newStorePlat(cat, { ingreso = '', responsable = '', plantilla = true, apertura = '' } = {}) {
  const p = { pid: cat.id, nombre: cat.nombre, color: cat.color, ingreso, responsable, editado: Date.now(), subs: [], tasks: plantilla ? (cat.plantilla || []).map(t => taskFromTpl(t, apertura)) : [] };
  (cat.subs || []).forEach(cs => addSubTo(p, cs, plantilla, apertura));
  return p;
}
function addSubTo(p, cs, plantilla = true, apertura = '') {
  const s = newSub(cs, plantilla);
  if (p.subs.some(x => x.id === s.id)) s.id = uid('s');
  const steps = s._tasks; delete s._tasks;
  p.subs.push(s);
  p.tasks.push(...steps.map(t => taskFromTpl(t, apertura, { sub: s.id })));
  return s;
}
function normalizeStore(st) {
  st.plataformas ||= []; st.actividad ||= []; st.borrados ||= [];
  st.plataformas.forEach(p => {
    p.tasks ||= []; p.subs ||= [];
    const ids = new Set(p.subs.map(s => s.id));
    p.tasks.forEach(k => { k.imagenes ||= []; k.historial ||= []; if (!STATUS[k.estado]) k.estado = 'pendiente'; if (k.sub && !ids.has(k.sub)) k.sub = ''; k.sub ||= ''; });
  });
}
function normalizeCatalog(c) { c.plantilla ||= []; c.subs ||= []; c.subs.forEach(s => { s.id ||= uid('s'); s.rol ||= ''; s.responsable ||= ''; s.correo ||= ''; s.telefono ||= ''; s.plantilla ||= []; }); return c; }
/* ---------- Base del equipo (data/base.js) ---------- */
// Fechas clave del cronograma de cada tienda, en el orden en que suelen ocurrir
const HITOS = [
  ['inicioObra', 'Inicio de obra'], ['sembrado', 'Sembrado'], ['finObra', 'Fin de obra'], ['contratoLuz', 'Contrato de luz'],
  ['puestaOperativa', 'Puesta operativa'], ['mercadeoSistemas', 'Entrada Mercadeo y Sistemas'], ['carpetaPermisos', 'Carpeta de permisos'],
  ['entregaMtto', 'Entrega Mantenimiento'], ['rhCedis', 'Entrega RH y CEDIS'], ['plaqueoFondo', 'Plaqueo y fondo fijo'],
];
// Qué fecha clave marca el ingreso de cada plataforma
const PLAT_HITO = { mtto: 'entregaMtto', ti: 'mercadeoSistemas', com: 'mercadeoSistemas', adm: 'plaqueoFondo' };
const crKey = c => norm(c).replace(/o/g, '0');
function setApertura(st, nueva) {
  if (!nueva || st.apertura === nueva) return;
  everyTask(st).forEach(k => {
    if (k.diasN == null) return;
    if (!k.limite || (st.apertura && k.limite === addDays(st.apertura, -k.diasN))) k.limite = addDays(nueva, -k.diasN);
  });
  log(st, null, `Cambió la apertura: ${fmtDate(st.apertura)} → ${fmtDate(nueva)}`);
  st.apertura = nueva;
}
/* Aplica las fechas de la base del equipo a las tiendas locales (por CR).
   Solo corre una vez por versión de la base; lo que cada quien capture
   después en su navegador no se pisa hasta la siguiente versión. */
function applyBase() {
  const B = window.AP_BASE;
  if (!B || !Array.isArray(B.tiendas) || S.baseVersion === B.version) return;
  B.tiendas.forEach(b => {
    let st = S.tiendas.find(t => crKey(t.cr) === crKey(b.cr));
    if (!st) {
      st = { id: uid('t'), nombre: b.nombre, cr: b.cr, apertura: b.apertura, notas: '', creado: Date.now(), editado: Date.now(), plataformas: [], actividad: [], borrados: [] };
      st.plataformas = S.catalogo.map(c => newStorePlat(c, { apertura: b.apertura }));
      S.tiendas.push(st);
      log(st, null, `Se dio de alta desde el cronograma (${B.fuente})`);
    } else setApertura(st, b.apertura);
    st.plaza = b.plaza || B.plaza || st.plaza || '';
    st.formato = b.formato || st.formato || '';
    st.hitos = { ...(st.hitos || {}), ...b.hitos };
    st.fuente = B.fuente;
    Object.entries(PLAT_HITO).forEach(([pid, h]) => {
      const p = getPlat(st, pid);
      if (p && b.hitos?.[h] && p.ingreso !== b.hitos[h]) { p.ingreso = b.hitos[h]; p.editado = Date.now(); }
    });
    log(st, null, `Fechas clave actualizadas (${B.fuente})`);
  });
  S.baseVersion = B.version;
}
function hitosList(st) {
  const h = st.hitos || {};
  const t = todayISO();
  const rows = HITOS.filter(([k]) => h[k]).map(([k, l]) => ({ k, l, d: h[k] }));
  if (st.apertura) rows.push({ k: 'apertura', l: 'Apertura', d: st.apertura });
  if (!rows.length) return '';
  rows.sort((a, b) => a.d.localeCompare(b.d));
  return `<div class="hitos">
    <p class="hitos-h"><b>Fechas clave</b>${st.fuente ? `<span>Fuente: ${esc(st.fuente)}</span>` : ''}</p>
    <ol>${rows.map(x => { const st8 = x.d < t ? 'past' : x.d === t ? 'today' : 'next'; return `<li class="hito is-${st8} ${x.k === 'apertura' ? 'is-open' : ''}"><span class="hito-dot"></span><span class="hito-l">${esc(x.l)}</span><span class="hito-d">${fmtDate(x.d, { weekday: 'short', day: 'numeric', month: 'short' })}</span>${nChip(x.d, st.apertura) || ''}</li>`; }).join('')}</ol>
  </div>`;
}

function seedState() {
  const t = todayISO();
  const st = { id: uid('t'), nombre: 'OXXO Ameyalli', cr: '50AME', apertura: addDays(t, 24), notas: 'Tienda de ejemplo: edítala o elimínala', creado: Date.now(), editado: Date.now(), plataformas: [], actividad: [], borrados: [] };
  const off = { mtto: -20, adm: -12, ti: -4, com: 5 };
  st.plataformas = DEFAULT_CATALOG.map(c => newStorePlat(c, { ingreso: addDays(t, off[c.id] ?? 0), apertura: st.apertura }));
  const mark = (pid, states, sub = '') => st.plataformas.find(p => p.pid === pid).tasks.filter(k => k.sub === sub).forEach((k, i) => { if (states[i]) k.estado = states[i]; });
  mark('mtto', ['completado', 'completado', 'completado', 'proceso']);
  mark('adm', ['completado', 'proceso']);
  mark('ti', ['completado', 'completado', 'completado', 'proceso', 'bloqueado']);
  mark('com', ['completado']);
  mark('com', ['completado', 'proceso'], 'com-precios');
  const k = st.plataformas.find(p => p.pid === 'ti').tasks[4];
  k.historial.push({ id: uid('h'), tipo: 'estado', autor: 'Ejemplo · TI', de: 'pendiente', a: 'bloqueado', fecha: Date.now() - 36e5 });
  k.historial.push({ id: uid('h'), tipo: 'comentario', autor: 'Ejemplo · TI', texto: 'No están llegando los catálogos al DS50. Se solicitó el reenvío con Galeana.', imagenes: [], fecha: Date.now() - 35e5 });
  st.actividad.unshift({ fecha: Date.now() - 35e5, autor: 'Ejemplo · TI', pid: 'ti', texto: `Bloqueó “${k.titulo}”` });
  st.actividad.push({ fecha: Date.now() - 864e5, autor: 'Sistema', pid: null, texto: 'Creó la tienda de ejemplo' });
  return { version: CATALOG_VERSION, catalogo: structuredClone(DEFAULT_CATALOG), tiendas: [st] };
}
const subTasks = (p, sid) => p.tasks.filter(k => (k.sub || '') === sid);
const subName = (p, sid) => p.subs.find(s => s.id === sid)?.nombre || '';

const getStore = id => S.tiendas.find(t => t.id === id);
const getPlat = (st, pid) => st.plataformas.find(p => p.pid === pid);
/* Plataformas que por ahora no cuentan en el avance (se habilitan en una release futura) */
const LOCKED_PLATS = ['mtto', 'adm'];
const isLocked = p => LOCKED_PLATS.includes(p.pid);
const activePlats = st => st.plataformas.filter(p => !isLocked(p));
const everyTask = st => st.plataformas.flatMap(p => p.tasks);
const allTasks = st => activePlats(st).flatMap(p => p.tasks);
function log(st, pid, texto) {
  st.actividad.unshift({ fecha: Date.now(), autor: author(), pid, texto });
  if (st.actividad.length > 400) st.actividad.length = 400;
}

/* ---------- Avance ---------- */
function stats(tasks) {
  const r = { total: tasks.length, pendiente: 0, proceso: 0, bloqueado: 0, completado: 0, na: 0, vencidas: 0 };
  const t = todayISO();
  tasks.forEach(k => {
    r[k.estado]++;
    if (k.limite && k.limite < t && k.estado !== 'completado' && k.estado !== 'na') r.vencidas++;
  });
  r.aplic = r.total - r.na;
  r.pct = r.aplic ? Math.floor(r.completado / r.aplic * 100) : 0;
  return r;
}
function platState(st, p) {
  const s = stats(p.tasks); const t = todayISO();
  if (!s.aplic) return { label: 'Sin pasos', cls: '' };
  if (s.pct === 100) return { label: 'Completa', cls: 'done' };
  if (p.ingreso && p.ingreso > t) return { label: `Ingresa en ${plural(daysFrom(t, p.ingreso), 'día', 'días')}`, cls: 'info' };
  if (s.bloqueado) return { label: 'Con bloqueos', cls: 'danger' };
  if (st.apertura && daysFrom(t, st.apertura) <= 7) return { label: 'En riesgo', cls: 'warn' };
  return { label: 'En curso', cls: 'brand' };
}
function countdown(st) {
  const pct = stats(allTasks(st)).pct;
  if (!st.apertura) return { label: 'Sin fecha', cls: '' };
  const d = daysFrom(todayISO(), st.apertura); const ok = pct === 100;
  if (d > 7) return { label: `Faltan ${d} días`, cls: ok ? 'done' : '' };
  if (d > 1) return { label: `Faltan ${d} días`, cls: ok ? 'done' : 'warn' };
  if (d === 1) return { label: 'Abre mañana', cls: ok ? 'done' : 'warn' };
  if (d === 0) return { label: 'Abre hoy', cls: ok ? 'done' : 'danger' };
  if (ok) return { label: `Abrió hace ${plural(-d, 'día', 'días')}`, cls: 'done' };
  return stats(allTasks(st)).bloqueado ? { label: 'Abrió con bloqueos', cls: 'danger' } : { label: `Abrió hace ${plural(-d, 'día', 'días')}`, cls: '' };
}
const bar = (pct, cls = '') => `<div class="bar ${cls} ${pct === 100 ? 'is-full' : ''}" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>`;
function stackBar(s, cls = '') {
  const w = n => s.aplic ? (n / s.aplic * 100).toFixed(2) : 0;
  return `<div class="bar stack ${cls}" role="progressbar" aria-valuenow="${s.pct}" aria-valuemin="0" aria-valuemax="100"><span class="s-done" style="width:${w(s.completado)}%"></span><span class="s-proc" style="width:${w(s.proceso)}%"></span><span class="s-block" style="width:${w(s.bloqueado)}%"></span></div>`;
}
const legend = s => `<div class="legend"><span><i class="l-done"></i>${plural(s.completado, "terminado", "terminados")}</span><span><i class="l-proc"></i>${s.proceso} en proceso</span><span><i class="l-block"></i>${plural(s.bloqueado, "bloqueado", "bloqueados")}</span><span><i class="l-pend"></i>${plural(s.pendiente, "pendiente", "pendientes")}</span>${s.na ? `<span><i class="l-na"></i>${s.na} no aplica${s.na > 1 ? "n" : ""}</span>` : ""}</div>`;

/* ---------- Rutas ---------- */
function route() {
  const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (p[0] === 't' && p[1]) return p[2] === 'p' && p[3] ? { view: 'plat', tid: p[1], pid: p[3] } : { view: 'store', tid: p[1] };
  if (p[0] === 'plantillas') return { view: 'tpl' };
  return { view: 'home' };
}
const storeHref = st => `#/t/${encodeURIComponent(st.id)}`;
const platHref = (st, p) => `${storeHref(st)}/p/${encodeURIComponent(p.pid)}`;

const main = $('#main');
let lastHash = null;
let routeTimer = 0;
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/* Los porcentajes suben desde 0 al entrar a una pantalla */
function countUp(root) {
  if (reduceMotion()) return;
  $$('.sv-pct, .pt-pct, .ts:not(.ts-date) .ts-v, .sbn-pct, .num-lg, .sbt-prog .num', root).forEach(el => {
    const tn = [...el.childNodes].find(n => n.nodeType === 3 && /\d/.test(n.textContent)); if (!tn) return;
    const m = tn.textContent.match(/^(\s*)(\d+)([\s\S]*)$/); if (!m) return;
    const end = Number(m[2]); if (!end) return;
    const t0 = performance.now(), dur = 750;
    const step = t => { const p = Math.min(1, (t - t0) / dur); tn.textContent = m[1] + Math.round(end * (1 - Math.pow(1 - p, 3))) + m[3]; if (p < 1) requestAnimationFrame(step); };
    tn.textContent = m[1] + '0' + m[3]; requestAnimationFrame(step);
  });
}
/* Celebración al completar una plataforma o la tienda */
function confetti(big = false) {
  if (reduceMotion()) return;
  const cv = document.createElement('canvas'); cv.className = 'confetti'; document.body.append(cv);
  const W = innerWidth, H = innerHeight, dpr = devicePixelRatio || 1;
  cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const colors = ['#e82127', '#f6a623', '#16a34a', '#2563eb', '#eab308', '#7c3aed', '#be185d'];
  const ps = Array.from({ length: big ? 220 : 120 }, () => ({ x: W / 2 + (Math.random() - .5) * 240, y: H * .38, vx: (Math.random() - .5) * 14, vy: -Math.random() * 12 - 5, s: Math.random() * 7 + 5, r: Math.random() * 6, vr: (Math.random() - .5) * .35, c: colors[Math.floor(Math.random() * colors.length)] }));
  const t0 = performance.now(), dur = big ? 2600 : 1900;
  (function frame(t) {
    const e = t - t0; g.clearRect(0, 0, W, H);
    ps.forEach(p => { p.vy += .32; p.x += p.vx; p.y += p.vy; p.vx *= .985; p.r += p.vr; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.globalAlpha = Math.max(0, 1 - e / dur); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore(); });
    if (e < dur) requestAnimationFrame(frame); else cv.remove();
  })(t0);
}
function render() {
  if (!S) return;
  const r = route();
  const st = r.tid ? getStore(r.tid) : null;
  const p = st && r.pid ? getPlat(st, r.pid) : null;
  // conserva borradores de comentarios antes de redibujar
  $$('.composer textarea', main).forEach(t => { const id = t.closest('[data-task]')?.dataset.task; if (id) ui.drafts[id] = t.value; });
  let html, title = 'Aperturas';
  if (r.view === 'tpl') { html = viewTemplates(); title = 'Plantillas · Aperturas'; }
  else if (r.view === 'plat' && p) { html = viewPlat(st, p); title = `${p.nombre} · ${st.nombre}`; }
  else if (r.view === 'store' && st) { html = viewStore(st); title = `${st.nombre} · Aperturas`; }
  else if (r.view !== 'home') { location.replace('#/'); return; }
  else html = viewHome();
  const y = window.scrollY;
  const pool = keepModels(main);
  main.innerHTML = html;
  reuseModels(main, pool);
  document.title = title;
  renderSidebar(r);
  hydrate(main);
  if (location.hash !== lastHash) {
    window.scrollTo(0, 0); lastHash = location.hash;
    // Entrada animada solo al cambiar de pantalla (no en cada clic)
    main.classList.remove('route-in'); void main.offsetWidth; main.classList.add('route-in');
    clearTimeout(routeTimer); routeTimer = setTimeout(() => main.classList.remove('route-in'), 1700);
    countUp(main);
  } else window.scrollTo(0, y);
  if (ui.justDone) { $(`[data-task="${CSS.escape(ui.justDone)}"]`, main)?.classList.add('just-done'); ui.justDone = null; }
  if (ui.justOpened) { $(`[data-task="${CSS.escape(ui.justOpened)}"]`, main)?.classList.add('just-opened'); ui.justOpened = null; }
  if (ui.focusComposer) {
    const ta = $(`[data-task="${CSS.escape(ui.focusComposer)}"] .composer textarea`, main);
    if (ta) { ta.placeholder = '¿Qué lo está bloqueando y quién debe resolverlo?'; ta.focus(); ta.closest('.task').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    ui.focusComposer = null;
  }
  if (ui.scrollCal) { ui.scrollCal = false; setTimeout(() => { const el = $('.sv-more[data-toggle="openCrono"]', main); if (!el) return; const off = ($('.store-nav', main)?.getBoundingClientRect().bottom || 0) + 10; window.scrollTo(0, el.getBoundingClientRect().top + scrollY - off); }, 350); }
}

/* Tienda abierta: acceso directo a su resumen y a cada plataforma */
function sideCurrent(st, pid) {
  const s = stats(allTasks(st));
  const dA = st.apertura ? daysFrom(todayISO(), st.apertura) : null;
  return `<div class="side-cur" data-plaza="${esc(st.plaza || '')}">
    <p class="side-label">Estás en</p>
    <a class="sc-head ${pid ? '' : 'is-active'}" href="${storeHref(st)}" title="Ver el resumen de la tienda">
      <img src="assets/tienda.png" alt="">
      <span><b>${esc(st.nombre.replace(/^OXXO\s+/i, ''))}</b><small>${st.apertura ? `Abre ${fmtShort(st.apertura)} · ${nTxt(nOf(todayISO(), st.apertura))}` : 'Sin fecha'}${dA != null && dA >= 0 ? '' : ''}</small></span>
      <span class="sc-pct">${s.pct}%</span>
    </a>
    <div class="sc-plats">${st.plataformas.map(p => { if (isLocked(p)) return `<span class="sc-plat is-locked" title="Próximamente">${ic('lock')}<span>${esc(p.nombre)}</span><small>—</small></span>`; const y = stats(p.tasks); return `<a class="sc-plat ${p.pid === pid ? 'is-active' : ''}" href="${platHref(st, p)}" style="--c:${safeColor(p.color)}">${platIcon(p)}<span>${esc(p.nombre)}</span><small>${y.pct}%</small></a>`; }).join('')}</div>
  </div>`;
}
function renderSidebar(r) {
  const myPid = Pref.get('ap-user-plat').split(':')[0];
  $$('.bn').forEach(b => b.classList.toggle('is-active', (b.dataset.bn === 'home' && r.view === 'home') || (b.dataset.bn === 'mine' && r.view === 'plat' && !!myPid && r.pid === myPid)));
  $$('.nav').forEach(n => n.classList.toggle('is-active', (n.dataset.nav === 'tpl' && r.view === 'tpl') || (n.dataset.nav === 'home' && r.view === 'home')));
  $('#countStores').textContent = S.tiendas.length;
  const cur = r.tid ? getStore(r.tid) : null;
  $('#sideCurrent').innerHTML = cur ? sideCurrent(cur, r.pid) : '';
  const abierta = Pref.get('ap-side-stores') === '1';
  $('#sideStoresBtn').setAttribute('aria-expanded', abierta);
  $('#sideStorePanel').hidden = !abierta;
  const q = norm($('#sideSearch').value);
  const list = sortedStores().filter(st => !q || norm(`${st.nombre} ${st.cr} ${st.plaza}`).includes(q));
  $('#sideStores').innerHTML = list.length ? list.map(st => {
    const s = stats(allTasks(st));
    return `<a class="side-store ${r.tid === st.id ? 'is-active' : ''}" href="${storeHref(st)}" data-plaza="${esc(st.plaza || '')}" title="${esc(st.nombre)} · ${s.pct}% · ${st.plaza ? `Plaza ${esc(st.plaza)}` : ''}"><span class="ss-ring" style="--p:${s.pct}"></span><span class="ss-name">${esc(st.nombre.replace(/^OXXO\s+/i, ''))}</span><span class="ss-pct">${st.apertura ? fmtShort(st.apertura) : `${s.pct}%`}</span></a>`;
  }).join('') : `<p class="side-empty">${q ? 'Ninguna tienda coincide' : 'Sin tiendas todavía'}</p>`;
  const n = Pref.get('ap-user').trim();
  const area = userArea();
  $('#userBtn').innerHTML = `<span class="avatar">${esc(n ? initials(n) : '?')}</span><span class="u-txt"><b>${n ? esc(n) : 'Tu nombre'}</b><small>${area ? esc(area) : 'Opcional · para comentar'}</small></span>`;
  const th = Pref.get('ap-theme');
  $('#themeBtn').innerHTML = `${ic(th === 'dark' ? 'moon' : th === 'light' ? 'sun' : 'auto')}<span>Tema ${th === 'dark' ? 'oscuro' : th === 'light' ? 'claro' : 'automático'}</span>`;
}
const sortedStores = () => S.tiendas.slice().sort((a, b) => (a.apertura || '9999').localeCompare(b.apertura || '9999') || a.nombre.localeCompare(b.nombre));

/* ---------- Íconos (trazo de 24px, sin emojis) ---------- */
const ICONS = {
  store: '<path d="M3.5 9.5 5 4.5h14l1.5 5"/><path d="M4.5 9.5V20h15V9.5"/><path d="M3.5 9.5h17"/><path d="M9.5 20v-5.5h5V20"/>',
  template: '<rect x="4.5" y="3.5" width="15" height="17" rx="2"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.4 2.4 0 1 1 3.3 2.2c-.6.3-.9.8-.9 1.5"/><path d="M12 16.6h.01"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M5 19.5h14"/>',
  upload: '<path d="M12 19.5V9M7.5 13.5 12 9l4.5 4.5"/><path d="M5 4.5h14"/>',
  sun: '<circle cx="12" cy="12" r="3.8"/><path d="M12 2.8v2M12 19.2v2M4.6 4.6 6 6M18 18l1.4 1.4M2.8 12h2M19.2 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  moon: '<path d="M19.5 14.6A7.6 7.6 0 0 1 9.4 4.5a7.6 7.6 0 1 0 10.1 10.1z"/>',
  auto: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  user: '<circle cx="12" cy="8.5" r="3.7"/><path d="M5 20c1.3-3.4 3.9-5.2 7-5.2s5.7 1.8 7 5.2"/>',
  comment: '<path d="M4.5 5.5h15v10.5H10l-5.5 4z"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m20.5 16-4.8-4.8L7 19.5"/>',
  edit: '<path d="M4.5 19.5h4l10-10-4-4-10 10z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4.5 7h15M10 11v6M14 11v6"/><path d="m6.5 7 .9 12.5h9.2L17.5 7M9.5 7V4.5h5V7"/>',
  up: '<path d="M12 19V5M6.5 10.5 12 5l5.5 5.5"/>',
  down: '<path d="M12 5v14M6.5 13.5 12 19l5.5-5.5"/>',
  chevron: '<path d="m9.5 6 6 6-6 6"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-3a1 1 0 0 0-1-1h-9a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3"/>',
  table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15"/>',
  send: '<path d="M20 4 9.8 14.2M20 4l-6.5 16-3.7-5.8L4 10.5z"/>',
  more: '<circle cx="5.5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="18.5" cy="12" r="1.2" fill="currentColor"/>',
  alert: '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.5M12 17.2h.01"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8h.01"/>',
  x: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
  layers: '<path d="m12 3.5 8.5 4.5-8.5 4.5L3.5 8z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.2 5.2L4 17l3 3 5.5-5.5a4 4 0 0 0 5.2-5.2l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  briefcase: '<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V5.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3.5 12.5h17"/>',
  tag: '<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1 1 0 0 1 0 1.4l-7.4 7.4a1 1 0 0 1-1.4 0z"/><circle cx="8" cy="8" r="1.4"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/>',
  truck: '<path d="M3 6.5h11v9H3zM14 9.5h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.7"/><circle cx="17" cy="17.5" r="1.7"/>',
  clip: '<path d="m19.5 11.5-7.6 7.6a4.6 4.6 0 0 1-6.5-6.5l7.6-7.6a3.1 3.1 0 0 1 4.4 4.4l-7.6 7.6a1.5 1.5 0 0 1-2.2-2.2l7-7"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  phone: '<path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2z"/>',
  camera: '<path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3v10.5H4z"/><circle cx="12" cy="13.5" r="3.4"/>',
  mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  cube: '<path d="M12 3 4 7.5v9L12 21l8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4.5 7 7.5 6 7.5-6"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r=".9" fill="currentColor"/><circle cx="4.8" cy="12" r=".9" fill="currentColor"/><circle cx="4.8" cy="17.5" r=".9" fill="currentColor"/>',
  expand: '<path d="M8 9.5 12 5.5l4 4M8 14.5l4 4 4-4"/>',
  collapse: '<path d="m8 5.5 4 4 4-4M8 18.5l4-4 4 4"/>',
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
function stIcon(e) {
  const body = {
    completado: '<circle cx="10" cy="10" r="8.5" fill="var(--st-done)"/><path d="m6.3 10.2 2.5 2.5 4.9-5.2" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
    proceso: '<circle cx="10" cy="10" r="7.6" fill="none" stroke="var(--st-proc)" stroke-width="1.8"/><path d="M10 5.2a4.8 4.8 0 0 1 0 9.6z" fill="var(--st-proc)"/>',
    bloqueado: '<circle cx="10" cy="10" r="8.5" fill="var(--st-block)"/><path d="M6.4 10h7.2" stroke="#fff" stroke-width="2" stroke-linecap="round"/>',
    na: '<circle cx="10" cy="10" r="7.6" fill="none" stroke="var(--st-na)" stroke-width="1.8" stroke-dasharray="2.6 2.4"/>',
    pendiente: '<circle cx="10" cy="10" r="7.6" fill="none" stroke="var(--st-pend)" stroke-width="1.8"/>',
  }[e] || '';
  return `<svg class="st-ic" viewBox="0 0 20 20" aria-hidden="true">${body}</svg>`;
}
const stTag = e => `<span class="st-tag st-${e}">${stIcon(e)}${STATUS[e].label}</span>`;
const sw = (c, cls = '') => `<i class="sw ${cls}" style="--c:${safeColor(c)}"></i>`;

/* ---------- Estructura común ---------- */
function tip(key, html) {
  if (Pref.get('ap-tip-' + key)) return '';
  if (!ui.tipsSeen.has(key)) {
    ui.tipsSeen.add(key);
    const n = Number(Pref.get('ap-tipn-' + key) || 0) + 1;
    Pref.set('ap-tipn-' + key, String(n));
    if (n > 3) { Pref.set('ap-tip-' + key, '1'); return ''; }
  }
  return `<div class="hint" role="note">${ic('info')}<p>${html}</p><button class="icon-btn" type="button" data-action="hide-tip" data-v="${key}" aria-label="Ocultar esta ayuda" title="Ocultar">${ic('x')}</button></div>`;
}
function openHelp() { $('#helpDlg').showModal(); }
function pageHead({ crumbs = [], title, sub = '', actions = '' }) {
  return `<header class="page-head">
    ${crumbs.length ? `<nav class="crumbs" aria-label="Ruta">${crumbs.map(([l, h]) => h ? `<a href="${h}">${esc(l)}</a>` : `<span aria-current="page">${esc(l)}</span>`).join(`<span class="sep">${ic('chevron')}</span>`)}</nav>` : ''}
    <div class="page-row">
      <div class="page-text"><h1>${title}</h1>${sub ? `<p class="page-sub">${sub}</p>` : ''}</div>
      ${actions ? `<div class="page-actions">${actions}</div>` : ''}
    </div>
  </header>`;
}
function menu(items, label = 'Más acciones') {
  return `<details class="menu"><summary class="btn btn-icon" aria-label="${label}" title="${label}">${ic('more')}</summary>
    <div class="menu-pop" role="menu">${items.map(([a, icn, l, cls]) => a === '-' ? '<hr>' : `<button type="button" role="menuitem" class="menu-item ${cls || ''}" data-action="${a}">${ic(icn)}<span>${l}</span></button>`).join('')}</div></details>`;
}
const dayTxt = st => { const c = countdown(st); return `<span class="days ${c.cls}">${c.label}</span>`; };

/* ---------- Vista: Tiendas ---------- */
/* ---------- Meses ---------- */
const monthKey = iso => (iso || '').slice(0, 7);
const addMonths = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const monthName = (ym, year = true) => { const [y, m] = ym.split('-').map(Number); const s = new Date(y, m - 1, 1).toLocaleDateString('es-MX', year ? { month: 'long', year: 'numeric' } : { month: 'long' }); return s.charAt(0).toUpperCase() + s.slice(1); };

/* ---------- Inicio: filtros de plaza y mes ---------- */
const MES_CORTO = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
/* Mes que se muestra al abrir: el actual si tiene aperturas; si no, el siguiente que tenga */
function defaultMonth() {
  const hoy = monthKey(todayISO());
  const meses = [...new Set(S.tiendas.map(t => monthKey(t.apertura)).filter(Boolean))].sort();
  return meses.includes(hoy) ? hoy : (meses.find(m => m > hoy) || '');
}
function homeFilters() {
  const mes = ui.homeMonth === 'all' ? '' : (ui.homeMonth || defaultMonth());
  return { mes, plaza: ui.plaza || '', q: norm(ui.q) };
}
const matchQ = (st, q) => !q || norm(`${st.nombre} ${st.cr} ${st.plaza || ''}`).includes(q);
function homeRows() {
  const { mes, plaza, q } = homeFilters();
  return sortedStores().filter(st => matchQ(st, q) && (!plaza || st.plaza === plaza) && (!mes || monthKey(st.apertura) === mes));
}
function homeResult() {
  const n = homeRows().length, total = S.tiendas.length;
  const { mes, plaza, q } = homeFilters();
  const partes = [plaza ? `Plaza ${esc(plaza)}` : 'todas las plazas', mes ? `abren en ${monthName(mes).toLowerCase()}` : 'todos los meses'];
  void partes;
  const chips = [plaza && `<button type="button" class="af-chip" data-action="plaza-filter" data-v="" data-plaza="${esc(plaza)}" title="Quitar filtro"><i class="f-dot"></i>${esc(plaza)}${ic('x')}</button>`, mes && `<button type="button" class="af-chip" data-action="home-month" data-v="all" title="Quitar filtro">${ic('calendar')}${monthName(mes)}${ic('x')}</button>`].filter(Boolean).join('');
  return `<span class="fr-count"><b>${n}</b> de ${plural(total, 'tienda', 'tiendas')}${q ? ' con tu búsqueda' : ''}</span>${chips ? `<span class="af-chips">${chips}</span>` : '<span class="fr-all">Todas las plazas y meses</span>'}${plaza || ui.homeMonth === 'all' || ui.homeMonth && ui.homeMonth !== monthKey(todayISO()) || q ? ` <button class="link-btn" type="button" data-action="clear-filters">Restablecer</button>` : ''}`;
}

function viewHome() {
  const t = todayISO();
  const rows = sortedStores().map(st => ({ st, s: stats(allTasks(st)) }));
  const curso = rows.filter(x => !(x.s.aplic && x.s.pct === 100) && (!x.st.apertura || x.st.apertura >= t));
  const prox = rows.filter(x => x.st.apertura && x.st.apertura >= t && x.s.pct < 100)[0];
  const bloq = rows.reduce((n, x) => n + x.s.bloqueado, 0);
  const dProx = prox ? daysFrom(t, prox.st.apertura) : null;
  const { mes, plaza } = homeFilters();
  const hoyMes = monthKey(t);
  const plazas = [...new Set(S.tiendas.map(x => x.plaza).filter(Boolean))].sort();
  if (ui.plaza && !plazas.includes(ui.plaza)) ui.plaza = '';
  // Meses con aperturas (más el actual), para elegir con un toque
  const conAp = [...new Set(S.tiendas.map(x => monthKey(x.apertura)).filter(Boolean).concat(hoyMes))].sort();
  const meses = []; for (let m = conAp[0]; m <= conAp[conAp.length - 1]; m = addMonths(m, 1)) meses.push(m); // meses seguidos, sin huecos
  const enMes = (m, p) => S.tiendas.filter(x => (!m || monthKey(x.apertura) === m) && (!p || x.plaza === p)).length;
  return `
  <header class="home-head">
    <div class="hh-title">
      <h1>Aperturas</h1>
      <p>${(() => { const hr = new Date().getHours(); const n = Pref.get('ap-user').trim().split(/\s+/)[0]; return `${hr < 12 ? 'Buenos días' : hr < 19 ? 'Buenas tardes' : 'Buenas noches'}${n ? `, ${esc(n)}` : ''}`; })()} · ${fmtDate(t, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    </div>
    <button class="btn btn-primary hh-new" data-action="new-store" type="button">${ic('plus')}Nueva tienda</button>
    <div class="hh-cards" aria-label="Resumen">
      <div class="hc" title="Tiendas que aún no abren y tienen pasos pendientes"><span class="hc-ic">${ic('store')}</span><span class="hc-txt"><b>${curso.length}</b><small>${curso.length === 1 ? 'tienda por abrir' : 'tiendas por abrir'}</small></span></div>
      ${prox ? `<a class="hc hc-link" href="${storeHref(prox.st)}" data-plaza="${esc(prox.st.plaza || '')}" title="Abrir ${esc(prox.st.nombre)}"><span class="hc-ic">${ic('calendar')}</span><span class="hc-txt"><b>${dProx === 0 ? 'Hoy' : dProx === 1 ? 'Mañana' : `En ${dProx} días`}</b><small>Próxima: ${esc(prox.st.nombre.replace(/^OXXO\s+/i, ''))} · ${fmtShort(prox.st.apertura)}</small></span>${ic('chevron', 'hc-go')}</a>` : `<div class="hc"><span class="hc-ic">${ic('calendar')}</span><span class="hc-txt"><b>—</b><small>Sin aperturas próximas</small></span></div>`}
      <div class="hc ${bloq ? 'is-alert' : 'is-ok'}"><span class="hc-ic">${ic(bloq ? 'alert' : 'check')}</span><span class="hc-txt"><b>${bloq || 'Sin bloqueos'}</b><small>${bloq ? (bloq === 1 ? 'paso bloqueado' : 'pasos bloqueados') : 'todo avanza'}</small></span></div>
    </div>
  </header>
  ${ui.filtersOpen ? '<div class="f-backdrop" data-action="filters-close"></div>' : ''}
  <section class="filters" aria-label="Filtros">
    <div class="f-sheet ${ui.filtersOpen ? 'is-open' : ''}">
    <div class="f-sheet-head"><b>Filtrar tiendas</b><button class="icon-btn" type="button" data-action="filters-close" aria-label="Cerrar filtros">${ic('x')}</button></div>
    <div class="f-row">
      <span class="f-label">${ic('store')}Plaza</span>
      <div class="f-chips" role="group" aria-label="Plaza">
        <button type="button" class="f-chip ${!plaza ? 'is-active' : ''}" data-action="plaza-filter" data-v="">Todas<span class="f-n">${enMes(mes, '')}</span></button>
        ${plazas.map(p => `<button type="button" class="f-chip f-plaza ${plaza === p ? 'is-active' : ''}" data-action="plaza-filter" data-v="${esc(p)}" data-plaza="${esc(p)}"><i class="f-dot"></i>${esc(p)}<span class="f-n">${enMes(mes, p)}</span></button>`).join('')}
      </div>
    </div>
    <div class="f-row">
      <span class="f-label">${ic('calendar')}Mes de apertura</span>
      <div class="f-chips f-months" role="group" aria-label="Mes de apertura">
        <button type="button" class="f-chip ${!mes ? 'is-active' : ''}" data-action="home-month" data-v="all">Todos<span class="f-n">${enMes('', plaza)}</span></button>
        <span class="f-sep" aria-hidden="true"></span>
        ${meses.map(m => { const [y, mm] = m.split('-').map(Number); const n = enMes(m, plaza); return `<button type="button" class="f-chip f-month ${mes === m ? 'is-active' : ''} ${m === hoyMes ? 'is-now' : ''} ${n ? '' : 'is-empty'}" data-action="home-month" data-v="${m}" title="${monthName(m)}${m === hoyMes ? ' (mes actual)' : ''}"><span class="fm-name">${MES_CORTO[mm - 1]}<small>${String(y).slice(2)}</small></span><span class="f-n">${n}</span></button>`; }).join('')}
      </div>
    </div>
    <div class="f-sheet-foot"><button class="btn" type="button" data-action="clear-filters">Restablecer</button><button class="btn btn-primary" type="button" data-action="filters-close">Ver ${plural(homeRows().length, 'tienda', 'tiendas')}</button></div>
    </div>
    <div class="f-row f-foot">
      <button class="btn btn-sm f-open" type="button" data-action="filters-open">${ic('filter')}Filtrar${(() => { const n = (plaza ? 1 : 0) + (ui.homeMonth && ui.homeMonth !== monthKey(todayISO()) ? 1 : 0); return n ? `<b class="f-badge">${n}</b>` : ''; })()}<span class="f-open-sub">${plaza ? esc(plaza) : 'Todas las plazas'} · ${mes ? monthName(mes) : 'Todos los meses'}</span></button>
      <label class="search">${ic('search')}<input id="q" type="search" placeholder="Buscar por nombre o CR" value="${esc(ui.q)}" autocomplete="off" aria-label="Buscar tienda"></label>
      <p class="f-result" id="fResult" aria-live="polite">${homeResult()}</p>
      <div class="seg view-toggle" role="group" aria-label="Vista">${[['tarjetas', 'store', 'Tarjetas'], ['lista', 'list', 'Lista']].map(([k, i, l]) => `<button type="button" class="${homeView() === k ? 'is-active' : ''}" data-action="home-view" data-v="${k}" title="Ver como ${l.toLowerCase()}">${ic(i)}${l}</button>`).join('')}</div>
    </div>
  </section>
  <div id="homeCards">${homeCards()}</div>`;
}
const homeView = () => Pref.get('ap-home-view') === 'lista' ? 'lista' : 'tarjetas';
function homeCards() {
  const rows = homeRows().map(st => ({ st, s: stats(allTasks(st)) }));
  const { mes } = homeFilters();
  const hoyMes = monthKey(todayISO());
  if (S.tiendas.length && !rows.length) return `<div class="panel empty">${ic('calendar', 'empty-ic')}<h3>Sin aperturas con estos filtros</h3><p>Prueba con otro mes u otra plaza.</p><button class="btn" type="button" data-action="clear-filters">Restablecer filtros</button></div>`;
  if (homeView() === 'lista') return `<div class="panel store-list" role="table" aria-label="Tiendas">
    <div class="sl-row sl-head" role="row"><span>Tienda</span><span>Plaza</span><span>Apertura</span><span>Avance</span><span></span></div>
    ${rows.map(({ st, s }, i) => { const off = !mes && monthKey(st.apertura) !== hoyMes; return `<a class="sl-row ${off ? 'is-off' : ''}" role="row" href="${storeHref(st)}" data-plaza="${esc(st.plaza || '')}" style="--i:${i}">
      <span class="sl-name"><img src="assets/tienda.png" alt=""><span><b>${esc(st.nombre)}</b><small>CR ${esc(st.cr)}${st.formato ? ` · ${esc(st.formato)}` : ''}</small></span></span>
      <span class="sl-plaza">${st.plaza ? `<i class="f-dot"></i>${esc(st.plaza)}` : '—'}</span>
      <span class="sl-date"><b>${st.apertura ? fmtShort(st.apertura) : '—'}</b>${dayTxt(st)}</span>
      <span class="sl-prog"><span class="num">${s.pct}%</span>${stackBar(s)}<small>${s.completado}/${s.aplic}</small></span>
      <span class="sl-end">${s.bloqueado ? `<span class="flag">${ic('alert')}${s.bloqueado}</span>` : ''}${ic('chevron', 'chev')}</span>
    </a>`; }).join('')}
  </div>`;
  return `<div class="store-grid">
    ${rows.map(({ st, s }, i) => { const off = !mes && monthKey(st.apertura) !== hoyMes; return `<a class="store-tile ${off ? 'is-off' : 'is-month'}" href="${storeHref(st)}" data-plaza="${esc(st.plaza || '')}" title="Abrir ${esc(st.nombre)}" style="--i:${i}">
      ${s.bloqueado ? `<span class="flag tile-flag" title="${plural(s.bloqueado, 'paso bloqueado', 'pasos bloqueados')}">${ic('alert')}${s.bloqueado}</span>` : ''}
      ${st.plaza ? `<span class="tile-plaza">${ic('store')}Plaza ${esc(st.plaza)}</span>` : ''}
      <div class="tile-top"><span class="tile-ic">${storeModel('mv-tile')}<img class="tile-png" src="assets/tienda.png" alt=""></span></div>
      <div class="tile-id"><h3 class="tile-name">${esc(st.nombre)}</h3><span class="tile-cr">CR ${esc(st.cr)}</span></div>
      <div class="tile-stats">
        <div class="ts"><span class="ts-l">Avance</span><span class="ts-v ${s.aplic && s.pct === 100 ? 'is-done' : ''}">${s.pct}<small>%</small></span></div>
        <div class="ts ts-date"><span class="ts-l">Apertura</span><span class="ts-v">${st.apertura ? fmtShort(st.apertura) : '—'}</span>${dayTxt(st)}</div>
      </div>
    </a>`; }).join('')}
    <button class="store-tile tile-new" data-action="new-store" type="button" style="--i:${rows.length}">${ic('plus')}<span>Nueva tienda</span></button>
  </div>`;
}

/* Vista de la tienda, pensada para quien la abre por primera vez:
   1) cómo va la tienda en una frase, 2) elige tu plataforma,
   3) cronograma y movimientos guardados en secciones plegables. */
/* Barra de la tienda: regresar, dónde estás y cambiar de plataforma */
function storeNav(st, p = null) {
  const s = stats(allTasks(st));
  const back = p ? [storeHref(st), `Volver a ${st.nombre.replace(/^OXXO\s+/i, '')}`] : ['#/', 'Todas las tiendas'];
  return `<div class="store-nav" data-plaza="${esc(st.plaza || '')}">
    <div class="sn-top">
      <a class="sn-back" href="${back[0]}">${ic('chevron', 'sn-back-ic')}<span>${esc(back[1])}</span></a>
      <nav class="sn-path" aria-label="Ruta"><a href="#/">Tiendas</a>${ic('chevron', 'sn-sep')}${p ? `<a href="${storeHref(st)}">${esc(st.nombre)}</a>${ic('chevron', 'sn-sep')}<span aria-current="page">${esc(p.nombre)}</span>` : `<span aria-current="page">${esc(st.nombre)}</span>`}</nav>
    </div>
    <nav class="sn-tabs" aria-label="Secciones de la tienda">
      <a class="sn-tab sn-home ${p ? '' : 'is-active'}" href="${storeHref(st)}" ${p ? '' : 'aria-current="page"'}><span class="sn-ic">${ic('store')}</span><span class="sn-txt"><b>Resumen</b><small>${s.pct}% de la tienda</small></span></a>
      ${st.plataformas.map(x => { if (isLocked(x)) return `<span class="sn-tab is-locked" aria-disabled="true" title="${esc(x.nombre)}: próximamente"><span class="sn-ic">${ic('lock')}</span><span class="sn-txt"><b>${esc(x.nombre)}</b><small>Próximamente</small></span></span>`; const y = stats(x.tasks); const on = x === p; return `<a class="sn-tab ${on ? 'is-active' : ''}" href="${platHref(st, x)}" style="--c:${safeColor(x.color)}" ${on ? 'aria-current="page"' : ''}><span class="sn-ic">${platIcon(x)}</span><span class="sn-txt"><b>${esc(x.nombre)}</b><small><span class="sn-bar"><i style="width:${y.pct}%"></i></span>${y.pct}%</small></span></a>`; }).join('')}
    </nav>
  </div>`;
}
function viewStore(st) {
  const s = stats(allTasks(st));
  const plats = st.plataformas.slice().sort((a, b) => isLocked(a) - isLocked(b) || (a.ingreso || '9999').localeCompare(b.ingreso || '9999'));
  const dA = st.apertura ? daysFrom(todayISO(), st.apertura) : null;
  const cuando = dA == null ? 'Sin fecha de apertura' : dA > 1 ? `Abre en <b>${dA} días</b>` : dA === 1 ? 'Abre <b>mañana</b>' : dA === 0 ? 'Abre <b>hoy</b>' : `Abrió hace ${plural(-dA, 'día', 'días')}`;
  const bloqTasks = activePlats(st).flatMap(p => p.tasks.filter(k => k.estado === 'bloqueado').map(k => ({ p, k })));
  const acts = st.actividad.slice(0, 12);
  return `
  ${storeNav(st)}
  <section class="sv-hero" data-plaza="${esc(st.plaza || '')}">
    <button class="sv-3d" type="button" data-action="view-3d" title="Ver la tienda en 3D" aria-label="Ver la tienda en 3D">
      ${storeModel('mv-hero')}
      <span class="sv-3d-badge">${ic('cube')}Ver en 3D</span>
    </button>
    <div class="sv-main">
      <div class="sv-title">
        <h1>${esc(st.nombre)}</h1><span class="cr-chip">CR ${esc(st.cr)}</span>${st.plaza ? `<span class="plaza-chip">Plaza ${esc(st.plaza)}${st.formato ? ` · ${esc(st.formato)}` : ''}</span>` : ''}
      </div>
      <p class="sv-when">${ic('calendar')}<span>${cuando}</span>${st.apertura ? `<span class="muted">· ${fmtDate(st.apertura, { weekday: 'long', day: 'numeric', month: 'long' })}</span><span class="n-chip today" title="Día de hoy respecto a la apertura">Hoy es ${nTxt(nOf(todayISO(), st.apertura))}</span>` : ''}</p>
      <div class="sv-prog">
        <span class="sv-pct">${s.pct}<small>%</small></span>
        <div class="sv-bar">${stackBar(s, 'lg')}<p>${s.aplic ? `<b>${s.completado} de ${s.aplic}</b> pasos terminados en toda la tienda` : 'Aún no hay pasos'}</p></div>
      </div>
      ${bloqTasks.length ? `<button class="sv-alert" type="button" data-action="goto-blocked" data-pid="${esc(bloqTasks[0].p.pid)}" data-id="${esc(bloqTasks[0].k.id)}">${ic('alert')}<span><b>${bloqTasks.length === 1 ? 'Hay 1 paso bloqueado' : `Hay ${bloqTasks.length} pasos bloqueados`}</b> en ${[...new Set(bloqTasks.map(x => x.p.nombre))].join(', ')}</span><span class="sv-alert-go">Ver${ic('chevron')}</span></button>` : ''}
    </div>
    <div class="sv-actions">
      <button class="btn btn-primary" data-action="mail-summary" type="button" title="Resumen del avance por plataforma, bloqueos y pendientes, listo para enviar por correo">${ic('mail')}Resumen por correo</button>
      ${menu([['copy-summary', 'copy', 'Copiar resumen corto (Teams/WhatsApp)'], ['edit-store', 'edit', 'Editar datos de la tienda'], ['export-store', 'send', 'Enviar avance (archivo)'], ['csv-store', 'table', 'Descargar en Excel'], ['-'], ['del-store', 'trash', 'Eliminar tienda', 'danger']])}
    </div>
  </section>

  <section class="sv-step">
    <div class="sv-step-head">
      <span class="sv-num">1</span>
      <div><h2>Elige tu plataforma</h2><p>Toca la tuya para ver sus pasos y marcar lo que ya terminaste.</p></div>
      <button class="link-btn push" data-action="edit-store" type="button">${ic('plus')}Agregar o quitar</button>
    </div>
    ${plats.length ? `<div class="plat-tiles">${plats.map(p => platTile(st, p)).join('')}</div>` : '<div class="panel empty sm"><p>Esta tienda aún no tiene plataformas. Usa “Agregar o quitar”.</p></div>'}
  </section>

  <details class="sv-more" ${ui.openCrono ? 'open' : ''} data-toggle="openCrono">
    <summary>${ic('calendar')}<span><b>Calendario de la apertura</b><small>Calendario con la apertura, las fechas clave y el ingreso de cada plataforma</small></span>${ic('chevron', 'chev')}</summary>
    <div class="sv-more-body">${calendarView(st)}</div>
  </details>
  <details class="sv-more" ${ui.openActs ? 'open' : ''} data-toggle="openActs">
    <summary>${ic('clock')}<span><b>Últimos movimientos</b><small>${st.actividad.length ? `Lo más reciente: ${esc(trunc(st.actividad[0].texto, 70))}` : 'Sin movimientos todavía'}</small></span>${ic('chevron', 'chev')}</summary>
    <div class="sv-more-body"><ul class="acts">${acts.map(a => { const p = a.pid && getPlat(st, a.pid); const who = a.autor.split(' · ')[0]; return `<li>${p ? sw(p.color) : '<i class="sw" style="--c:var(--faint)"></i>'}<span class="act-txt"><b>${esc(who)}</b> ${esc(trunc(a.texto, 90))}</span><time title="${fmtDateTime(a.fecha)}">${rel(a.fecha)}</time></li>`; }).join('') || '<li class="muted">Sin movimientos todavía.</li>'}</ul></div>
  </details>`;
}
const initials = n => String(n || '?').replace(/\(.*?\)/g, '').trim().split(/\s+/).map(w => w[0] || '').slice(0, 2).join('').toUpperCase() || '?';

/* Ícono que representa a cada plataforma (por id o por nombre) */
function platIcon(p) {
  const k = norm(`${p.pid} ${p.nombre}`);
  const name = /mtto|conserv|manten/.test(k) ? 'wrench' : /\badm|administ/.test(k) ? 'briefcase'
    : /\bcom\b|comerc|mercad/.test(k) ? 'tag' : /\bti\b|sistem|tecnolog/.test(k) ? 'monitor'
    : /cedis|logist|abasto/.test(k) ? 'truck' : 'layers';
  return ic(name, 'pt-svg');
}

/* Cada plataforma es un cuadro que abre directo su check list. */
function platTile(st, p) {
  if (isLocked(p)) return `<div class="plat-tile is-locked" style="--c:#8a877f" title="${esc(p.nombre)} se habilitará más adelante; por ahora no cuenta en el avance" aria-disabled="true">
    <span class="pt-ic">${platIcon(p)}<span class="pt-lock">${ic('lock')}</span></span>
    <span class="pt-name">${esc(p.nombre)}</span>
    <span class="pt-pct">—</span>
    ${bar(0)}
    <span class="pt-count">No cuenta en el avance</span>
    <span class="state locked">${ic('lock')}Próximamente</span>
  </div>`;
  const s = stats(p.tasks); const ps = platState(st, p);
  const showState = ['danger', 'info', 'warn', 'done'].includes(ps.cls);
  return `<a class="plat-tile" href="${platHref(st, p)}" style="--c:${safeColor(p.color)}" title="Abrir el check list de ${esc(p.nombre)}">
    <span class="pt-ic">${platIcon(p)}</span>
    <span class="pt-name">${esc(p.nombre)}</span>
    <span class="pt-pct">${s.pct}<small>%</small></span>
    ${bar(s.pct)}
    <span class="pt-count">${s.aplic ? `${s.completado} de ${s.aplic} pasos` : 'Sin pasos'}</span>
    ${showState ? `<span class="state ${ps.cls}">${ps.cls === 'danger' ? `${ic('alert')}${plural(s.bloqueado, 'bloqueado', 'bloqueados')}` : ps.label}</span>` : '<span class="pt-open">Abrir</span>'}
  </a>`;
}
/* Cronograma de la tienda en forma de calendario mensual */
function calendarView(st) {
  const ev = {};
  const add = (d, t, cls, c) => { if (d) (ev[d] ||= []).push({ t, cls, c }); };
  HITOS.forEach(([k, l]) => add(st.hitos?.[k], l, 'hito'));
  st.plataformas.forEach(p => add(p.ingreso, `Ingresa ${p.nombre}`, 'plat', p.color));
  add(st.apertura, 'Apertura', 'open');
  const t = todayISO();
  const mes = ui.calMonth[st.id] || monthKey(st.apertura) || monthKey(t);
  const [y, m] = mes.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7; // semana inicia en lunes
  const daysIn = new Date(y, m, 0).getDate();
  const weeks = Math.ceil((lead + daysIn) / 7);
  const cells = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(y, m - 1, 1 - lead + i); const iso = toISO(d);
    const evs = (ev[iso] || []).sort((a, b) => (a.cls === 'open' ? -1 : b.cls === 'open' ? 1 : 0));
    const n = st.apertura ? nTxt(nOf(iso, st.apertura)) : '';
    cells.push(`<div class="cal-cell ${monthKey(iso) !== mes ? 'is-out' : ''} ${iso === t ? 'is-today' : ''} ${iso === st.apertura ? 'is-open' : ''} ${evs.length ? 'has-ev' : ''}">
      <div class="cal-top"><span class="cal-n">${d.getDate()}</span>${evs.length && n ? `<span class="cal-nn">${n}</span>` : ''}</div>
      ${evs.map(e => `<span class="cal-ev ev-${e.cls}" ${e.c ? `style="--c:${safeColor(e.c)}"` : ''} title="${esc(e.t)} · ${fmtDate(iso)}${n ? ` (${n})` : ''}">${esc(e.t)}</span>`).join('')}
    </div>`);
  }
  const months = [...new Set(Object.keys(ev).map(monthKey))].sort();
  return `<div class="cal">
    <div class="cal-head">
      <button class="icon-btn" type="button" data-action="cal-nav" data-d="-1" aria-label="Mes anterior">${ic('chevron', 'flip')}</button>
      <b>${monthName(mes)}</b>
      <button class="icon-btn" type="button" data-action="cal-nav" data-d="1" aria-label="Mes siguiente">${ic('chevron')}</button>
      ${st.apertura && monthKey(st.apertura) !== mes ? `<button class="link-btn" type="button" data-action="cal-nav" data-d="open">Ir al mes de apertura</button>` : ''}
      <span class="cal-legend"><span class="ev-open">Apertura</span><span class="ev-hito">Fecha clave</span><span class="ev-plat" style="--c:var(--accent)">Ingreso de plataforma</span></span>
    </div>
    <div class="cal-grid">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => `<span class="cal-dow">${d}</span>`).join('')}${cells.join('')}</div>
    ${months.length > 1 ? `<p class="cal-foot">Hay fechas en ${months.map(x => monthName(x, false).toLowerCase()).join(', ')}.</p>` : ''}
  </div>`;
}

function gantt(st) {
  const t = todayISO();
  const dated = st.plataformas.filter(p => p.ingreso);
  const all = [...dated.map(p => p.ingreso), t, st.apertura].filter(Boolean).sort();
  if (!st.plataformas.length) return '<div class="empty sm"><p>Agrega plataformas para ver el cronograma.</p></div>';
  const start = addDays(all[0], -2), end = addDays(all[all.length - 1], 3);
  const span = Math.max(1, daysFrom(start, end));
  const pos = iso => Math.max(0, Math.min(100, daysFrom(start, iso) / span * 100));
  const rows = st.plataformas.slice().sort((a, b) => (a.ingreso || '9999').localeCompare(b.ingreso || '9999')).map(p => {
    const s = stats(p.tasks);
    let track;
    if (!p.ingreso) track = '<span class="g-nodate">Sin fecha de ingreso</span>';
    else {
      const l = pos(p.ingreso); const r = st.apertura && st.apertura > p.ingreso ? pos(st.apertura) : l + 2;
      const w = Math.max(r - l, 1.5);
      track = `<div class="g-bar" style="left:${l}%;width:${w}%" title="${esc(p.nombre)}: ingreso ${fmtDate(p.ingreso)}${st.apertura ? ` (${nTxt(nOf(p.ingreso, st.apertura))})` : ''} · ${s.pct}%"><span style="width:${s.pct}%"></span><em>${s.pct}%</em></div>`;
    }
    return `<a class="g-row" href="${platHref(st, p)}" style="--c:${safeColor(p.color)}"><span class="g-label">${sw(p.color)}${esc(p.nombre)}</span><div class="g-track">${track}</div></a>`;
  }).join('');
  const stepDays = Math.max(1, Math.ceil(span / 7 / 7) * 7);
  const ticks = [];
  if (st.apertura) {
    // Marcas cada semana contadas desde la apertura (N, N-7, N-14…)
    for (let d = st.apertura; d >= start; d = addDays(d, -stepDays)) if (d <= end) ticks.push(`<span style="left:${pos(d)}%"><b>${nTxt(nOf(d, st.apertura))}</b>${fmtShort(d)}</span>`);
  } else for (let i = 0; i <= span; i += stepDays) { const d = addDays(start, i); ticks.push(`<span style="left:${pos(d)}%">${fmtShort(d)}</span>`); }
  return `<div class="gantt"><div class="gantt-inner">
    <div class="g-lines">
      ${t >= start && t <= end ? `<div class="g-line today" style="left:${pos(t)}%"><span>Hoy${st.apertura ? ` · ${nTxt(nOf(t, st.apertura))}` : ''}</span></div>` : ''}
      ${st.apertura ? `<div class="g-line open" style="left:${pos(st.apertura)}%"><span>Apertura</span></div>` : ''}
    </div>
    ${rows}
    <div class="g-axis"><span></span><div class="g-ticks">${ticks.join('')}</div></div>
  </div></div>`;
}

/* ---------- Vista: Plataforma ---------- */
function viewPlat(st, p) {
  if (isLocked(p)) return storeNav(st, p) + `<div class="panel empty locked-panel">${ic('lock', 'empty-ic')}<h3>${esc(p.nombre)} aún no está habilitada</h3><p>Por ahora el avance de las aperturas solo considera TI y Comercial. Esta plataforma se habilitará en una próxima versión.</p><a class="btn btn-primary" href="${storeHref(st)}">Volver a la tienda</a></div>`;
  const s = stats(p.tasks);
  const f = ['todos', 'pendientes', 'terminados'].includes(ui.taskFilter) ? ui.taskFilter : 'todos';
  const done = k => k.estado === 'completado' || k.estado === 'na';
  const items = p.tasks.map(k => [k]).filter(([k]) => f === 'todos' || (f === 'terminados' ? done(k) : !done(k)));
  const faltan = s.aplic - s.completado;
  const dA = st.apertura ? daysFrom(todayISO(), st.apertura) : null;
  const abre = dA == null ? '' : dA > 1 ? `; la tienda abre en ${dA} días` : dA === 1 ? '; la tienda abre mañana' : dA === 0 ? '; la tienda abre hoy' : '';
  const sentence = !s.aplic ? 'Aún no hay pasos en esta plataforma.'
    : faltan === 0 ? `Los ${s.aplic} pasos están terminados.`
    : `${s.completado} de ${s.aplic} pasos terminados. ${faltan === 1 ? 'Falta 1' : `Faltan ${faltan}`}${abre}.`;
  const bloq = p.tasks.filter(k => k.estado === 'bloqueado');
  const groups = (!p.subs.length || subTasks(p, '').length ? [''] : []).concat(p.subs.map(x => x.id));
  // Con subdepartamentos se muestra solo el check list del que se elija
  const multi = groups.length > 1;
  const selSid = multi && groups.includes(ui.subSel[p.pid]) ? ui.subSel[p.pid] : groups[0];
  ui.curSub = selSid;
  const scope = multi ? subTasks(p, selSid) : p.tasks;
  ui.nextTask = scope.find(k => k.estado === 'proceso') || scope.find(k => k.estado === 'pendiente');
  const cnt = { todos: scope.length, pendientes: scope.filter(k => !done(k)).length, terminados: scope.filter(done).length };
  return storeNav(st, p) + pageHead({
    title: `${sw(p.color, 'lg')}${esc(p.nombre)}`,
    sub: sentence,
    actions: `<button class="btn" data-action="new-sub" type="button">${ic('layers')}Subdepartamento</button><button class="btn btn-primary" data-action="new-task-full" type="button">${ic('plus')}Agregar paso</button>`,
  }) + `
  <section class="meta-strip" style="--c:${safeColor(p.color)}">
    <div class="ms-prog"><span class="kpi-l">Avance</span><div class="ms-prog-row"><span class="num-lg">${s.pct}%</span>${stackBar(s)}</div></div>
    ${ui.editPlat ? `
      <label class="ms-cell ms-edit"><span class="kpi-l">Fecha de ingreso</span><input type="date" data-change="plat-field" data-field="ingreso" value="${esc(p.ingreso)}"></label>
      <label class="ms-cell ms-edit"><span class="kpi-l">Responsable</span><input data-change="plat-field" data-field="responsable" value="${esc(p.responsable)}" placeholder="Nombre" autocomplete="off"></label>
      <div class="ms-cell ms-act"><button class="btn btn-primary btn-sm" type="button" data-action="edit-plat">Listo</button></div>`
    : `
      <div class="ms-cell"><span class="kpi-l">Ingreso</span><span class="ms-v">${p.ingreso ? `${fmtDate(p.ingreso)} ${nChip(p.ingreso, st.apertura)}` : '—'}</span></div>
      <div class="ms-cell"><span class="kpi-l">Responsable</span><button type="button" class="ms-owner ${p.responsable ? '' : 'is-empty'}" data-action="edit-owner" data-plat="1" title="${p.responsable ? 'Cambiar responsable' : 'Asignar responsable'}">${p.responsable ? `<span class="oc-av sm">${esc(initials(p.responsable))}</span><b>${esc(p.responsable)}</b>` : `${ic('plus')}Asignar`}</button></div>
      <div class="ms-cell"><span class="kpi-l">Apertura</span><span class="ms-v">${fmtDate(st.apertura)}${st.apertura ? ` <span class="n-chip today">Hoy ${nTxt(nOf(todayISO(), st.apertura))}</span>` : ''}</span></div>
      <div class="ms-cell ms-act"><button class="btn btn-ghost btn-sm" type="button" data-action="edit-plat">${ic('edit')}Editar</button></div>`}
  </section>
  ${bloq.length ? `<section class="callout">
    <div class="callout-head">${ic('alert')}<b>${bloq.length === 1 ? '1 paso bloqueado' : `${bloq.length} pasos bloqueados`}</b><span>Necesitan apoyo para avanzar</span></div>
    <ul>${bloq.map(k => { const c = [...k.historial].reverse().find(h => h.tipo === 'comentario' && h.texto); return `<li><button type="button" data-action="goto-task" data-id="${esc(k.id)}"><span class="cl-title">${esc(k.titulo)}</span><span class="cl-note">${c ? `${esc(c.autor.split(' · ')[0])}: ${esc(trunc(c.texto, 150))}` : 'Sin comentario: ábrelo y explica qué falta.'}</span>${ic('chevron', 'chev')}</button></li>`; }).join('')}</ul>
  </section>` : ''}
  ${!multi ? `<section class="plat-owner" style="--c:${safeColor(p.color)}">${ownerCard(p, true)}</section>` : ''}
  ${tip('plat3', 'Toca el círculo de un paso para marcarlo como terminado. Toca el texto del paso para cambiar su estatus, comentar o subir fotos.')}
  ${multi ? `<section class="sub-pick" style="--c:${safeColor(p.color)}">
    <p class="sp-h"><b>Subdepartamentos</b><span>Elige uno para ver solo su check list</span></p>
    <div class="sub-tiles" role="tablist" aria-label="Subdepartamentos">${groups.map(sid => {
      const sb = p.subs.find(x => x.id === sid); const x = stats(subTasks(p, sid)); const on = sid === selSid;
      return `<button type="button" role="tab" aria-selected="${on}" class="sub-tile ${on ? 'is-sel' : ''}" data-action="sel-sub" data-sid="${esc(sid)}">
        <span class="sbt-name">${sb ? esc(sb.nombre) : 'Pasos generales'}</span>
        ${sb ? (sb.responsable ? `<span class="sbt-owner" title="${esc([sb.responsable, sb.rol].filter(Boolean).join(' · '))}"><span class="oc-av sm">${esc(initials(sb.responsable))}</span><b>${esc(sb.responsable)}</b></span>` : `<span class="sbt-owner is-empty" title="${esc(sb.rol || '')}">${ic('user')}Sin responsable</span>`) : '<span class="sbt-rol">Toda la plataforma</span>'}
        <span class="sbt-prog">${x.aplic ? `<span class="num">${x.pct}%</span>${bar(x.pct)}` : '<span class="muted">Sin pasos</span>'}</span>
        <span class="sbt-count">${x.aplic ? `${x.completado} de ${plural(x.aplic, 'paso', 'pasos')}` : ''}${on ? '<b class="sbt-on">Viendo</b>' : ''}</span>
        ${x.bloqueado ? `<span class="flag sbt-flag">${ic('alert')}${x.bloqueado}</span>` : ''}
      </button>`; }).join('')}</div>
  </section>
  ${(() => { const sb = p.subs.find(x => x.id === selSid); const x = stats(subTasks(p, selSid)); return `<section class="sub-banner" data-sub="${esc(selSid)}" style="--c:${safeColor(p.color)}">
    <div class="sbn-text">
      <span class="sbn-kicker">${ic('list')}Estás viendo el check list de</span>
      <h2>${sb ? esc(sb.nombre) : `Pasos generales de ${esc(p.nombre)}`}</h2>
      ${sb ? (sb.rol ? `<p>${ic('list')}${esc(sb.rol)}</p>` : '') : '<p>Pasos de toda la plataforma</p>'}
      ${sb ? ownerCard(sb) : ''}
    </div>
    <div class="sbn-prog"><span class="sbn-pct">${x.pct}<small>%</small></span><div>${bar(x.pct)}<span>${x.completado} de ${plural(x.aplic, 'paso terminado', 'pasos terminados')}</span></div></div>
    ${sb ? `<div class="grp-actions"><button class="icon-btn" type="button" data-action="edit-sub" data-sub-id="${esc(sb.id)}" title="Editar subdepartamento" aria-label="Editar subdepartamento">${ic('edit')}</button><button class="icon-btn danger" type="button" data-action="del-sub" title="Eliminar subdepartamento" aria-label="Eliminar subdepartamento">${ic('trash')}</button></div>` : ''}
  </section>`; })()}` : ''}
  <div class="list-bar">
    <div class="seg" role="tablist" aria-label="Mostrar">${[['todos', 'Todos'], ['pendientes', 'Por hacer'], ['terminados', 'Terminados']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${f === k}" class="${f === k ? 'is-active' : ''}" data-action="task-filter" data-v="${k}">${l}<span class="seg-n">${cnt[k]}</span></button>`).join('')}</div>
    ${p.tasks.length ? `<span class="lb-actions"><button class="btn btn-sm ${ui.selMode ? 'btn-primary' : 'btn-ghost'}" type="button" data-action="sel-mode">${ic('check')}${ui.selMode ? 'Seleccionando…' : 'Seleccionar varios'}</button>` : ''}${p.tasks.length ? `<button class="btn btn-ghost btn-sm" type="button" data-action="${ui.open.size ? 'collapse-all' : 'expand-all'}">${ic(ui.open.size ? 'collapse' : 'expand')}${ui.open.size ? 'Contraer' : 'Expandir'}</button></span>` : ''}
  </div>
  ${!p.tasks.length && !p.subs.length && canLoadTpl(p) ? `<div class="panel empty">${ic('list', 'empty-ic')}<h3>Esta plataforma aún no tiene pasos</h3><p>Agrégalos con el botón Agregar paso o carga la plantilla de ${esc(p.nombre)}.</p><button class="btn btn-primary" type="button" data-action="load-tpl">Cargar plantilla</button></div>` : ''}
  <div class="task-list ${multi ? 'is-sub' : ''} ${ui.selMode ? 'is-selecting' : ''}" style="--c:${safeColor(p.color)}">${multi ? taskGroup(st, p, selSid, items, true, true) : groups.map(sid => taskGroup(st, p, sid, items, false)).join('')}</div>
  ${ui.selMode ? `<div class="bulk-bar" role="toolbar" aria-label="Acciones para los pasos seleccionados">
    <span class="bb-count"><b>${ui.sel.size}</b> ${ui.sel.size === 1 ? 'paso seleccionado' : 'pasos seleccionados'}</span>
    <button class="btn btn-sm" type="button" data-action="sel-all">Seleccionar todos</button>
    <span class="bb-sep"></span>
    ${['completado', 'proceso', 'pendiente', 'na'].map(e => `<button class="btn btn-sm bb-st" type="button" data-action="bulk-status" data-v="${e}" ${ui.sel.size ? '' : 'disabled'}>${stIcon(e)}${STATUS[e].label}</button>`).join('')}
    <button class="icon-btn" type="button" data-action="sel-mode" aria-label="Terminar selección" title="Terminar selección">${ic('x')}</button>
  </div>` : ''}`;
}
/* Contacto del responsable de un subdepartamento: nombre, correo y teléfono (enlaces) */
function subContact(sb) {
  const tel = String(sb.telefono || '').replace(/[^0-9+]/g, '');
  return [
    sb.correo ? `<a class="sc-link" href="mailto:${esc(sb.correo)}" title="Escribir a ${esc(sb.correo)}">${ic('mail')}${esc(sb.correo)}</a>` : '',
    tel ? `<a class="sc-link" href="tel:${esc(tel)}" title="Llamar">${ic('phone')}${esc(sb.telefono)}</a>` : '',
  ].filter(Boolean).join('');
}
/* Tarjeta "¿Quién atiende este check list?" en la banda del subdepartamento */
function ownerCard(sb, plat = false) {
  const pa = plat ? ' data-plat="1"' : '';
  if (!sb.responsable) return `<div class="owner-card is-empty">
      <span class="oc-av">${ic('user')}</span>
      <span class="oc-txt"><small>Responsable</small><b>Sin asignar</b><span class="oc-sub">¿Quién atiende este check list?</span></span>
      <button class="btn btn-primary btn-sm oc-btn" type="button" data-action="edit-owner"${pa}>${ic('plus')}Asignar responsable</button>
    </div>`;
  return `<div class="owner-card">
      <span class="oc-av">${esc(initials(sb.responsable))}</span>
      <span class="oc-txt"><small>Responsable</small><b>${esc(sb.responsable)}</b>${sb.correo || sb.telefono ? `<span class="oc-links">${subContact(sb)}</span>` : '<span class="oc-sub">Sin correo ni teléfono</span>'}</span>
      <button class="btn btn-ghost btn-sm oc-btn" type="button" data-action="edit-owner"${pa} aria-label="Cambiar responsable de ${esc(sb.nombre)}">${ic('edit')}Cambiar</button>
    </div>`;
}
/* Personas ya usadas para el mismo subdepartamento (en otras tiendas o en la plantilla) */
/* El mismo subdepartamento (o la misma plataforma) en otra tienda */
const ownerTwin = (t, p, sb) => { const q = getPlat(t, p.pid); return !q ? null : sb === p ? q : q.subs.find(x => x.id === sb.id); };
function ownerSuggestions(sid, pid = '') {
  if (pid) { const seen = new Map(); S.tiendas.forEach(t => { const x = t.plataformas.find(q => q.pid === pid); const n = (x?.responsable || '').trim(); if (n && !seen.has(norm(n))) seen.set(norm(n), { responsable: n, correo: x.correo || '', telefono: x.telefono || '' }); }); return [...seen.values()]; }
  const seen = new Map();
  const add = x => { const n = (x?.responsable || '').trim(); if (!n) return; const key = norm(n); const prev = seen.get(key); seen.set(key, { responsable: n, correo: x.correo || prev?.correo || '', telefono: x.telefono || prev?.telefono || '' }); };
  S.catalogo.forEach(c => (c.subs || []).filter(x => x.id === sid).forEach(add));
  S.tiendas.forEach(t => t.plataformas.forEach(p => p.subs.filter(x => x.id === sid).forEach(add)));
  return [...seen.values()];
}
let ownerCtx = null;
function openOwnerDlg(st, p, sb) {
  ownerCtx = { st, p, sb };
  const f = $('#ownerForm'); f.reset();
  $('#ownerDlg').style.setProperty('--c', safeColor(p.color));
  $('#ownerTitle').textContent = `¿Quién atiende ${sb.nombre}?`;
  $('#ownerLead').textContent = sb === p ? `${st.nombre} · Toda la plataforma` : `${st.nombre} · ${p.nombre}${sb.rol ? ` · Rol: ${sb.rol}` : ''}`;
  f.responsable.value = sb.responsable || ''; f.correo.value = sb.correo || ''; f.telefono.value = sb.telefono || '';
  const me = Pref.get('ap-user').trim();
  const sug = sb === p ? ownerSuggestions('', p.pid) : ownerSuggestions(sb.id);
  if (me && !sug.some(x => norm(x.responsable) === norm(me))) sug.unshift({ responsable: me, correo: '', telefono: '', yo: true });
  $('#ownerSugBox').hidden = !sug.length;
  $('#ownerSug').innerHTML = sug.map((x, i) => `<button type="button" class="person-chip" data-i="${i}" aria-pressed="${norm(x.responsable) === norm(sb.responsable)}"><span class="oc-av sm">${esc(initials(x.responsable))}</span><span><b>${esc(x.responsable)}${x.yo ? ' (yo)' : ''}</b>${x.correo || x.telefono ? `<small>${esc(x.correo || x.telefono)}</small>` : ''}</span></button>`).join('');
  $('#ownerSug').onclick = e => {
    const b = e.target.closest('.person-chip'); if (!b) return;
    const x = sug[+b.dataset.i];
    f.responsable.value = x.responsable; f.correo.value = x.correo; f.telefono.value = x.telefono;
    $$('#ownerSug .person-chip').forEach(c => c.setAttribute('aria-pressed', c === b)); syncOwner();
  };
  const otras = S.tiendas.filter(t => t !== st).map(t => ownerTwin(t, p, sb)).filter(x => x && !x.responsable).length;
  $('#ownerAllLine').hidden = !otras;
  $('#ownerAllLabel').textContent = `Asignarlo también en ${plural(otras, 'otra tienda', 'otras tiendas')} donde ${sb.nombre} no tiene responsable`;
  f.todas.checked = false;
  $('#ownerClear').hidden = !sb.responsable;
  syncOwner();
  $('#ownerDlg').showModal(); (sug.length && !sb.responsable ? $('#ownerSug .person-chip') : f.responsable)?.focus();
}
function syncOwner() {
  const f = $('#ownerForm'); const n = f.responsable.value.trim();
  const extra = [f.correo.value.trim(), f.telefono.value.trim()].filter(Boolean).join(' · ');
  $('#ownerPrev').innerHTML = `<span class="oc-av">${n ? esc(initials(n)) : ic('user')}</span><span class="oc-txt"><small>Así se verá</small><b>${n ? esc(n) : 'Escribe un nombre'}</b>${extra ? `<span class="oc-sub">${esc(extra)}</span>` : ''}</span>`;
  $('#ownerPrev').classList.toggle('is-empty', !n);
}
$('#ownerForm').addEventListener('input', e => { if (e.target.name !== 'todas') { $$('#ownerSug .person-chip').forEach(c => c.setAttribute('aria-pressed', 'false')); syncOwner(); } });
$('#ownerForm').addEventListener('submit', e => {
  const v = e.submitter?.value; if (v !== 'ok' && v !== 'clear') return;
  const f = e.target; const { st, p, sb } = ownerCtx;
  const data = v === 'clear' ? { responsable: '', correo: '', telefono: '' } : { responsable: f.responsable.value.trim(), correo: f.correo.value.trim(), telefono: f.telefono.value.trim() };
  if (v === 'ok' && !data.responsable) { e.preventDefault(); f.responsable.focus(); return toast('Escribe el nombre del responsable', true); }
  Object.assign(sb, data, { editado: Date.now() });
  log(st, p.pid, v === 'clear' ? `Quitó el responsable de ${sb.nombre}` : `Asignó a ${data.responsable} como responsable de ${sb.nombre}`);
  let n = 0;
  if (v === 'ok' && f.todas.checked) S.tiendas.forEach(t => { if (t === st) return; const x = ownerTwin(t, p, sb); if (x && !x.responsable) { Object.assign(x, data, { editado: Date.now() }); log(t, p.pid, `Asignó a ${data.responsable} como responsable de ${sb.nombre}`); n++; } });
  commit();
  toast(v === 'clear' ? 'Responsable quitado' : `${data.responsable} quedó como responsable de ${sb.nombre}${n ? ` en esta y ${plural(n, 'otra tienda', 'otras tiendas')}` : ''}`);
});
function canLoadTpl(p) { const c = S.catalogo.find(x => x.id === p.pid); return !!c && (c.plantilla.length || c.subs.length); }
function taskGroup(st, p, sid, items, multi, noHead = false) {
  const sb = p.subs.find(x => x.id === sid);
  const all = subTasks(p, sid); const s = stats(all);
  const list = items.filter(([k]) => (k.sub || '') === sid);
  let n = 0; const num = new Map(all.map(k => [k.id, ++n]));
  const head = !noHead && (sb || multi) ? `<header class="grp-head">
      <div class="grp-title"><b>${sb ? esc(sb.nombre) : 'Pasos generales'}</b>${sb ? (sb.rol ? `<span>${ic('user')}${esc(sb.rol)}</span>` : '') : `<span>Toda la plataforma</span>`}${sb?.responsable ? `<span>${esc(sb.responsable)}</span>` : ''}</div>
      <div class="grp-prog"><span class="c-count">${s.completado}/${s.aplic}</span>${bar(s.pct)}<span class="num">${s.pct}%</span></div>
      ${sb ? `<div class="grp-actions"><button class="icon-btn" type="button" data-action="edit-sub" title="Editar subdepartamento" aria-label="Editar subdepartamento">${ic('edit')}</button><button class="icon-btn danger" type="button" data-action="del-sub" title="Eliminar subdepartamento" aria-label="Eliminar subdepartamento">${ic('trash')}</button></div>` : '<div class="grp-actions"></div>'}
    </header>` : '';
  return `<section class="group" data-sub="${esc(sid)}" style="--c:${safeColor(p.color)}">
    ${head}
    ${list.length ? `<div class="tasks">${list.map(([k]) => taskItem(st, p, k, num.get(k.id))).join('')}</div>` : `<p class="group-empty">${all.length ? (ui.taskFilter === 'terminados' ? 'Aún no hay pasos terminados aquí.' : 'No queda nada por hacer aquí.') : 'Sin pasos todavía.'}</p>`}
    <form class="add-row" data-form="quick-add" autocomplete="off">
      ${ic('plus')}<input name="titulo" placeholder="Agregar un paso${sb ? ` a ${esc(sb.nombre)}` : ''}…   (opcional: Paso | Responsable | N-5)" aria-label="Nuevo paso${sb ? ` en ${esc(sb.nombre)}` : ''}">
      <button class="btn btn-sm" type="submit">Agregar</button>
    </form>
  </section>`;
}
function taskItem(st, p, k, n) {
  const open = ui.open.has(k.id);
  const comments = k.historial.filter(h => h.tipo === 'comentario');
  const late = k.limite && k.limite < todayISO() && k.estado !== 'completado' && k.estado !== 'na';
  const nImgs = k.imagenes.length + comments.reduce((a, h) => a + (h.imagenes?.length || 0), 0);
  const last = comments[comments.length - 1];
  const doneBy = k.estado === 'completado' ? [...k.historial].reverse().find(h => h.tipo === 'estado' && h.a === 'completado') : null;
  const meta = [
    doneBy && `<span class="ok">${ic('check')}${esc(doneBy.autor.split(' · ')[0])}, ${fmtShort(toISO(new Date(doneBy.fecha)))}</span>`,
    k.responsable && `<span>${ic('user')}${esc(k.responsable)}</span>`,
    k.limite && k.estado !== 'completado' && `<span class="${late ? 'late' : ''}">${ic('calendar')}${late ? 'Venció ' : ''}${fmtShort(k.limite)}${st.apertura ? ` · ${nTxt(nOf(k.limite, st.apertura))}` : ''}</span>`,
  ].filter(Boolean).join('');
  const isNext = ui.nextTask === k && ui.taskFilter !== 'terminados';
  const tickLabel = k.estado === 'completado' ? 'Quitar la marca de terminado' : 'Marcar como terminado';
  return `<article class="task is-${k.estado} ${open ? 'is-open' : ''} ${ui.selMode && ui.sel.has(k.id) ? 'is-picked' : ''}" data-task="${esc(k.id)}">
    <div class="task-row">
      <button class="st-btn" type="button" data-action="toggle-done" aria-pressed="${k.estado === 'completado'}" title="${tickLabel}" aria-label="${tickLabel}: ${esc(k.titulo)}">${stIcon(k.estado)}</button>
      <button class="task-main" type="button" data-action="toggle-open" aria-expanded="${open}">
        <span class="task-n">${pad(n)}</span>
        <span class="task-text">
          <span class="task-title">${esc(k.titulo)}</span>
          ${meta ? `<span class="task-meta">${meta}</span>` : ''}
          ${!open && last && !['completado', 'na'].includes(k.estado) ? `<span class="task-last">${ic('comment')}<b>${esc(last.autor.split(' · ')[0])}:</b> ${esc(trunc(last.texto || 'adjuntó una foto', 140))}<em>${rel(last.fecha)}</em></span>` : ''}
        </span>
        <span class="task-side">
          ${isNext ? '<span class="next">Siguiente</span>' : ''}
          ${['proceso', 'bloqueado', 'na'].includes(k.estado) ? stTag(k.estado) : ''}
          ${comments.length ? `<span class="count" title="${plural(comments.length, 'comentario', 'comentarios')}">${ic('comment')}${comments.length}</span>` : ''}
          ${nImgs ? `<span class="count" title="${plural(nImgs, 'foto', 'fotos')}">${ic('image')}${nImgs}</span>` : ''}
          ${ic('chevron', 'chev')}
        </span>
      </button>
      <button class="icon-btn task-edit" type="button" data-action="edit-task" title="Editar paso" aria-label="Editar: ${esc(k.titulo)}">${ic('edit')}</button>
    </div>
    ${open ? taskBody(k) : ''}
  </article>`;
}
function taskBody(k) {
  const ap = getStore(route().tid)?.apertura;
  let imgIdx = k.imagenes.length;
  const hist = k.historial.map(h => {
    const who = h.autor.split(' · ');
    if (h.tipo === 'estado') return `<li class="h-event">${stIcon(h.a)}<span><b>${esc(who[0])}</b> cambió el estatus a <b>${STATUS[h.a]?.label || esc(h.a)}</b></span><time title="${fmtDateTime(h.fecha)}">${rel(h.fecha)}</time></li>`;
    const imgs = (h.imagenes || []).map(id => `<button class="thumb sm" type="button" data-action="view-img" data-i="${imgIdx++}"><img data-img="${esc(id)}" alt=""></button>`).join('');
    return `<li class="h-comment"><span class="avatar sm">${esc(initials(who[0]))}</span><div class="h-bubble"><div class="h-top"><b>${esc(who[0])}</b>${who[1] ? `<span>${esc(who.slice(1).join(' · '))}</span>` : ''}<time title="${fmtDateTime(h.fecha)}">${rel(h.fecha)}</time></div>${h.texto ? `<p>${esc(h.texto)}</p>` : ''}${imgs ? `<div class="gallery">${imgs}</div>` : ''}</div></li>`;
  }).join('');
  const pend = ui.pending[k.id] || [];
  return `<div class="task-body">
    <div class="tb-info">
      ${k.descripcion ? `<p class="task-desc">${esc(k.descripcion)}</p>` : ''}
      <div class="tb-chips">
        <button type="button" class="info-chip ${k.responsable ? '' : 'is-empty'}" data-action="edit-task" data-focus="responsable" title="Cambiar responsable">${ic('user')}<span><small>Responsable</small>${k.responsable ? esc(k.responsable) : 'Agregar'}</span></button>
        <button type="button" class="info-chip ${k.limite ? '' : 'is-empty'}" data-action="edit-task" data-focus="plazo" title="Cambiar fecha límite">${ic('calendar')}<span><small>Fecha límite</small>${k.limite ? `${fmtDate(k.limite)}${ap ? ` · ${nTxt(nOf(k.limite, ap))}` : ''}` : 'Agregar'}</span></button>
        <button class="btn btn-sm tb-edit" type="button" data-action="edit-task">${ic('edit')}Editar paso</button>
      </div>
    </div>
    <div class="tb-sec">
      <span class="tb-label">Estatus</span>
      <div class="st-seg" role="group" aria-label="Cambiar estatus">${STATUS_KEYS.map(s => `<button type="button" class="st-opt ${k.estado === s ? 'is-on' : ''}" data-action="set-status" data-v="${s}" aria-pressed="${k.estado === s}" title="${STATUS[s].hint}">${stIcon(s)}<span>${STATUS[s].label}</span></button>`).join('')}</div>
    </div>
    <div class="tb-sec">
      <span class="tb-label">Seguimiento</span>
      <div class="tb-col">
        ${hist ? `<ol class="history">${hist}</ol>` : ''}
        <form class="composer" data-form="comment">
          <textarea name="texto" rows="2" placeholder="Escribe un comentario: qué falta, qué se hizo o a quién se escaló">${esc(ui.drafts[k.id] || '')}</textarea>
          ${pend.length ? `<div class="thumbs">${pend.map(x => `<div class="thumb sm"><img src="${x.data}" alt=""><button class="rm" type="button" data-action="rm-pending" data-id="${x.id}" aria-label="Quitar">${ic('x')}</button></div>`).join('')}</div>` : ''}
          <div class="composer-foot">
            <label class="btn btn-ghost btn-sm" title="Adjuntar foto (también puedes pegarla con Ctrl+V)">${ic('clip')}Adjuntar<input type="file" accept="image/*" multiple data-change="comment-img" hidden></label>
            <label class="btn btn-ghost btn-sm cam-only" title="Tomar foto con la cámara">${ic('camera')}Foto<input type="file" accept="image/*" capture="environment" data-change="comment-img" hidden></label>
            ${SpeechRec ? `<button class="btn btn-ghost btn-sm dictate-btn" type="button" data-action="dictate" title="Dictar el comentario con tu voz">${ic('mic')}<span>Dictar</span></button>` : ''}
            <span class="as">Como ${esc(author())}</span>
            <button class="btn btn-primary btn-sm" type="submit">Comentar</button>
          </div>
        </form>
      </div>
    </div>
    <div class="tb-sec">
      <span class="tb-label">Fotos</span>
      <div class="gallery">${k.imagenes.map((id, i) => `<div class="thumb"><button class="thumb-btn" type="button" data-action="view-img" data-i="${i}" aria-label="Ver foto ${i + 1}"><img data-img="${esc(id)}" alt=""></button><button class="rm" type="button" data-action="rm-task-img" data-id="${esc(id)}" aria-label="Quitar foto">${ic('x')}</button></div>`).join('')}
        <label class="thumb add cam-only" title="Tomar foto">${ic('camera')}<span>Cámara</span><input type="file" accept="image/*" capture="environment" data-change="task-img" hidden></label><label class="thumb add" title="Subir foto">${ic('image')}<span>Subir</span><input type="file" accept="image/*" multiple data-change="task-img" hidden></label></div>
    </div>
    <div class="tb-foot">
      <span class="tb-facts"><span>${ic('clock')}Actualizado ${rel(k.actualizado)}</span></span>
      <span class="tb-actions">
        <button class="icon-btn" type="button" data-action="move" data-d="-1" title="Subir" aria-label="Subir paso">${ic('up')}</button>
        <button class="icon-btn" type="button" data-action="move" data-d="1" title="Bajar" aria-label="Bajar paso">${ic('down')}</button>
        <button class="btn btn-ghost btn-sm danger" type="button" data-action="del-task">${ic('trash')}Eliminar</button>
      </span>
    </div>
  </div>`;
}
const pillCls = e => ({ proceso: 'info', bloqueado: 'danger', completado: 'done', na: '' }[e] ?? '');
const taskImages = k => [...k.imagenes, ...k.historial.flatMap(h => h.imagenes || [])];

/* ---------- Vista: Plantillas ---------- */
function viewTemplates() {
  return pageHead({
    title: 'Plantillas',
    sub: 'El check list base de cada plataforma. Se carga al dar de alta una tienda; cambiarlo no modifica las tiendas ya creadas.',
    actions: `<button class="btn btn-primary" type="button" data-action="add-cat">${ic('plus')}Nueva plataforma</button>`,
  }) + `
  <div class="tpl-grid">${S.catalogo.map(c => `
    <section class="panel tpl-card" data-cat="${esc(c.id)}" style="--c:${safeColor(c.color)}">
      <div class="tpl-head">
        <label class="color-pick" title="Color de la plataforma">${sw(c.color, 'lg')}<input type="color" value="${safeColor(c.color)}" data-change="cat-color" aria-label="Color"></label>
        <input class="tpl-name" value="${esc(c.nombre)}" data-change="cat-name" aria-label="Nombre de la plataforma">
        <span class="muted tpl-uses">${plural(S.tiendas.filter(t => getPlat(t, c.id)).length, 'tienda', 'tiendas')}</span>
        <button class="icon-btn danger" type="button" data-action="del-cat" title="Eliminar plataforma" aria-label="Eliminar plataforma">${ic('trash')}</button>
      </div>
      <div class="tpl-body">
        <label class="tpl-block"><span class="tb-label">Pasos generales <em>${(c.plantilla || []).length}</em></span>
          <textarea data-change="cat-steps" rows="5" placeholder="Un paso por línea">${esc((c.plantilla || []).map(tplToLine).join('\n'))}</textarea></label>
        <div class="tpl-block"><span class="tb-label">Subdepartamentos <em>${(c.subs || []).length}</em></span>
          ${(c.subs || []).map(s => `<div class="tpl-sub" data-tsub="${esc(s.id)}">
            <div class="tpl-sub-head">
              <input class="tpl-sub-name" value="${esc(s.nombre)}" data-change="tsub-name" aria-label="Nombre del subdepartamento" placeholder="Nombre">
              <input class="tpl-sub-rol" value="${esc(s.rol)}" data-change="tsub-rol" aria-label="Rol" placeholder="Rol que lo atiende">
              <input class="tpl-sub-rol" value="${esc(s.responsable || '')}" data-change="tsub-resp" aria-label="Responsable" placeholder="Nombre del responsable">
              <input class="tpl-sub-rol" type="email" value="${esc(s.correo || '')}" data-change="tsub-mail" aria-label="Correo del responsable" placeholder="Correo (opcional)">
              <input class="tpl-sub-rol" type="tel" value="${esc(s.telefono || '')}" data-change="tsub-tel" aria-label="Teléfono del responsable" placeholder="Teléfono (opcional)">
              <button class="icon-btn danger" type="button" data-action="del-tsub" title="Quitar subdepartamento" aria-label="Quitar subdepartamento">${ic('x')}</button>
            </div>
            <textarea data-change="tsub-steps" rows="3" placeholder="Pasos de ${esc(s.nombre)}, uno por línea" aria-label="Pasos de ${esc(s.nombre)}">${esc(s.plantilla.map(tplToLine).join('\n'))}</textarea>
          </div>`).join('')}
          <button class="link-btn" type="button" data-action="add-tsub">${ic('plus')}Agregar subdepartamento</button>
        </div>
      </div>
    </section>`).join('')}
  </div>`;
}

/* ---------- Acciones ---------- */
function ctx(el) {
  const r = route();
  const st = r.tid ? getStore(r.tid) : null;
  const p = st && r.pid ? getPlat(st, r.pid) : null;
  const li = el.closest('[data-task]');
  const k = p && li ? p.tasks.find(t => t.id === li.dataset.task) : null;
  const sid = el.closest('[data-sub]')?.dataset.sub ?? '';
  const sb = p ? p.subs.find(x => x.id === sid) : null;
  return { r, st, p, k, li, sid, sb };
}

function setStatus(st, p, k, estado) {
  if (!STATUS[estado] || k.estado === estado) return;
  const before = stats(p.tasks).pct;
  k.historial.push({ id: uid('h'), tipo: 'estado', autor: author(), de: k.estado, a: estado, fecha: Date.now() });
  k.estado = estado; k.actualizado = Date.now();
  if (estado === 'completado') ui.justDone = k.id;
  log(st, p.pid, `“${trunc(k.titulo, 60)}” → ${STATUS[estado].label}`);
  if (estado === 'bloqueado') { ui.open.add(k.id); ui.focusComposer = k.id; toast('Deja un comentario con lo que lo bloquea'); }
  const after = stats(p.tasks).pct;
  if (after === 100 && before < 100) { log(st, p.pid, `${p.nombre} completó su check list`); toast(`${p.nombre} completó su check list`); setTimeout(() => confetti(stats(allTasks(st)).pct === 100), 120); }
  if (stats(allTasks(st)).pct === 100 && before < 100) toast(`${st.nombre} tiene su check list completo`);
  commit();
}

main.addEventListener('click', async e => {
  const el = e.target.closest('[data-action]'); if (!el) return;
  const a = el.dataset.action; const { st, p, k, sb } = ctx(el);
  switch (a) {
    case 'new-sub': return openSubDlg(st, p);
    case 'edit-sub': return openSubDlg(st, p, sb);
    case 'edit-owner': return el.dataset.plat ? openOwnerDlg(st, p, p) : sb && openOwnerDlg(st, p, sb);
    case 'del-sub': {
      const ks = subTasks(p, sb.id);
      const v = await ask('Eliminar subdepartamento', `${sb.nombre} tiene ${plural(ks.length, 'paso', 'pasos')}. Puedes mover sus pasos a “General de ${p.nombre}” o eliminarlos junto con sus comentarios e imágenes.`,
        [{ label: 'Cancelar' }, ...(ks.length ? [{ label: 'Eliminar con sus pasos', value: 'all', cls: 'danger' }, { label: 'Mover pasos a General', value: 'move', cls: 'primary' }] : [{ label: 'Eliminar', value: 'all', cls: 'danger' }])]);
      if (!v) return;
      if (v === 'move') ks.forEach(x => { x.sub = ''; x.actualizado = Date.now(); });
      else { dropImgs(ks.flatMap(taskImages)); st.borrados.push(...ks.map(x => x.id)); p.tasks = p.tasks.filter(x => !ks.includes(x)); }
      p.subs = p.subs.filter(x => x !== sb); p.editado = Date.now();
      log(st, p.pid, `Quitó el subdepartamento ${sb.nombre}`); return commit();
    }
    case 'new-store': return openStoreDlg();
    case 'view-3d': return open3D(st);
    case 'edit-store': return openStoreDlg(st);
    case 'home-filter': ui.homeFilter = el.dataset.v; return render();
    case 'home-month': ui.homeMonth = el.dataset.v; return render();
    case 'clear-filters': ui.plaza = ''; ui.homeMonth = ''; ui.q = ''; return render();
    case 'month-scope': ui.monthScope = el.dataset.v; return render();
    case 'plaza-filter': ui.plaza = el.dataset.v; return render();
    case 'filters-open': ui.filtersOpen = true; return render();
    case 'filters-close': ui.filtersOpen = false; return render();
    case 'dictate': return dictate(el);
    case 'cal-nav': {
      const cur = ui.calMonth[st.id] || monthKey(st.apertura) || monthKey(todayISO());
      ui.calMonth[st.id] = el.dataset.d === 'open' ? monthKey(st.apertura) : addMonths(cur, Number(el.dataset.d)); return render();
    }
    case 'task-filter': ui.taskFilter = el.dataset.v; return render();
    case 'expand-all': p.tasks.forEach(t => ui.open.add(t.id)); return render();
    case 'collapse-all': ui.open.clear(); return render();
    case 'mail-summary': return openMailDlg(st);
    case 'copy-summary': return copyText(summary(st), 'Resumen copiado: pégalo en Teams, correo o WhatsApp');
    case 'export-store': return exportData([st], `apertura_${st.cr}_${todayISO()}.json`);
    case 'csv-store': return exportCSV(st);
    case 'del-store': {
      const ok = await ask('Eliminar tienda', `Se eliminará ${st.nombre} (CR ${st.cr}) con todos sus pasos, comentarios e imágenes. No se puede deshacer; exporta un respaldo antes si lo necesitas.`, [{ label: 'Cancelar' }, { label: 'Eliminar tienda', value: true, cls: 'danger' }]);
      if (!ok) return;
      dropImgs(everyTask(st).flatMap(taskImages));
      S.tiendas = S.tiendas.filter(t => t !== st); save(); location.hash = '#/'; return toast('Tienda eliminada');
    }
    case 'load-tpl': {
      const c = S.catalogo.find(x => x.id === p.pid);
      p.tasks.push(...c.plantilla.map(t => taskFromTpl(t, st.apertura)));
      c.subs.filter(cs => !p.subs.some(x => x.id === cs.id)).forEach(cs => addSubTo(p, cs, true, st.apertura));
      log(st, p.pid, `Cargó la plantilla de ${p.nombre}`); return commit();
    }
    case 'new-task-full': return openTaskDlg(st, p, null, ui.curSub || '');
    case 'sel-mode': ui.selMode = !ui.selMode; ui.sel.clear(); if (ui.selMode) ui.open.clear(); return render();
    case 'sel-all': { const vis = $$('.task-list [data-task]', main).map(x => x.dataset.task); const all = vis.every(id => ui.sel.has(id)); vis.forEach(id => all ? ui.sel.delete(id) : ui.sel.add(id)); return render(); }
    case 'bulk-status': {
      const ids = [...ui.sel]; const e2 = el.dataset.v; if (!ids.length) return;
      const before = stats(p.tasks).pct; let n = 0;
      ids.forEach(id => { const t2 = p.tasks.find(x => x.id === id); if (!t2 || t2.estado === e2) return; t2.historial.push({ id: uid('h'), tipo: 'estado', autor: author(), de: t2.estado, a: e2, fecha: Date.now() }); t2.estado = e2; t2.actualizado = Date.now(); n++; });
      log(st, p.pid, `Marcó ${plural(n, 'paso', 'pasos')} como ${STATUS[e2].label.toLowerCase()}`);
      ui.selMode = false; ui.sel.clear(); commit();
      const after = stats(p.tasks).pct;
      if (after === 100 && before < 100) { log(st, p.pid, `${p.nombre} completó su check list`); save(); setTimeout(() => confetti(stats(allTasks(st)).pct === 100), 120); }
      return toast(`${plural(n, 'paso actualizado', 'pasos actualizados')} a ${STATUS[e2].label.toLowerCase()}`);
    }
    case 'home-view': Pref.set('ap-home-view', el.dataset.v === 'lista' ? 'lista' : ''); return render();
    case 'toggle-open': if (ui.selMode) { ui.sel.has(k.id) ? ui.sel.delete(k.id) : ui.sel.add(k.id); return render(); }
      if (ui.open.has(k.id)) ui.open.delete(k.id); else { ui.open.add(k.id); ui.justOpened = k.id; } return render();
    case 'set-status': return setStatus(st, p, k, el.dataset.v);
    case 'edit-plat': ui.editPlat = !ui.editPlat; return render();
    case 'toggle-plat': ui.selPlat = ui.selPlat === el.dataset.pid ? null : el.dataset.pid; render(); $('.pl-detail', main)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return;
    case 'goto-blocked': { const gp = getPlat(st, el.dataset.pid); const gk = gp?.tasks.find(x => x.id === el.dataset.id); if (gk) { ui.subSel[gp.pid] = gk.sub || ''; ui.open.add(gk.id); ui.taskFilter = 'todos'; } location.hash = platHref(st, gp); return; }
    case 'sel-sub': ui.subSel[p.pid] = el.dataset.sid; ui.open.clear(); ui.taskFilter = 'todos'; return render();
    case 'goto-task': {
      const gk = p.tasks.find(x => x.id === el.dataset.id); if (gk) ui.subSel[p.pid] = gk.sub || '';
      ui.taskFilter = 'todos'; ui.open.add(el.dataset.id); render();
      const li = $(`[data-task="${CSS.escape(el.dataset.id)}"]`, main); li?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return;
    }
    case 'help': return openHelp();
    case 'hide-tip': Pref.set('ap-tip-' + el.dataset.v, '1'); return render();
    case 'toggle-done': return setStatus(st, p, k, k.estado === 'completado' ? 'pendiente' : 'completado');
    case 'edit-task': return openTaskDlg(st, p, k, '', el.dataset.focus);
    case 'move': {
      const i = p.tasks.indexOf(k); const j = i + Number(el.dataset.d);
      if (j < 0 || j >= p.tasks.length) return;
      [p.tasks[i], p.tasks[j]] = [p.tasks[j], p.tasks[i]]; k.actualizado = Date.now(); return commit();
    }
    case 'del-task': {
      const ok = await ask('Eliminar paso', `“${k.titulo}” se eliminará junto con sus comentarios e imágenes.`, [{ label: 'Cancelar' }, { label: 'Eliminar', value: true, cls: 'danger' }]);
      if (!ok) return;
      dropImgs(taskImages(k)); p.tasks.splice(p.tasks.indexOf(k), 1); st.borrados.push(k.id);
      log(st, p.pid, `Eliminó el paso “${trunc(k.titulo, 60)}”`); return commit();
    }
    case 'view-img': return openLightbox(taskImages(k), Number(el.dataset.i) || 0);
    case 'rm-task-img': {
      const id = el.dataset.id; k.imagenes = k.imagenes.filter(x => x !== id); dropImgs([id]); k.actualizado = Date.now(); return commit();
    }
    case 'rm-pending': ui.pending[k.id] = (ui.pending[k.id] || []).filter(x => x.id !== el.dataset.id); return render();
    case 'add-tsub': {
      const c = S.catalogo.find(x => x.id === el.closest('[data-cat]').dataset.cat);
      const s = { id: uid('s'), nombre: 'Nuevo subdepartamento', rol: '', plantilla: [] };
      c.subs.push(s); commit(); const inp = $(`[data-tsub="${s.id}"] .tpl-sub-name`); inp?.focus(); inp?.select(); return;
    }
    case 'del-tsub': {
      const c = S.catalogo.find(x => x.id === el.closest('[data-cat]').dataset.cat);
      c.subs = c.subs.filter(x => x.id !== el.closest('[data-tsub]').dataset.tsub); return commit();
    }
    case 'add-cat': {
      const c = { id: uid('p'), nombre: 'Nueva plataforma', color: PALETTE[S.catalogo.length % PALETTE.length], plantilla: [], subs: [] };
      S.catalogo.push(c); commit(); const inp = $(`[data-cat="${c.id}"] .tpl-name`); inp?.focus(); inp?.select(); return;
    }
    case 'del-cat': {
      const c = S.catalogo.find(x => x.id === el.closest('[data-cat]').dataset.cat);
      const ok = await ask('Eliminar plantilla', `Se quitará ${c.nombre} del catálogo. Las tiendas que ya la tienen la conservan con sus pasos.`, [{ label: 'Cancelar' }, { label: 'Eliminar', value: true, cls: 'danger' }]);
      if (!ok) return; S.catalogo = S.catalogo.filter(x => x !== c); return commit();
    }
  }
});

main.addEventListener('toggle', e => { const d = e.target; if (d.matches?.('details[data-toggle]')) ui[d.dataset.toggle] = d.open; }, true);
main.addEventListener('change', async e => {
  const el = e.target.closest('[data-change]'); if (!el) return;
  const a = el.dataset.change; const { st, p, k } = ctx(el);
  if (a === 'status') return setStatus(st, p, k, el.value);
  if (a === 'plat-field') {
    const f = el.dataset.field; const v = el.value.trim();
    if (p[f] === v) return;
    p[f] = v; p.editado = Date.now();
    log(st, p.pid, f === 'ingreso' ? `Fecha de ingreso de ${p.nombre}: ${fmtDate(v)}` : `Responsable de ${p.nombre}: ${v || '—'}`);
    return commit();
  }
  if (a === 'task-img' || a === 'comment-img') {
    const imgs = await filesToImgs(el.files); el.value = '';
    if (!imgs.length) return;
    if (a === 'comment-img') { (ui.pending[k.id] ||= []).push(...imgs); return render(); }
    for (const x of imgs) { await putImg(x.id, x.data); k.imagenes.push(x.id); }
    k.actualizado = Date.now(); log(st, p.pid, `Agregó ${plural(imgs.length, 'imagen', 'imágenes')} a “${trunc(k.titulo, 50)}”`);
    return commit();
  }
  const c = S.catalogo.find(x => x.id === el.closest('[data-cat]')?.dataset.cat);
  if (!c) return;
  if (a === 'cat-color') { c.color = safeColor(el.value); }
  if (a === 'cat-name') { const v = el.value.trim(); if (!v) { el.value = c.nombre; return; } c.nombre = v; }
  const lines = v => v.split('\n').map(s => s.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim()).filter(Boolean);
  const keepDesc = (prev, next) => next.map(n => { const t = tplStep(n); const old = (prev || []).map(tplStep).find(o => o.titulo === t.titulo && o.descripcion); return old ? { titulo: t.titulo, responsable: t.responsable, dias: t.dias, descripcion: old.descripcion } : n; });
  if (a === 'cat-steps') c.plantilla = keepDesc(c.plantilla, lines(el.value).map(lineToTpl));
  const ts = c.subs?.find(x => x.id === el.closest('[data-tsub]')?.dataset.tsub);
  if (ts) {
    if (a === 'tsub-name') { const v = el.value.trim(); if (!v) { el.value = ts.nombre; return; } ts.nombre = v; }
    if (a === 'tsub-rol') ts.rol = el.value.trim();
    if (a === 'tsub-resp') ts.responsable = el.value.trim();
    if (a === 'tsub-mail') ts.correo = el.value.trim();
    if (a === 'tsub-tel') ts.telefono = el.value.trim();
    if (a === 'tsub-steps') ts.plantilla = keepDesc(ts.plantilla, lines(el.value).map(lineToTpl));
  }
  commit();
});

main.addEventListener('submit', async e => {
  const f = e.target.closest('[data-form]'); if (!f) return;
  e.preventDefault();
  const { st, p, k, sid, sb } = ctx(f);
  if (f.dataset.form === 'quick-add') {
    const titles = f.titulo.value.split('\n').map(s => s.trim()).filter(Boolean);
    if (!titles.length) return f.titulo.focus();
    titles.forEach(line => { const t = lineToTpl(line); p.tasks.push(taskFromTpl(t, st.apertura, { sub: sid })); });
    titles.forEach((line, i) => { titles[i] = tplStep(lineToTpl(line)).titulo; });
    const where = sb ? ` en ${sb.nombre}` : '';
    log(st, p.pid, titles.length > 1 ? `Agregó ${titles.length} pasos${where}` : `Agregó el paso “${trunc(titles[0], 60)}”${where}`);
    if (ui.taskFilter !== 'todos' && ui.taskFilter !== 'pendiente') ui.taskFilter = 'todos';
    commit(); $(`.group[data-sub="${CSS.escape(sid)}"] .add-row input`, main)?.focus(); return;
  }
  if (f.dataset.form === 'comment') {
    const texto = f.texto.value.trim(); const pend = ui.pending[k.id] || [];
    if (!texto && !pend.length) return f.texto.focus();
    if (!Pref.get('ap-user').trim()) { ui.drafts[k.id] = f.texto.value; return openUserDlg('Antes de comentar, dinos quién eres para que tu equipo sepa quién dejó el comentario.'); }
    for (const x of pend) await putImg(x.id, x.data);
    k.historial.push({ id: uid('h'), tipo: 'comentario', autor: author(), texto, imagenes: pend.map(x => x.id), fecha: Date.now() });
    k.actualizado = Date.now(); delete ui.pending[k.id]; delete ui.drafts[k.id]; f.texto.value = '';
    log(st, p.pid, `Comentó en “${trunc(k.titulo, 50)}”${texto ? `: ${trunc(texto, 80)}` : ''}`);
    commit(); toast('Comentario agregado');
  }
});

main.addEventListener('input', e => {
  if (e.target.id === 'q') { ui.q = e.target.value; const hc = $('#homeCards'); const pool = keepModels(hc); hc.innerHTML = homeCards(); reuseModels(hc, pool); const fr = $('#fResult'); if (fr) fr.innerHTML = homeResult(); }
});
main.addEventListener('paste', async e => {
  const ta = e.target.closest('.composer textarea'); if (!ta) return;
  const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
  if (!files.length) return;
  e.preventDefault();
  const { k } = ctx(ta); ui.drafts[k.id] = ta.value;
  (ui.pending[k.id] ||= []).push(...await filesToImgs(files)); render();
  $(`[data-task="${CSS.escape(k.id)}"] .composer textarea`, main)?.focus();
});
main.addEventListener('keydown', e => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.closest('.composer textarea')) { e.preventDefault(); e.target.form.requestSubmit(); }
});

/* ---------- Diálogo: tienda ---------- */
let editingStore = null;
function ppRow(r) {
  return `<div class="pp-row ${r.on ? '' : 'is-off'}" data-pid="${esc(r.pid)}" data-nombre="${esc(r.nombre)}" data-color="${safeColor(r.color)}">
    <label class="pp-name"><input type="checkbox" class="pp-on" ${r.on ? 'checked' : ''}><i class="dot" style="--c:${safeColor(r.color)}"></i><span>${esc(r.nombre)}${r.n ? ` <em>· ${plural(r.n, 'paso', 'pasos')}</em>` : ''}</span></label>
    <input type="date" class="pp-date" value="${esc(r.ingreso)}" aria-label="Fecha de ingreso de ${esc(r.nombre)}">
    <input class="pp-n" value="${esc(nTxt(nOf(r.ingreso, r.apertura)))}" placeholder="N-#" title="Días antes de la apertura, por ejemplo N-30" aria-label="Ingreso de ${esc(r.nombre)} en días antes de la apertura" autocomplete="off">
    <input class="pp-resp" value="${esc(r.responsable)}" placeholder="Responsable" aria-label="Responsable de ${esc(r.nombre)}" autocomplete="off">
  </div>`;
}
function openStoreDlg(st = null) {
  editingStore = st;
  const f = $('#storeForm'); f.reset();
  $('#storeDlgTitle').textContent = st ? `Editar ${st.nombre}` : 'Nueva tienda';
  f.nombre.value = st?.nombre || ''; f.cr.value = st?.cr || ''; f.apertura.value = st?.apertura || ''; f.notas.value = st?.notas || '';
  f.plaza.value = st?.plaza || ui.plaza || 'Tijuana Este';
  $('#tplLabel').textContent = st ? 'Cargar los pasos de la plantilla en las plataformas que agregues' : 'Cargar los pasos de la plantilla de cada plataforma';
  const rows = S.catalogo.map(c => {
    const sp = st && getPlat(st, c.id);
    return { pid: c.id, nombre: sp?.nombre || c.nombre, color: sp?.color || c.color, on: st ? !!sp : true, ingreso: sp?.ingreso || '', responsable: sp?.responsable || '', n: sp?.tasks.length || 0, apertura: st?.apertura || '' };
  });
  st?.plataformas.filter(p => !S.catalogo.some(c => c.id === p.pid)).forEach(p => rows.push({ ...p, on: true, n: p.tasks.length }));
  $('#storePlats').innerHTML = rows.map(ppRow).join('');
  $('#storeDlg').showModal();
  if (!st) f.nombre.focus();
}
/* Ingreso de cada plataforma: se puede capturar como fecha o como N-# */
$('#storePlats').addEventListener('input', e => {
  const row = e.target.closest('.pp-row'); if (!row) return;
  const ap = $('#storeForm').apertura.value;
  if (e.target.classList.contains('pp-n')) {
    const d = parseN(e.target.value);
    e.target.classList.toggle('is-bad', !!e.target.value.trim() && d == null);
    if (d != null && ap) row.querySelector('.pp-date').value = addDays(ap, -d);
  }
  if (e.target.classList.contains('pp-date')) row.querySelector('.pp-n').value = nTxt(nOf(e.target.value, ap));
});
$('#storeForm').apertura.addEventListener('input', e => {
  const ap = e.target.value; if (!ap) return;
  // Con la apertura definida, el N-# capturado manda: se recalculan las fechas
  $$('#storePlats .pp-row').forEach(row => {
    const n = row.querySelector('.pp-n'); const dt = row.querySelector('.pp-date');
    const d = parseN(n.value);
    if (d != null) dt.value = addDays(ap, -d); else if (dt.value) n.value = nTxt(nOf(dt.value, ap));
  });
});
$('#storePlats').addEventListener('change', e => {
  if (e.target.classList.contains('pp-on')) e.target.closest('.pp-row').classList.toggle('is-off', !e.target.checked);
});
function addPlatFromDialog() {
  const inp = $('#ppNew'); const nombre = inp.value.trim(); if (!nombre) return inp.focus();
  let c = S.catalogo.find(x => norm(x.nombre) === norm(nombre));
  if (!c) { c = { id: uid('p'), nombre, color: PALETTE[S.catalogo.length % PALETTE.length], plantilla: [] }; S.catalogo.push(c); save(); }
  const ex = $(`#storePlats [data-pid="${CSS.escape(c.id)}"]`);
  if (ex) { ex.querySelector('.pp-on').checked = true; ex.classList.remove('is-off'); }
  else $('#storePlats').insertAdjacentHTML('beforeend', ppRow({ pid: c.id, nombre: c.nombre, color: c.color, on: true, ingreso: '', responsable: '', apertura: '' }));
  inp.value = ''; $(`#storePlats [data-pid="${CSS.escape(c.id)}"] .pp-date`).focus();
}
$('#ppAddBtn').addEventListener('click', addPlatFromDialog);
$('#ppNew').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addPlatFromDialog(); } });

$('#storeForm').addEventListener('submit', e => {
  if (e.submitter?.value !== 'ok') return;
  const f = e.target;
  const data = { nombre: f.nombre.value.trim(), cr: f.cr.value.trim().toUpperCase(), apertura: f.apertura.value, notas: f.notas.value.trim(), plaza: f.plaza.value };
  if (S.tiendas.some(t => t !== editingStore && norm(t.cr) === norm(data.cr))) { e.preventDefault(); toast(`Ya existe una tienda con el CR ${data.cr}`, true); f.cr.focus(); return; }
  const rows = $$('#storePlats .pp-row').map(r => ({ pid: r.dataset.pid, nombre: r.dataset.nombre, color: r.dataset.color, on: r.querySelector('.pp-on').checked, ingreso: r.querySelector('.pp-date').value, responsable: r.querySelector('.pp-resp').value.trim() }));
  let st = editingStore;
  if (st) {
    const removed = st.plataformas.filter(p => !rows.some(r => r.on && r.pid === p.pid));
    const withTasks = removed.filter(p => p.tasks.length);
    if (withTasks.length && !confirm(`Se quitarán ${withTasks.map(p => p.nombre).join(', ')} con todos sus pasos y comentarios. ¿Continuar?`)) { e.preventDefault(); return; }
    removed.forEach(p => { dropImgs(p.tasks.flatMap(taskImages)); log(st, null, `Quitó la plataforma ${p.nombre}`); });
    if (st.apertura !== data.apertura) {
      log(st, null, `Cambió la apertura: ${fmtDate(st.apertura)} → ${fmtDate(data.apertura)}`);
      everyTask(st).forEach(k => {
        if (k.diasN == null || !data.apertura) return;
        if (!k.limite || (st.apertura && k.limite === addDays(st.apertura, -k.diasN))) k.limite = addDays(data.apertura, -k.diasN);
      });
    }
    Object.assign(st, data, { editado: Date.now() });
  } else {
    st = { id: uid('t'), ...data, creado: Date.now(), editado: Date.now(), plataformas: [], actividad: [], borrados: [] };
    S.tiendas.push(st); log(st, null, `Creó la tienda ${st.nombre}`);
  }
  const loadTpl = f.plantilla.checked;
  st.plataformas = rows.filter(r => r.on).map(r => {
    let p = getPlat(st, r.pid);
    if (p) {
      if (p.ingreso !== r.ingreso) log(st, p.pid, `Fecha de ingreso de ${p.nombre}: ${fmtDate(r.ingreso)}`);
      if (p.ingreso !== r.ingreso || p.responsable !== r.responsable) p.editado = Date.now();
      p.ingreso = r.ingreso; p.responsable = r.responsable; return p;
    }
    const cat = S.catalogo.find(c => c.id === r.pid) || { id: r.pid, nombre: r.nombre, color: r.color, plantilla: [] };
    p = newStorePlat(cat, { ingreso: r.ingreso, responsable: r.responsable, plantilla: loadTpl, apertura: st.apertura });
    if (editingStore) log(st, p.pid, `Agregó la plataforma ${p.nombre}`);
    return p;
  });
  save();
  const target = storeHref(st);
  if (location.hash !== target && !location.hash.startsWith(target + '/')) location.hash = target; else render();
  toast(editingStore ? 'Tienda actualizada' : 'Tienda creada');
});

/* ---------- Diálogo: paso ---------- */
let taskCtx = null;
$('#taskForm').estado.innerHTML = STATUS_KEYS.map(s => `<option value="${s}">${stLabel(s)}</option>`).join('');
function openTaskDlg(st, p, k = null, sid = '', focus = '') {
  taskCtx = { st, p, k, imgs: (k?.imagenes || []).map(id => ({ id, data: imgCache.get(id) || '', old: true })), removed: [] };
  const f = $('#taskForm'); f.reset();
  f.sub.innerHTML = `<option value="">General de ${esc(p.nombre)}</option>` + p.subs.map(s => `<option value="${esc(s.id)}">${esc(s.nombre)}${s.rol ? ` · ${esc(s.rol)}` : ''}</option>`).join('');
  f.sub.value = k ? (k.sub || '') : sid;
  $('#taskSubField').hidden = !p.subs.length;
  $('#taskDlgTitle').textContent = k ? 'Editar paso' : `Nuevo paso · ${p.nombre}`;
  f.titulo.value = k?.titulo || ''; f.descripcion.value = k?.descripcion || ''; f.responsable.value = k?.responsable || '';
  f.limite.value = k?.limite || ''; f.estado.value = k?.estado || 'pendiente';
  f.plazo.value = k ? nTxt(k.diasN ?? nOf(k.limite, st.apertura)) : '';
  f.plazo.disabled = !st.apertura;
  f.plazo.classList.remove('is-bad');
  $('#plazoHint').textContent = st.apertura ? `La tienda abre el ${fmtDate(st.apertura)}. Escribe N-5 para 5 días antes.` : 'Define la fecha de apertura de la tienda para usar N-#.';
  renderTaskThumbs();
  taskCtx.imgs.forEach(async x => { if (!x.data) { x.data = await imgData(x.id) || ''; renderTaskThumbs(); } });
  const sbOwn = p.subs.find(x => x.id === f.sub.value)?.responsable;
  const mismos = p.tasks.filter(t => (t.sub || '') === f.sub.value).map(t => t.responsable);
  const nombres = new Set([sbOwn, ...mismos, p.responsable].map(x => (x || '').trim()).filter(Boolean));
  $('#respOptions').innerHTML = [...nombres].map(n => `<option value="${esc(n)}">`).join('');
  $('#taskPeople').innerHTML = [...nombres].slice(0, 6).map(n => `<button type="button" class="q-chip" data-resp="${esc(n)}">${esc(n)}</button>`).join('');
  $('#taskQuickN').hidden = !st.apertura;
  syncQuick();
  $('#taskDlg').showModal();
  const el = f[focus] && !f[focus].disabled ? f[focus] : f.titulo; el.focus(); if (focus) el.select?.();
}
/* Botones rápidos de la ventana del paso: plazo N-# y responsable */
function syncQuick() {
  const f = $('#taskForm');
  $$('#taskQuickN .q-chip').forEach(b => b.setAttribute('aria-pressed', norm(b.dataset.n) === norm(f.plazo.value)));
  $$('#taskPeople .q-chip').forEach(b => b.setAttribute('aria-pressed', norm(b.dataset.resp) === norm(f.responsable.value)));
}
$('#taskQuickN').addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (!b) return; const f = $('#taskForm'); f.plazo.value = b.dataset.n; f.plazo.dispatchEvent(new Event('input')); syncQuick(); });
$('#taskPeople').addEventListener('click', e => { const b = e.target.closest('[data-resp]'); if (!b) return; $('#taskForm').responsable.value = b.dataset.resp; syncQuick(); });
$('#taskForm').responsable.addEventListener('input', syncQuick);
$('#taskForm').limite.addEventListener('input', syncQuick);
function renderTaskThumbs() {
  $('#taskThumbs').innerHTML = taskCtx.imgs.map(x => `<div class="thumb sm">${x.data ? `<img src="${x.data}" alt="">` : ''}<button class="rm" type="button" data-rm="${x.id}" aria-label="Quitar imagen">${ic('x')}</button></div>`).join('');
}
$('#taskThumbs').addEventListener('click', e => {
  const id = e.target.closest('[data-rm]')?.dataset.rm; if (!id) return;
  const x = taskCtx.imgs.find(i => i.id === id); taskCtx.imgs = taskCtx.imgs.filter(i => i !== x);
  if (x?.old) taskCtx.removed.push(id);
  renderTaskThumbs();
});
async function addTaskDlgFiles(files) { taskCtx.imgs.push(...await filesToImgs(files)); renderTaskThumbs(); }
$('#taskFiles').addEventListener('change', e => { addTaskDlgFiles(e.target.files); e.target.value = ''; });
const drop = $('#taskDrop');
drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('is-over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('is-over'); addTaskDlgFiles(e.dataTransfer.files); });
$('#taskDlg').addEventListener('paste', e => {
  const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
  if (files.length) { e.preventDefault(); addTaskDlgFiles(files); }
});
$('#taskForm').plazo.addEventListener('input', e => {
  const ap = taskCtx?.st.apertura; const d = parseN(e.target.value);
  e.target.classList.toggle('is-bad', !!e.target.value.trim() && d == null);
  if (d != null && ap) $('#taskForm').limite.value = addDays(ap, -d);
  syncQuick();
});
$('#taskForm').limite.addEventListener('input', e => {
  const ap = taskCtx?.st.apertura; if (ap) $('#taskForm').plazo.value = nTxt(nOf(e.target.value, ap));
});
$('#taskForm').addEventListener('submit', async e => {
  if (e.submitter?.value !== 'ok') return;
  const f = e.target; const { st, p } = taskCtx; let { k } = taskCtx;
  const data = { titulo: f.titulo.value.trim(), descripcion: f.descripcion.value.trim(), responsable: f.responsable.value.trim(), limite: f.limite.value, sub: f.sub.value };
  const estado = f.estado.value;
  const dN = parseN(f.plazo.value);
  if (f.plazo.value.trim() && dN == null) { e.preventDefault(); toast('El plazo debe escribirse como N-5, N o N+2', true); f.plazo.focus(); return; }
  if (dN != null && st.apertura) { data.diasN = dN; data.limite = addDays(st.apertura, -dN); } else data.diasN = null;
  for (const x of taskCtx.imgs) if (!x.old) await putImg(x.id, x.data);
  dropImgs(taskCtx.removed);
  if (k) {
    Object.assign(k, data, { imagenes: taskCtx.imgs.map(x => x.id), actualizado: Date.now() });
    log(st, p.pid, `Editó el paso “${trunc(k.titulo, 60)}”`);
  } else {
    k = newTask(data.titulo, { ...data, imagenes: taskCtx.imgs.map(x => x.id) });
    p.tasks.push(k); ui.open.add(k.id);
    log(st, p.pid, `Agregó el paso “${trunc(k.titulo, 60)}”`);
  }
  if (estado !== k.estado) return setStatus(st, p, k, estado);
  commit();
});

/* ---------- Diálogo: subdepartamento ---------- */
let subCtx = null;
function openSubDlg(st, p, sb = null) {
  const cat = S.catalogo.find(c => c.id === p.pid);
  subCtx = { st, p, sb, cat };
  const f = $('#subForm'); f.reset();
  $('#subDlgTitle').textContent = sb ? `Editar ${sb.nombre}` : `Nuevo subdepartamento en ${p.nombre}`;
  f.nombre.value = sb?.nombre || ''; f.rol.value = sb?.rol || ''; f.responsable.value = sb?.responsable || ''; f.correo.value = sb?.correo || ''; f.telefono.value = sb?.telefono || '';
  $('#subOptions').innerHTML = (cat?.subs || []).filter(cs => !p.subs.some(x => x.id === cs.id)).map(cs => `<option value="${esc(cs.nombre)}">`).join('');
  $('#subSaveLabel').textContent = `Guardarlo en la plantilla de ${p.nombre} para las próximas tiendas`;
  $('#subSaveLine').hidden = !!sb || !cat;
  syncSubTpl();
  $('#subDlg').showModal(); f.nombre.focus();
}
function subTplMatch() {
  const { cat, p } = subCtx; const n = norm($('#subForm').nombre.value);
  return n && cat ? cat.subs.find(cs => norm(cs.nombre) === n && !p.subs.some(x => x.id === cs.id)) : null;
}
function syncSubTpl() {
  const m = !subCtx.sb && subTplMatch();
  $('#subTplLine').hidden = !(m && m.plantilla.length);
  if (m) {
    $('#subTplLabel').textContent = `Cargar sus ${plural(m.plantilla.length, 'paso', 'pasos')} de la plantilla`;
    const f = $('#subForm'); if (!f.rol.value) f.rol.value = m.rol || ''; ['responsable', 'correo', 'telefono'].forEach(k => { if (!f[k].value) f[k].value = m[k] || ''; });
    $('#subSaveLine').hidden = true;
  } else if (!subCtx.sb && subCtx.cat) $('#subSaveLine').hidden = false;
}
$('#subForm').nombre.addEventListener('input', syncSubTpl);
$('#subForm').addEventListener('submit', e => {
  if (e.submitter?.value !== 'ok') return;
  const f = e.target; const { st, p, sb, cat } = subCtx;
  const data = { nombre: f.nombre.value.trim(), rol: f.rol.value.trim(), responsable: f.responsable.value.trim(), correo: f.correo.value.trim(), telefono: f.telefono.value.trim() };
  if (p.subs.some(x => x !== sb && norm(x.nombre) === norm(data.nombre))) { e.preventDefault(); toast(`${p.nombre} ya tiene un subdepartamento llamado ${data.nombre}`, true); return; }
  if (sb) {
    Object.assign(sb, data, { editado: Date.now() });
    log(st, p.pid, `Editó el subdepartamento ${sb.nombre}`);
  } else {
    const m = subTplMatch();
    let cs;
    if (m) cs = { ...m, ...data, nombre: m.nombre };
    else {
      cs = { id: uid('s'), ...data, plantilla: [] };
      if (cat && f.guardar.checked) { cat.subs.push({ id: cs.id, nombre: cs.nombre, rol: cs.rol, responsable: cs.responsable, correo: cs.correo, telefono: cs.telefono, plantilla: [] }); }
    }
    const s = addSubTo(p, cs, !!m && f.cargar.checked, st.apertura);
    p.editado = Date.now();
    log(st, p.pid, `Agregó el subdepartamento ${s.nombre}${s.rol ? ` (${s.rol})` : ''}`);
    toast(`${s.nombre} agregado. Escribe sus pasos en su cuadro “Agrega un paso”.`);
  }
  commit();
});

/* ---------- Diálogo: usuario ---------- */
function openUserDlg(note) {
  const f = $('#userForm');
  f.nombre.value = Pref.get('ap-user');
  f.plataforma.innerHTML = '<option value="">— Sin plataforma —</option>' + S.catalogo.map(c => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>` +
    (c.subs || []).map(s => `<option value="${esc(c.id)}:${esc(s.id)}">&nbsp;&nbsp;${esc(c.nombre)} › ${esc(s.nombre)}</option>`).join('')).join('');
  f.plataforma.value = Pref.get('ap-user-plat');
  $('#userNote').textContent = note || 'Tu nombre y plataforma aparecen en los comentarios y cambios de estatus para que todos sepan quién avanzó cada paso.';
  $('#userDlg').showModal(); f.nombre.focus();
}
$('#userForm').addEventListener('submit', e => {
  if (e.submitter?.value !== 'ok') return;
  Pref.set('ap-user', e.target.nombre.value.trim()); Pref.set('ap-user-plat', e.target.plataforma.value);
  render();
  if (ui.afterUser === 'mine') { ui.afterUser = null; goMine(); } else toast('Listo, ya puedes comentar');
});

/* ---------- Confirmación, visor y avisos ---------- */
function ask(title, msg, buttons) {
  return new Promise(res => {
    const d = $('#askDlg'); $('#askTitle').textContent = title; $('#askMsg').textContent = msg;
    const foot = $('#askFoot'); foot.innerHTML = '';
    buttons.forEach(b => {
      const btn = document.createElement('button'); btn.type = 'button';
      btn.className = 'btn' + (b.cls === 'primary' ? ' btn-primary' : b.cls === 'danger' ? ' btn-danger' : '');
      btn.textContent = b.label; btn.onclick = () => { res(b.value ?? null); d.close(); };
      foot.append(btn);
    });
    d.onclose = () => res(null);
    d.showModal(); foot.lastChild?.focus();
  });
}
const lb = { ids: [], i: 0 };
async function showLb() {
  const id = lb.ids[lb.i]; $('#lbImg').src = (await imgData(id)) || '';
  $('#lbCount').textContent = lb.ids.length > 1 ? `${lb.i + 1} / ${lb.ids.length}` : '';
  $$('.lb-prev, .lb-next').forEach(b => b.hidden = lb.ids.length < 2);
}
function openLightbox(ids, i) { if (!ids.length) return; lb.ids = ids; lb.i = Math.min(i, ids.length - 1); showLb(); $('#lightbox').showModal(); }
$('#lightbox').addEventListener('click', e => {
  const a = e.target.closest('[data-lb]')?.dataset.lb;
  if (a === 'close' || e.target.id === 'lightbox') return $('#lightbox').close();
  if (a) { lb.i = (lb.i + (a === 'next' ? 1 : -1) + lb.ids.length) % lb.ids.length; showLb(); }
});
$('#lightbox').addEventListener('keydown', e => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { lb.i = (lb.i + (e.key === 'ArrowRight' ? 1 : -1) + lb.ids.length) % lb.ids.length; showLb(); }
});
let toastTimer = 0;
function toast(msg, err = false) {
  const t = $('#toast'); t.innerHTML = `${ic(err ? 'alert' : 'check')}<span>${esc(msg)}</span>`; t.classList.toggle('is-error', err); t.classList.add('is-on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('is-on'), 3200);
}

/* ---------- Resumen, CSV y respaldos ---------- */
function summary(st) {
  const s = stats(allTasks(st)); const cd = countdown(st);
  const lines = [`${st.nombre} (CR ${st.cr})`, `Apertura: ${fmtDate(st.apertura)} · ${cd.label}`, `Avance general: ${s.pct}% (${s.completado}/${s.aplic} pasos)`, '', 'Por plataforma:'];
  activePlats(st).forEach(p => {
    const x = stats(p.tasks);
    lines.push(`• ${p.nombre}: ${x.pct}% (${x.completado}/${x.aplic})${x.bloqueado ? ` · ${x.bloqueado} bloqueado(s)` : ''}${p.ingreso ? ` · ingreso ${fmtShort(p.ingreso)}` : ''}`);
    p.subs.forEach(sb => { const y = stats(subTasks(p, sb.id)); lines.push(`    ◦ ${sb.nombre}${sb.rol ? ` (${sb.rol})` : ''}: ${y.pct}% (${y.completado}/${y.aplic})${y.bloqueado ? ` · ${y.bloqueado} bloqueado(s)` : ''}`); });
  });
  const lock = st.plataformas.filter(isLocked);
  if (lock.length) lines.push(`• ${lock.map(p => p.nombre).join(' y ')}: próximamente (no cuentan en el avance)`);
  const bloq = activePlats(st).flatMap(p => p.tasks.filter(k => k.estado === 'bloqueado').map(k => ({ p, k })));
  if (bloq.length) {
    lines.push('', 'Bloqueos:');
    bloq.forEach(({ p, k }) => { const c = [...k.historial].reverse().find(h => h.tipo === 'comentario' && h.texto); lines.push(`- [${p.nombre}${k.sub ? ` › ${subName(p, k.sub)}` : ''}] ${k.titulo}${c ? ` — ${c.texto} (${c.autor})` : ''}`); });
  }
  return lines.join('\n');
}
async function copyText(text, okMsg) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  toast(okMsg);
}
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function exportCSV(st) {
  const rows = [['Tienda', 'CR', 'Apertura', 'Plataforma', 'Ingreso plataforma', 'Subdepartamento', 'Rol', '#', 'Paso', 'Estatus', 'Responsable', 'Fecha límite', 'Imágenes', 'Último comentario', 'Actualizado']];
  st.plataformas.forEach(p => ['', ...p.subs.map(s => s.id)].forEach(sid => {
    const sb = p.subs.find(s => s.id === sid);
    subTasks(p, sid).forEach((k, i) => {
      const c = [...k.historial].reverse().find(h => h.tipo === 'comentario');
      rows.push([st.nombre, st.cr, st.apertura, p.nombre, p.ingreso, sb?.nombre || 'General', sb?.rol || '', i + 1, k.titulo, STATUS[k.estado].label, k.responsable || sb?.responsable || '', k.limite, taskImages(k).length, c ? `${c.autor}: ${c.texto}` : '', fmtDateTime(k.actualizado)]);
    });
  }));
  const csv = '﻿' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  download(`checklist_${st.cr}_${todayISO()}.csv`, csv, 'text/csv;charset=utf-8');
  toast('Archivo CSV descargado (se abre en Excel)');
}
async function exportData(tiendas, name) {
  const images = {};
  for (const id of new Set(tiendas.flatMap(st => everyTask(st).flatMap(taskImages)))) { const d = await imgData(id); if (d) images[id] = d; }
  const payload = { app: 'aperturas-checklist', version: 1, exportado: new Date().toISOString(), autor: author(), catalogo: S.catalogo, tiendas, images };
  download(name, JSON.stringify(payload), 'application/json');
  toast(tiendas.length === 1 ? 'Respaldo descargado: compártelo para que lo combinen' : 'Respaldo completo descargado');
}

/* Combina una tienda importada con la local sin perder el avance de nadie:
   cada paso conserva la versión más reciente y los comentarios se suman. */
function mergeStore(a, b) {
  normalizeStore(b);
  const borrados = new Set([...a.borrados, ...b.borrados]);
  if ((b.editado || 0) > (a.editado || 0)) Object.assign(a, { nombre: b.nombre, cr: b.cr, apertura: b.apertura, notas: b.notas, editado: b.editado });
  b.plataformas.forEach(pb => {
    const pa = getPlat(a, pb.pid);
    if (!pa) { pb.tasks = pb.tasks.filter(k => !borrados.has(k.id)); a.plataformas.push(pb); return; }
    if ((pb.editado || 0) > (pa.editado || 0)) Object.assign(pa, { ingreso: pb.ingreso, responsable: pb.responsable, editado: pb.editado });
    pb.subs.forEach(sb => {
      const sa = pa.subs.find(x => x.id === sb.id);
      if (!sa) pa.subs.push(sb); else if ((sb.editado || 0) > (sa.editado || 0)) Object.assign(sa, sb);
    });
    pb.tasks.forEach((kb, idx) => {
      if (borrados.has(kb.id)) return;
      const ka = pa.tasks.find(x => x.id === kb.id);
      if (!ka) { pa.tasks.splice(Math.min(idx, pa.tasks.length), 0, kb); return; }
      const hist = [...new Map([...ka.historial, ...kb.historial].map(h => [h.id, h])).values()].sort((x, y) => x.fecha - y.fecha);
      const imgs = [...new Set([...ka.imagenes, ...kb.imagenes])];
      if ((kb.actualizado || 0) > (ka.actualizado || 0)) Object.assign(ka, kb);
      ka.historial = hist; ka.imagenes = imgs;
    });
    pa.tasks = pa.tasks.filter(k => !borrados.has(k.id));
  });
  a.plataformas.forEach(p => { p.tasks = p.tasks.filter(k => !borrados.has(k.id)); });
  a.borrados = [...borrados];
  const seen = new Set();
  a.actividad = [...a.actividad, ...b.actividad].filter(x => { const key = `${x.fecha}|${x.texto}`; if (seen.has(key)) return false; seen.add(key); return true; })
    .sort((x, y) => y.fecha - x.fecha).slice(0, 400);
}
async function importFile(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { return toast('El archivo no es un respaldo válido', true); }
  if (data?.app !== 'aperturas-checklist' || !Array.isArray(data.tiendas)) return toast('El archivo no es un respaldo de Aperturas', true);
  const names = data.tiendas.map(t => t.nombre).slice(0, 4).join(', ') + (data.tiendas.length > 4 ? '…' : '');
  const mode = await ask('Importar respaldo', `El archivo trae ${plural(data.tiendas.length, 'tienda', 'tiendas')} (${names})${data.autor ? `, exportado por ${data.autor}` : ''}. “Combinar” suma el avance de ambos lados: cada paso conserva su versión más reciente y no se pierden comentarios. “Reemplazar todo” borra lo que tienes y deja solo el archivo.`,
    [{ label: 'Cancelar' }, { label: 'Reemplazar todo', value: 'replace', cls: 'danger' }, { label: 'Combinar', value: 'merge', cls: 'primary' }]);
  if (!mode) return;
  for (const [id, d] of Object.entries(data.images || {})) await putImg(id, d);
  if (mode === 'replace') {
    S.tiendas = data.tiendas; if (Array.isArray(data.catalogo)) S.catalogo = data.catalogo.map(normalizeCatalog);
    S.tiendas.forEach(normalizeStore);
  } else {
    data.tiendas.forEach(t => {
      const local = S.tiendas.find(x => x.id === t.id) || S.tiendas.find(x => norm(x.cr) === norm(t.cr));
      if (local) { mergeStore(local, t); normalizeStore(local); } else { normalizeStore(t); S.tiendas.push(t); }
    });
    (data.catalogo || []).forEach(c => { normalizeCatalog(c); const mine = S.catalogo.find(x => x.id === c.id); if (!mine) S.catalogo.push(c); else c.subs.forEach(cs => { if (!mine.subs.some(x => x.id === cs.id)) mine.subs.push(cs); }); });
  }
  commit(); toast(mode === 'merge' ? 'Respaldo combinado' : 'Datos reemplazados');
}

/* ---------- Resumen por correo ---------- */
/* Correo pensado para leerse de arriba abajo:
   1) cómo va la tienda, 2) qué necesita atención, 3) una tarjeta por
   departamento con sus subdepartamentos y pendientes, 4) próximas fechas.
   Todo con tablas y estilos en línea para que Outlook y Gmail lo respeten. */
function emailSummary(st) {
  const t = todayISO();
  const s = stats(allTasks(st));
  const dA = st.apertura ? daysFrom(t, st.apertura) : null;
  const cuando = dA == null ? 'Sin fecha de apertura' : dA > 1 ? `Faltan ${dA} días` : dA === 1 ? 'Abre mañana' : dA === 0 ? 'Abre hoy' : `Abrió hace ${plural(-dA, 'día', 'días')}`;
  const nHoy = st.apertura ? nTxt(nOf(t, st.apertura)) : '';
  const plats = activePlats(st).slice().sort((a, b) => (a.ingreso || '9999').localeCompare(b.ingreso || '9999'));
  const done = k => k.estado === 'completado' || k.estado === 'na';
  const lastNote = k => [...k.historial].reverse().find(h => h.tipo === 'comentario' && h.texto);
  const where = (p, k) => `${p.nombre}${k.sub ? ` › ${subName(p, k.sub)}` : ''}`;
  const dTxt = d => d ? `${fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' })}${st.apertura ? ` (${nTxt(nOf(d, st.apertura))})` : ''}` : '';
  const bloq = plats.flatMap(p => p.tasks.filter(k => k.estado === 'bloqueado').map(k => ({ p, k })));
  const venc = plats.flatMap(p => p.tasks.filter(k => !done(k) && k.estado !== 'bloqueado' && k.limite && k.limite < t).map(k => ({ p, k })));
  const prox = HITOS.filter(([k]) => st.hitos?.[k] && st.hitos[k] >= t).map(([k, l]) => ({ l, d: st.hitos[k] }))
    .concat(plats.filter(p => p.ingreso && p.ingreso >= t).map(p => ({ l: `Ingresa ${p.nombre}`, d: p.ingreso })))
    .concat(st.apertura && st.apertura >= t ? [{ l: 'Apertura', d: st.apertura, open: true }] : [])
    .sort((a, b) => a.d.localeCompare(b.d)).slice(0, 8);
  const subject = `Avance apertura ${st.nombre} (CR ${st.cr}) · ${s.pct}% · ${st.apertura ? `abre ${fmtShort(st.apertura)}` : 'sin fecha'}`;

  // ---- piezas de diseño (HTML para correo) ----
  const F = 'font-family:Segoe UI,Helvetica,Arial,sans-serif;';
  const C = { ink: '#1c1b18', ink2: '#4b4943', muted: '#85827a', line: '#e7e5df', soft: '#f6f5f2', ok: '#2f7d56', okBg: '#e7f1ea', warn: '#a8700a', warnBg: '#fbf2dd', bad: '#c0392b', badBg: '#fbe9e5' };
  const pctColor = p => p === 100 ? C.ok : p >= 50 ? C.ink : p > 0 ? C.warn : C.muted;
  const bar = (pct, color, w = '100%', h = 8) => `<table role="presentation" cellpadding="0" cellspacing="0" style="width:${w};border-collapse:collapse"><tr><td style="background:${C.line};height:${h}px;border-radius:${h}px;padding:0"><table role="presentation" cellpadding="0" cellspacing="0" style="width:${Math.max(pct, 1)}%;border-collapse:collapse"><tr><td style="background:${color};height:${h}px;border-radius:${h}px;padding:0;font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr></table>`;
  const pill = (txt, fg, bg) => `<span style="${F}display:inline-block;font-size:11px;font-weight:700;color:${fg};background:${bg};border-radius:10px;padding:1px 8px;white-space:nowrap">${txt}</span>`;
  const estadoPill = k => k.estado === 'bloqueado' ? pill('Bloqueado', C.bad, C.badBg) : k.estado === 'proceso' ? pill('En proceso', C.warn, C.warnBg) : pill('Pendiente', C.ink2, C.soft);
  const section = (num, title, sub = '') => `<tr><td style="${F}padding:26px 0 10px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="${F}width:26px;height:26px;background:${C.ink};color:#fff;border-radius:13px;text-align:center;font-size:13px;font-weight:700">${num}</td>
    <td style="${F}padding-left:10px;font-size:17px;font-weight:700;color:${C.ink}">${title}${sub ? ` <span style="font-size:13px;font-weight:400;color:${C.muted}">${sub}</span>` : ''}</td></tr></table></td></tr>`;
  const kpi = (label, value, color = C.ink, note = '') => `<td style="${F}width:25%;padding:12px 14px;background:#fff;border:1px solid ${C.line};border-radius:8px;vertical-align:top">
    <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:${C.muted}">${label}</div>
    <div style="font-size:24px;font-weight:700;color:${color};margin-top:2px">${value}</div>${note ? `<div style="font-size:12px;color:${C.muted}">${note}</div>` : ''}</td>`;

  // 1) Encabezado
  const head = `<tr><td style="${F}background:${C.soft};border:1px solid ${C.line};border-radius:12px;padding:18px 20px">
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%"><tr>
      <td style="${F}vertical-align:top">
        <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:${C.muted}">Avance de apertura${st.plaza ? ` · Plaza ${esc(st.plaza)}` : ''}</div>
        <div style="font-size:24px;font-weight:700;color:${C.ink};margin-top:4px">${esc(st.nombre)}</div>
        <div style="font-size:13px;color:${C.ink2};margin-top:2px">CR ${esc(st.cr)}${st.formato ? ` · ${esc(st.formato)}` : ''}</div>
        <div style="font-size:14px;color:${C.ink};margin-top:10px">Apertura: <b>${st.apertura ? fmtDate(st.apertura, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'sin fecha'}</b></div>
        <div style="font-size:13px;color:${C.muted};margin-top:2px">${cuando}${nHoy ? ` · hoy es ${nHoy}` : ''}</div>
      </td>
      <td style="${F}vertical-align:top;text-align:right;width:170px">
        <div style="font-size:44px;font-weight:700;line-height:1;color:${pctColor(s.pct)}">${s.pct}%</div>
        <div style="font-size:12px;color:${C.muted};margin:4px 0 8px">avance general</div>
        ${bar(s.pct, s.pct === 100 ? C.ok : C.ink, '170px', 8)}
      </td></tr></table></td></tr>`;

  // 2) Indicadores
  const kpis = `<tr><td style="padding-top:12px"><table role="presentation" cellpadding="0" cellspacing="6" style="width:100%;border-collapse:separate"><tr>
    ${kpi('Pasos terminados', `${s.completado}<span style="font-size:14px;color:${C.muted}"> / ${s.aplic}</span>`)}
    ${kpi('En proceso', s.proceso, s.proceso ? C.warn : C.ink)}
    ${kpi('Bloqueados', bloq.length, bloq.length ? C.bad : C.ok)}
    ${kpi('Vencidos', venc.length, venc.length ? C.bad : C.ok)}
  </tr></table></td></tr>`;

  // 3) Atención
  const atencionItems = [
    ...bloq.map(({ p, k }) => { const c = lastNote(k); return { tipo: pill('Bloqueado', C.bad, C.badBg), dep: where(p, k), txt: k.titulo, nota: c ? `“${c.texto}” — ${c.autor.split(' · ')[0]}` : 'Sin comentario de qué falta' }; }),
    ...venc.map(({ p, k }) => ({ tipo: pill('Vencido', C.bad, '#fff'), dep: where(p, k), txt: k.titulo, nota: `Era para el ${dTxt(k.limite)}${k.responsable ? ` · ${k.responsable}` : ''}` })),
  ];
  const atencion = atencionItems.length ? `${section('!', 'Requiere atención', plural(atencionItems.length, 'punto', 'puntos'))}
    <tr><td style="background:${C.badBg};border-left:4px solid ${C.bad};border-radius:6px;padding:4px 14px">
      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%">${atencionItems.map((x, i) => `<tr><td style="${F}padding:10px 0;${i ? `border-top:1px solid #f1d2cc;` : ''}">
        <div>${x.tipo} <span style="font-size:12px;font-weight:700;color:${C.ink2}">${esc(x.dep)}</span></div>
        <div style="font-size:14px;color:${C.ink};margin-top:4px">${esc(x.txt)}</div>
        <div style="font-size:12.5px;color:${C.ink2};margin-top:2px">${esc(x.nota)}</div></td></tr>`).join('')}</table>
    </td></tr>` : `${section('!', 'Requiere atención')}<tr><td style="${F}background:${C.okBg};border-radius:6px;padding:12px 14px;font-size:14px;color:${C.ok}">✓ No hay pasos bloqueados ni vencidos.</td></tr>`;

  // 4) Una tarjeta por departamento
  const pendList = (tasks) => {
    const list = tasks.filter(k => !done(k)).sort((a, b) => (a.estado === 'bloqueado' ? -1 : 0) - (b.estado === 'bloqueado' ? -1 : 0) || (a.limite || '9999').localeCompare(b.limite || '9999'));
    if (!list.length) return `<div style="${F}font-size:13px;color:${C.ok};padding:4px 0">✓ Sin pendientes</div>`;
    const shown = list.slice(0, 8);
    return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%">${shown.map(k => {
      const late = k.limite && k.limite < t;
      return `<tr><td style="${F}padding:7px 0;border-top:1px solid ${C.line};vertical-align:top;width:92px">${estadoPill(k)}</td>
        <td style="${F}padding:7px 0 7px 8px;border-top:1px solid ${C.line};vertical-align:top">
          <div style="font-size:13.5px;color:${C.ink}">${esc(k.titulo)}</div>
          ${k.limite || k.responsable ? `<div style="font-size:12px;color:${late ? C.bad : C.muted};margin-top:2px">${k.limite ? `${late ? 'Venció' : 'Para el'} ${dTxt(k.limite)}` : ''}${k.limite && k.responsable ? ' · ' : ''}${k.responsable ? esc(k.responsable) : ''}</div>` : ''}
        </td></tr>`;
    }).join('')}${list.length > shown.length ? `<tr><td></td><td style="${F}padding:6px 0 0 8px;font-size:12px;color:${C.muted}">…y ${list.length - shown.length} pendientes más en la app</td></tr>` : ''}</table>`;
  };
  const deptCard = p => {
    const x = stats(p.tasks); const col = safeColor(p.color);
    const groups = [''].concat(p.subs.map(sb => sb.id)).filter(sid => sid === '' ? (subTasks(p, '').length || !p.subs.length) : true);
    const body = groups.map(sid => {
      const sb = p.subs.find(z => z.id === sid); const tasks = subTasks(p, sid); const y = stats(tasks);
      if (!sb) return `<div style="${F}padding:12px 16px 4px">${p.subs.length ? `<div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:${C.muted};margin-bottom:6px">Pasos generales</div>` : ''}${pendList(tasks)}</div>`;
      return `<div style="${F}padding:12px 16px 4px;border-top:1px solid ${C.line}">
        <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%"><tr>
          <td style="${F}vertical-align:middle"><span style="font-size:14px;font-weight:700;color:${C.ink}">${esc(sb.nombre)}</span>${sb.rol ? `<span style="font-size:12px;color:${C.muted}"> · ${esc(sb.rol)}</span>` : ''}</td>
          <td style="${F}width:150px;vertical-align:middle;text-align:right">${y.aplic ? `<span style="font-size:13px;font-weight:700;color:${pctColor(y.pct)}">${y.pct}%</span> <span style="font-size:12px;color:${C.muted}">${y.completado}/${y.aplic}</span>` : `<span style="font-size:12px;color:${C.muted}">Sin pasos</span>`}</td>
        </tr></table>
        ${y.aplic ? `<div style="margin:6px 0 4px">${pendList(tasks)}</div>` : ''}
      </div>`;
    }).join('');
    return `<tr><td style="padding-bottom:14px"><table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border:1px solid ${C.line};border-radius:10px;border-collapse:separate;overflow:hidden">
      <tr><td style="${F}background:${col};padding:0;height:5px;font-size:0;line-height:0">&nbsp;</td></tr>
      <tr><td style="${F}padding:14px 16px 10px;background:#fff">
        <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%"><tr>
          <td style="${F}vertical-align:middle">
            <div style="font-size:18px;font-weight:700;color:${C.ink}">${esc(p.nombre)}</div>
            <div style="font-size:12.5px;color:${C.muted};margin-top:2px">${x.completado} de ${plural(x.aplic, 'paso terminado', 'pasos terminados')}${p.ingreso ? ` · ingreso ${dTxt(p.ingreso)}` : ''}${p.responsable ? ` · ${esc(p.responsable)}` : ''}</div>
          </td>
          <td style="${F}width:140px;vertical-align:middle;text-align:right">
            <div style="font-size:26px;font-weight:700;color:${pctColor(x.pct)};line-height:1">${x.pct}%</div>
            <div style="margin-top:6px">${bar(x.pct, x.pct === 100 ? C.ok : col, '140px', 6)}</div>
          </td></tr></table>
      </td></tr>
      <tr><td style="background:#fff;padding:0 0 8px">${body}</td></tr>
    </table></td></tr>`;
  };
  // Índice rápido de departamentos
  const indice = `<tr><td><table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">${plats.map(p => { const x = stats(p.tasks); return `<tr>
    <td style="${F}padding:7px 0;border-bottom:1px solid ${C.line};width:14px"><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${safeColor(p.color)}"></span></td>
    <td style="${F}padding:7px 8px;border-bottom:1px solid ${C.line};font-size:14px;font-weight:600;color:${C.ink}">${esc(p.nombre)}</td>
    <td style="${F}padding:7px 8px;border-bottom:1px solid ${C.line};width:160px">${bar(x.pct, x.pct === 100 ? C.ok : safeColor(p.color), '160px', 6)}</td>
    <td style="${F}padding:7px 0;border-bottom:1px solid ${C.line};width:56px;text-align:right;font-size:14px;font-weight:700;color:${pctColor(x.pct)}">${x.pct}%</td>
    <td style="${F}padding:7px 0 7px 10px;border-bottom:1px solid ${C.line};width:150px;font-size:12px;color:${x.bloqueado ? C.bad : C.muted}">${x.bloqueado ? `${plural(x.bloqueado, 'bloqueado', 'bloqueados')}` : x.aplic - x.completado ? `${x.aplic - x.completado} por hacer` : 'Completo'}</td>
  </tr>`; }).join('')}</table></td></tr>`;

  // 5) Próximas fechas
  const fechas = prox.length ? `${section(4, 'Próximas fechas')}
    <tr><td><table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">${prox.map(x => `<tr>
      <td style="${F}padding:7px 0;border-bottom:1px solid ${C.line};width:190px;font-size:13px;color:${x.open ? C.bad : C.ink2};font-weight:${x.open ? 700 : 400}">${dTxt(x.d)}</td>
      <td style="${F}padding:7px 8px;border-bottom:1px solid ${C.line};font-size:13.5px;color:${C.ink};font-weight:${x.open ? 700 : 400}">${esc(x.l)}</td></tr>`).join('')}</table></td></tr>` : '';

  const html = `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:700px;border-collapse:collapse;${F}color:${C.ink}">
    <tr><td style="${F}font-size:14px;color:${C.ink};padding-bottom:14px">Hola equipo, les comparto cómo va la apertura de <b>${esc(st.nombre)}</b>:</td></tr>
    ${head}
    ${kpis}
    ${atencion}
    ${section(2, 'Avance por departamento')}
    ${indice}
    ${section(3, 'Detalle por departamento', 'pendientes de cada área')}
    ${plats.map(deptCard).join('')}
    ${fechas}
    <tr><td style="${F}font-size:11.5px;color:${C.muted};padding-top:22px;border-top:1px solid ${C.line}">Resumen generado desde Aperturas · Check list de plataformas · ${fmtDateTime(Date.now())}${me() ? ` · ${esc(me())}` : ''}</td></tr>
  </table>`;

  // ---- Texto plano, misma estructura ----
  const L = [];
  L.push(`AVANCE DE APERTURA · ${st.nombre} (CR ${st.cr})${st.plaza ? ` · Plaza ${st.plaza}` : ''}`);
  L.push(`Apertura: ${st.apertura ? fmtDate(st.apertura) : 'sin fecha'} · ${cuando}${nHoy ? ` · hoy es ${nHoy}` : ''}`);
  L.push(`Avance general: ${s.pct}% (${s.completado} de ${s.aplic} pasos) · En proceso: ${s.proceso} · Bloqueados: ${bloq.length} · Vencidos: ${venc.length}`, '');
  L.push('REQUIERE ATENCIÓN');
  if (!atencionItems.length) L.push('- Sin bloqueos ni vencidos');
  bloq.forEach(({ p, k }) => { const c = lastNote(k); L.push(`- [Bloqueado] ${where(p, k)}: ${k.titulo}${c ? ` — "${c.texto}" (${c.autor.split(' · ')[0]})` : ''}`); });
  venc.forEach(({ p, k }) => L.push(`- [Vencido] ${where(p, k)}: ${k.titulo} — era para el ${dTxt(k.limite)}`));
  L.push('', 'AVANCE POR DEPARTAMENTO');
  plats.forEach(p => { const x = stats(p.tasks); L.push(`- ${p.nombre}: ${x.pct}% (${x.completado}/${x.aplic})${x.bloqueado ? ` · ${x.bloqueado} bloqueado(s)` : ''}`); });
  L.push('', 'DETALLE POR DEPARTAMENTO');
  plats.forEach(p => {
    const x = stats(p.tasks);
    L.push('', `== ${p.nombre.toUpperCase()} · ${x.pct}% ==`);
    [''].concat(p.subs.map(sb => sb.id)).forEach(sid => {
      const sb = p.subs.find(z => z.id === sid); const tasks = subTasks(p, sid); if (!sb && !tasks.length && p.subs.length) return;
      const y = stats(tasks); const pend = tasks.filter(k => !done(k));
      if (sb) L.push(`  ${sb.nombre}${sb.rol ? ` (${sb.rol})` : ''}: ${y.aplic ? `${y.pct}% (${y.completado}/${y.aplic})` : 'sin pasos'}`);
      pend.slice(0, 8).forEach(k => L.push(`    - ${k.estado === 'bloqueado' ? '[Bloqueado] ' : k.estado === 'proceso' ? '[En proceso] ' : ''}${k.titulo}${k.limite ? ` — ${dTxt(k.limite)}` : ''}`));
      if (pend.length > 8) L.push(`    …y ${pend.length - 8} más`);
      if (y.aplic && !pend.length) L.push('    ✓ Sin pendientes');
    });
  });
  if (prox.length) { L.push('', 'PRÓXIMAS FECHAS'); prox.forEach(x => L.push(`- ${dTxt(x.d)}: ${x.l}`)); }
  return { subject, html, text: L.join('\n') };
}

let mailCtx = null;
function openMailDlg(st) {
  mailCtx = emailSummary(st);
  $('#mailSubject').value = mailCtx.subject;
  $('#mailPreview').innerHTML = mailCtx.html;
  $('#mailDlg').showModal();
}
async function copyMailHtml() {
  const { html, text } = mailCtx;
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
  } catch {
    const range = document.createRange(); range.selectNodeContents($('#mailPreview'));
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range); document.execCommand('copy'); sel.removeAllRanges();
  }
  toast('Resumen copiado: pégalo en el cuerpo de tu correo');
}
const b64utf8 = s => btoa(unescape(encodeURIComponent(s)));
function downloadEml() {
  const subject = $('#mailSubject').value.trim() || mailCtx.subject;
  const body = `<!doctype html><html><head><meta charset="utf-8"></head><body>${mailCtx.html}</body></html>`;
  const eml = [
    'To: ', `Subject: =?UTF-8?B?${b64utf8(subject)}?=`, 'X-Unsent: 1', 'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '',
    b64utf8(body).replace(/.{1,76}/g, '$&\r\n'),
  ].join('\r\n');
  const name = subject.replace(/[\\/:*?"<>|]+/g, '').slice(0, 80);
  download(`${name}.eml`, eml, 'message/rfc822');
  toast('Ábrelo con Outlook: queda listo como correo nuevo para enviar');
}
function openMailto() {
  const subject = $('#mailSubject').value.trim() || mailCtx.subject;
  let body = mailCtx.text;
  if (body.length > 1700) body = body.slice(0, 1700) + '\n…\n(El resumen completo está en la app; usa "Copiar" para pegarlo con formato.)';
  location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
$('#mailCopy').addEventListener('click', copyMailHtml);
$('#mailEml').addEventListener('click', downloadEml);
$('#mailTo').addEventListener('click', openMailto);
$('#mailText').addEventListener('click', () => copyText(mailCtx.text, 'Resumen en texto copiado'));

/* ---------- Menús desplegables ---------- */
document.addEventListener('click', e => {
  $$('details.menu[open]').forEach(d => { if (!d.contains(e.target) || e.target.closest('.menu-item')) d.open = false; });
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') $$('details.menu[open]').forEach(d => { d.open = false; }); });

/* ---------- Tienda en 3D ----------
   Modelo "OXXO" de ForgotMyPassword (Sketchfab, CC BY 4.0), guardado en assets/tienda.glb.
   Se muestra con <model-viewer>; si el navegador no puede, queda la imagen tienda.png. */
/* Modelo para tarjetas y encabezado: sin controles, gira solo al pasar el cursor */
const storeModel = (cls = '') => `<model-viewer class="mv ${cls}" src="assets/tienda.glb" alt="" loading="eager" reveal="auto" camera-orbit="-25deg 75deg ${cls === 'mv-hero' ? '90%' : '82%'}" rotation-per-second="40deg" interaction-prompt="none" disable-zoom disable-pan disable-tap shadow-intensity=".9" shadow-softness=".9" exposure="1.05" tabindex="-1" aria-hidden="true"></model-viewer>`;
function open3D(st) {
  $('#v3dTitle').textContent = st ? st.nombre : 'Tienda OXXO';
  $('#v3dSub').textContent = st ? [st.plaza && `Plaza ${st.plaza}`, st.apertura && `Abre ${fmtDate(st.apertura)}`].filter(Boolean).join(' · ') : '';
  const mv = $('#v3dModel'); if (reduceMotion()) mv.removeAttribute('auto-rotate');
  $('#v3dDlg').showModal();
  mv.cameraOrbit = '-25deg 75deg auto'; mv.jumpCameraToGoal?.();
}
/* Al volver a pintar la pantalla se reutilizan los modelos ya cargados (no se cargan de nuevo) */
const MV_POOL = [];
function keepModels(root) { root.querySelectorAll('model-viewer.mv.is-ready').forEach(v => { if (!MV_POOL.includes(v)) MV_POOL.push(v); }); MV_POOL.splice(0, Math.max(0, MV_POOL.length - 30)); return MV_POOL; }
function reuseModels(root, pool) {
  if (!pool.length) return;
  root.querySelectorAll('model-viewer.mv:not(.is-ready)').forEach(nuevo => {
    const i = pool.findIndex(v => v.className.replace(' is-ready', '') === nuevo.className); if (i < 0) return;
    const v = pool.splice(i, 1)[0];
    v.removeAttribute('auto-rotate'); v.cameraOrbit = nuevo.getAttribute('camera-orbit'); v.jumpCameraToGoal?.();
    nuevo.replaceWith(v);
  });
}
/* El modelo aparece suave cuando ya cargó (sin destello de la imagen anterior) */
document.addEventListener('load', e => { if (e.target.matches?.('model-viewer.mv')) { e.target.classList.add('is-ready'); setTimeout(() => document.documentElement.classList.add('mv-warm'), 500); } }, true);
document.addEventListener('error', e => { if (e.target.matches?.('model-viewer.mv')) e.target.closest('.tile-ic')?.classList.add('mv-failed'); }, true);
/* Doble toque o doble clic: regresar a la vista inicial */
$('#v3dModel').addEventListener('dblclick', e => { e.currentTarget.cameraOrbit = '-25deg 75deg auto'; e.currentTarget.fieldOfView = 'auto'; });
/* Girar el modelo de la tarjeta mientras el cursor está encima */
main.addEventListener('pointerover', e => { if (reduceMotion() || e.pointerType === 'touch') return; const t = e.target.closest('.store-tile, .sv-3d'); const mv = t && t.querySelector('model-viewer'); if (mv && !mv.hasAttribute('auto-rotate')) mv.setAttribute('auto-rotate', ''); });
main.addEventListener('pointerout', e => { const t = e.target.closest('.store-tile, .sv-3d'); if (!t || t.contains(e.relatedTarget)) return; const mv = t.querySelector('model-viewer'); if (mv) { mv.removeAttribute('auto-rotate'); mv.cameraOrbit = '-25deg 75deg 82%'; } });

/* ---------- Celular: barra inferior, Más, instalar y dictado ---------- */
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
let recog = null;
function dictate(btn) {
  const ta = btn.closest('form')?.querySelector('textarea'); if (!ta) return;
  if (recog) { recog.stop(); return; }
  try { recog = new SpeechRec(); } catch { return toast('Tu navegador no permite dictar', true); }
  recog.lang = 'es-MX'; recog.interimResults = true; recog.continuous = true;
  const base = ta.value.trim() ? ta.value.replace(/\s*$/, ' ') : '';
  recog.onresult = e => { let t = ''; for (const r of e.results) t += r[0].transcript; ta.value = base + t; ta.dispatchEvent(new Event('input', { bubbles: true })); };
  recog.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('Permite el micrófono para dictar', true); };
  recog.onend = () => { recog = null; btn.classList.remove('is-rec'); btn.querySelector('span').textContent = 'Dictar'; };
  btn.classList.add('is-rec'); btn.querySelector('span').textContent = 'Escuchando… toca para terminar';
  recog.start();
}
/* Tienda que conviene abrir: la que estás viendo o la próxima en abrir */
function targetStore(pid = '') {
  const r = route(); const cur = r.tid && getStore(r.tid);
  if (cur && (!pid || getPlat(cur, pid))) return cur;
  const t = todayISO(); const c = sortedStores().filter(x => !pid || getPlat(x, pid));
  return c.find(x => x.apertura && x.apertura >= t) || c[c.length - 1];
}
function goMine() {
  const [pid, sid] = Pref.get('ap-user-plat').split(':');
  if (!pid) { ui.afterUser = 'mine'; return openUserDlg('Elige tu plataforma (y tu subdepartamento) para abrir tu check list con un toque desde “Mi plataforma”.'); }
  const st = targetStore(pid); const p = st && getPlat(st, pid);
  if (!p) return toast('Ninguna tienda tiene tu plataforma', true);
  if (isLocked(p)) return toast(`${p.nombre} aún no está habilitada`, true);
  if (sid && p.subs.some(x => x.id === sid)) ui.subSel[pid] = sid;
  location.hash = platHref(st, p);
}
function goCalendar() {
  const st = targetStore(); if (!st) return toast('Aún no hay tiendas', true);
  ui.openCrono = true;
  ui.scrollCal = true;
  if (location.hash === storeHref(st)) render(); else location.hash = storeHref(st);
}
let installEvt = null;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
window.addEventListener('appinstalled', () => { installEvt = null; toast('App instalada. Búscala en tu pantalla de inicio.'); });
function openMore() {
  $('#moreInstall').hidden = standalone() || !(installEvt || isIOS);
  const n = Pref.get('ap-user').trim(); $('#moreUser').textContent = n ? `${n}${userArea() ? ` · ${userArea()}` : ''}` : 'Tu nombre y plataforma';
  const th = Pref.get('ap-theme'); $('#moreTheme').textContent = `Ahora: ${th === 'dark' ? 'oscuro' : th === 'light' ? 'claro' : 'automático'}`;
  $('#moreVer').textContent = $('#appVersion').textContent;
  $('#moreDlg').showModal();
}
$('.bottom-nav').addEventListener('click', e => {
  const b = e.target.closest('[data-bn]'); if (!b) return;
  const k = b.dataset.bn;
  if (k === 'mine') goMine(); else if (k === 'cal') goCalendar(); else if (k === 'more') openMore();
});
$('#moreDlg').addEventListener('click', async e => {
  const b = e.target.closest('[data-more]'); if (!b) return;
  const k = b.dataset.more; $('#moreDlg').close();
  if (k === 'install') {
    if (installEvt) { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; }
    else toast('En iPhone: toca Compartir y luego “Agregar a inicio”.');
  }
  if (k === 'user') openUserDlg();
  if (k === 'new') openStoreDlg();
  if (k === 'tpl') location.hash = '#/plantillas';
  if (k === 'export') $('#exportAll').click();
  if (k === 'import') $('#importInput').click();
  if (k === 'theme') { $('#themeBtn').click(); }
  if (k === 'help') openHelp();
});

/* ---------- Barra lateral ---------- */
$('#newStoreSide').addEventListener('click', () => openStoreDlg());
$('#sideStoresBtn').addEventListener('click', () => { Pref.set('ap-side-stores', Pref.get('ap-side-stores') === '1' ? '' : '1'); renderSidebar(route()); if (Pref.get('ap-side-stores')) $('#sideSearch').focus(); });
$('#sideSearch').addEventListener('input', () => renderSidebar(route()));
$('#helpBtn').addEventListener('click', openHelp);
$('#helpDlg').addEventListener('close', () => {
  if (!Pref.get('ap-help-seen')) Pref.set('ap-help-seen', '1');
});
$('#userBtn').addEventListener('click', () => openUserDlg());
$('#exportAll').addEventListener('click', () => exportData(S.tiendas, `aperturas_respaldo_${todayISO()}.json`));
$('#importInput').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); });
$('#themeBtn').addEventListener('click', () => {
  const next = { '': 'light', light: 'dark', dark: '' }[Pref.get('ap-theme')] ?? '';
  Pref.set('ap-theme', next);
  if (next) document.documentElement.dataset.theme = next; else delete document.documentElement.dataset.theme;
  renderSidebar(route());
});
document.addEventListener('keydown', e => {
  if (e.target.closest('input, textarea, select, [contenteditable]') || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (e.key === '/' && $('#q')) { e.preventDefault(); $('#q').focus(); }
  else if (e.key.toLowerCase() === 'n' && route().view === 'home') { e.preventDefault(); openStoreDlg(); }
  else if (e.key.toLowerCase() === 'n' && route().view === 'plat') { e.preventDefault(); $('.quick-add input')?.focus(); }
});
window.addEventListener('hashchange', () => { ui.filtersOpen = false; ui.taskFilter = 'todos'; ui.editPlat = false; ui.selPlat = null; ui.selMode = false; ui.sel.clear(); render(); });
window.addEventListener('pagehide', () => { clearTimeout(saveTimer); if (S) DB.set('kv', 'state', S).catch(() => {}); });

/* ---------- Inicio ---------- */
(async function init() {
  await DB.init();
  let s = await DB.get('kv', 'state').catch(() => null);
  if (!s || !Array.isArray(s.tiendas)) s = window.AP_BASE ? { version: CATALOG_VERSION, catalogo: structuredClone(DEFAULT_CATALOG), tiendas: [] } : seedState();
  const soloEjemplo = s.tiendas.every(t => (t.notas || '').startsWith('Tienda de ejemplo') && t.cr === '50AME' && t.nombre === 'OXXO Ameyalli');
  if ((s.version || 1) < CATALOG_VERSION && soloEjemplo) s = seedState();
  if ((s.version || 1) < 3) {
    // Plataformas: Conservación, Administrativo, Comercial (con sus subdepartamentos) y TI
    const old = ['exp', 'con', 'mto', 'ti', 'tel', 'seg', 'ope', 'log', 'com', 'cedis', 'mtto', 'adm'];
    s.catalogo = [...structuredClone(DEFAULT_CATALOG), ...(s.catalogo || []).filter(c => !old.includes(c.id))]; s.version = 3;
  }
  if ((s.version || 1) < 4) {
    // Check list real de TI (solo la plantilla; las tiendas ya creadas conservan sus pasos)
    const ti = (s.catalogo || []).find(c => c.id === 'ti'); if (ti) ti.plantilla = [...TI_STEPS];
    s.version = 4;
  }
  if ((s.version || 1) < 5) {
    // Food Service en Comercial: plantilla y tiendas existentes
    const com = (s.catalogo || []).find(c => c.id === 'com');
    if (com) { com.subs ||= []; if (!com.subs.some(x => x.id === FV_SUB.id)) com.subs.push(structuredClone(FV_SUB)); }
    (s.tiendas || []).forEach(t => {
      normalizeStore(t);
      const p = t.plataformas.find(x => x.pid === 'com');
      if (p && !p.subs.some(x => x.id === FV_SUB.id)) {
        addSubTo(p, FV_SUB, true, t.apertura);
        t.actividad.unshift({ fecha: Date.now(), autor: 'Sistema', pid: 'com', texto: 'Agregó el subdepartamento Food Service con su check list' });
      }
    });
    s.version = 5;
  }
  if ((s.version || 1) < 6) {
    const pp = (s.catalogo || []).find(c => c.id === 'com')?.subs?.find(x => x.id === 'com-precios');
    if (pp) pp.plantilla = [...PP_STEPS];
    (s.tiendas || []).forEach(t => {
      normalizeStore(t);
      const p = t.plataformas.find(x => x.pid === 'com');
      if (!p || !p.subs.some(x => x.id === 'com-precios')) return;
      const untouched = k => k.sub === 'com-precios' && PP_OLD.includes(k.titulo) && k.estado === 'pendiente' && !k.historial.length && !k.imagenes.length;
      p.tasks = p.tasks.filter(k => !untouched(k));
      const have = new Set(subTasks(p, 'com-precios').map(k => k.titulo));
      PP_STEPS.filter(x => !have.has(x)).forEach(x => p.tasks.push(taskFromTpl(x, t.apertura, { sub: 'com-precios' })));
      t.actividad.unshift({ fecha: Date.now(), autor: 'Sistema', pid: 'com', texto: 'Cargó el check list de Precios y Promociones' });
    });
    s.version = 6;
  }
  if ((s.version || 1) < 7) {
    const ab = (s.catalogo || []).find(c => c.id === 'com')?.subs?.find(x => x.id === 'com-abasto');
    if (ab) ab.plantilla = structuredClone(ABASTO_STEPS);
    (s.tiendas || []).forEach(t => {
      normalizeStore(t);
      const p = t.plataformas.find(x => x.pid === 'com');
      if (!p || !p.subs.some(x => x.id === 'com-abasto')) return;
      const have = new Set(subTasks(p, 'com-abasto').map(k => k.titulo));
      const nuevos = ABASTO_STEPS.filter(x => !have.has(x.titulo));
      nuevos.forEach(x => p.tasks.push(taskFromTpl(x, t.apertura, { sub: 'com-abasto' })));
      if (nuevos.length) t.actividad.unshift({ fecha: Date.now(), autor: 'Sistema', pid: 'com', texto: 'Cargó el check list de Seguimiento Abasto' });
    });
    s.version = 7;
  }
  if ((s.version || 1) < 8) {
    // Seguimiento Abasto: se quitan las actividades que son de otras áreas (si nadie las ha movido)
    const ab = (s.catalogo || []).find(c => c.id === 'com')?.subs?.find(x => x.id === 'com-abasto');
    if (ab) ab.plantilla = structuredClone(ABASTO_STEPS);
    (s.tiendas || []).forEach(t => {
      normalizeStore(t);
      const p = t.plataformas.find(x => x.pid === 'com');
      if (!p) return;
      const quitar = k => k.sub === 'com-abasto' && NO_ABASTO.includes(k.titulo) && k.estado === 'pendiente' && !k.historial.length && !k.imagenes.length;
      const n = p.tasks.filter(quitar).length;
      if (!n) return;
      p.tasks = p.tasks.filter(k => !quitar(k));
      t.actividad.unshift({ fecha: Date.now(), autor: 'Sistema', pid: 'com', texto: 'Seguimiento Abasto: se dejaron solo las actividades a cargo de Abasto' });
    });
    s.version = 8;
  }
  if ((s.version || 1) < 9) {
    const pc = (s.catalogo || []).find(c => c.id === 'com')?.subs?.find(x => x.id === 'com-procesos');
    if (pc) pc.plantilla = structuredClone(PROCESOS_STEPS);
    (s.tiendas || []).forEach(t => {
      normalizeStore(t);
      const p = t.plataformas.find(x => x.pid === 'com');
      if (!p || !p.subs.some(x => x.id === 'com-procesos')) return;
      const have = new Set(subTasks(p, 'com-procesos').map(k => k.titulo));
      const nuevos = PROCESOS_STEPS.filter(x => !have.has(x.titulo));
      nuevos.forEach(x => p.tasks.push(taskFromTpl(x, t.apertura, { sub: 'com-procesos' })));
      if (nuevos.length) t.actividad.unshift({ fecha: Date.now(), autor: 'Sistema', pid: 'com', texto: 'Cargó el check list de Procesos Comerciales' });
    });
    s.version = 9;
  }
  if ((s.version || 1) < 10) {
    // Ejecución Comercial: su check list
    const com = (s.catalogo || []).find(c => c.id === 'com');
    const ej = com?.subs?.find(x => x.id === 'com-ejecucion'); if (ej) ej.plantilla = structuredClone(EJECUCION_STEPS);
    (s.tiendas || []).forEach(t => {
      normalizeStore(t);
      const p = t.plataformas.find(x => x.pid === 'com');
      if (!p) return;
      if (!p.subs.some(x => x.id === 'com-ejecucion')) return;
      const have = new Set(subTasks(p, 'com-ejecucion').map(k => k.titulo));
      const nuevos = EJECUCION_STEPS.filter(x => !have.has(x.titulo));
      nuevos.forEach(x => p.tasks.push(taskFromTpl(x, t.apertura, { sub: 'com-ejecucion' })));
      if (nuevos.length) t.actividad.unshift({ fecha: Date.now(), autor: 'Sistema', pid: 'com', texto: 'Cargó el check list de Ejecución Comercial' });
    });
    s.version = 10;
  }
  if ((s.version || 1) < 11) {
    // Food Venience pasa a Mercadeo: sus pasos se mueven y desaparece el subdepartamento Food Service
    const com = (s.catalogo || []).find(c => c.id === 'com');
    if (com) {
      const me = com.subs?.find(x => x.id === 'com-mercadeo');
      if (me) { me.nombre = MERCADEO_FV; if (!me.plantilla?.length) me.plantilla = structuredClone(FV_SUB.plantilla); }
      com.subs = (com.subs || []).filter(x => x.id !== FV_SUB.id);
    }
    (s.tiendas || []).forEach(t => {
      normalizeStore(t);
      const p = t.plataformas.find(x => x.pid === 'com');
      if (!p) return;
      const me = p.subs.find(x => x.id === 'com-mercadeo');
      if (!me) return;
      me.nombre = MERCADEO_FV;
      p.tasks.forEach(k => { if (k.sub === FV_SUB.id) k.sub = 'com-mercadeo'; });
      p.subs = p.subs.filter(x => x.id !== FV_SUB.id);
    });
    s.version = 11;
  }
  S = s;
  if (!Array.isArray(S.catalogo)) S.catalogo = structuredClone(DEFAULT_CATALOG);
  S.catalogo.forEach(normalizeCatalog);
  S.tiendas.forEach(normalizeStore);
  applyBase();
  $$('[data-ic]').forEach(el => { el.innerHTML = ic(el.dataset.ic); });
  const ver = window.APP_VERSION ? `Versión ${window.APP_VERSION}${window.APP_BUILD ? ` · ${window.APP_BUILD}` : ''}` : '';
  $('#appVersion').textContent = ver;
  $('#helpLegend').innerHTML = STATUS_KEYS.map(k => `<li>${stTag(k)}<span>${({ pendiente: 'Aún no se empieza.', proceso: 'Ya se está trabajando.', bloqueado: 'No se puede avanzar; deja un comentario con lo que falta.', completado: 'Terminado.', na: 'No aplica en esta tienda; no cuenta en el porcentaje.' })[k]}</span></li>`).join('');
  save(); render();
  if (!Pref.get('ap-help-seen')) openHelp();
  if (!DB.persistent) toast('Este navegador no permite guardar imágenes; exporta un respaldo antes de cerrar.', true);
  navigator.storage?.persist?.().catch(() => {});
  ui.booted = true;
  window.APSync?.start(); // avance compartido (Supabase)
  // App instalable y sin internet (en el sitio publicado; en local solo con ?sw)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || new URLSearchParams(location.search).has('sw'))) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
/* Altura real de la barra superior en celular, para que la barra de la tienda quede justo debajo */
if ('ResizeObserver' in window) new ResizeObserver(([e]) => document.documentElement.style.setProperty('--topbar', `${Math.round(e.target.getBoundingClientRect().height)}px`)).observe($('.sidebar'));
