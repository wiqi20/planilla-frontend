// QA independiente del paso 8 de mover-comodin.md (STICR_landingpage): sin la transición <etiqueta>.sticr.app.
// Navegador real (Chromium) + backend REAL de la rama chore/quitar-transicion-comodin corriendo en local.
// El HTML se sirve como el host de cada caso; las llamadas a planilla-api.sticr.app se reenvían al backend local
// conservando la cabecera Origin (el navegador aplica el CORS real). La ficha de sticr.app se simula; todo lo demás
// de Internet se bloquea. Datos de ejemplo con prefijo "qa8"; se borran al final.
// Uso:
//   PLAYWRIGHT_DIR=/opt/npm-tools/node_modules CHROME=/opt/pw-browsers/chromium AXE=/ruta/axe.min.js \
//   API_LOCAL=http://localhost:PUERTO PG_URL=postgresql://... PROVISION_SECRET=... BACKEND_DIR=/ruta/planilla-backend \
//   node qa-paso8/plan-paso8.mjs planilla-frontend/index.html <carpeta-capturas>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const req = createRequire(path.join(process.env.PLAYWRIGHT_DIR, '/'));
const { chromium } = req('playwright');
const reqBack = createRequire(path.join(process.env.BACKEND_DIR, 'package.json'));
const { Pool } = reqBack('pg');

const HTML = fs.readFileSync(process.argv[2], 'utf8');
const CAP = process.argv[3];
fs.mkdirSync(CAP, { recursive: true });
const API = process.env.API_LOCAL;
const FICHA = 'https://sticr.app/proyectos/control-de-planilla';
const AXE = fs.readFileSync(process.env.AXE, 'utf8');
const SECRETO = process.env.PROVISION_SECRET;
const pool = new Pool({ connectionString: process.env.PG_URL });

const resultados = [];
function marcar(id, ok, detalle = '') { resultados.push({ id, ok, detalle }); console.log(`${ok ? 'ok  ' : 'FALLA'} ${id}: ${detalle}`); }
// Observaciones que no deciden el veredicto (por ejemplo, reglas best-practice de axe que no son WCAG).
function informar(id, detalle) { resultados.push({ id, ok: true, info: true, detalle }); console.log(`info ${id}: ${detalle}`); }

async function provision(ruta, body) {
  const r = await fetch(API + '/api/provision' + ruta, { method: 'POST', headers: { 'content-type': 'application/json', 'x-provision-secret': SECRETO }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${ruta} ${r.status} ${await r.text()}`);
  return r.json();
}

const id = crypto.randomBytes(3).toString('hex');
const EMP = `qa8c${id}`, USR = 'duenoq8', CLAVE = 'clave-ejemplo-qa8-1';

const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
async function abrir(host, { ancho = 1280, alto = 800, tema = 'light' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: alto }, colorScheme: tema });
  const page = await ctx.newPage();
  const llamadas = [];
  const acao = [];
  const errores = [];
  page.on('pageerror', (e) => errores.push(String(e)));
  await page.route('**/*', async (route) => {
    const r = route.request();
    const url = new URL(r.url());
    if (url.hostname === host && url.pathname === '/') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML });
    if (url.href === FICHA) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>Ficha</title><h1>Control de Planilla</h1>' });
    if (url.hostname === 'planilla-api.sticr.app') {
      llamadas.push(`${r.method()} ${url.pathname}${url.search}`);
      try {
        const resp = await route.fetch({ url: API + url.pathname + url.search });
        acao.push(resp.headers()['access-control-allow-origin'] || null);
        return await route.fulfill({ response: resp });
      } catch { return; }
    }
    return route.abort('blockedbyclient').catch(() => {});
  });
  await page.goto(`https://${host}/`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  return { ctx, page, llamadas, acao, errores };
}
const listo = (page) => page.waitForFunction(() => {
  if (location.href.startsWith('https://sticr.app/')) return true;
  const a = document.documentElement.getAttribute('data-direccion');
  if (a === 'no-existe') return true;
  if (a === 'comprobando' || a === 'redirigiendo') return false;
  const v = (i) => { const n = document.getElementById(i); return n && n.offsetParent !== null; };
  return v('loginForm') || v('appWrap') || v('demoNoDisponible');
}, null, { timeout: 20000 });
const estado = (page) => page.evaluate(() => {
  const v = (i) => { const n = document.getElementById(i); return !!n && n.offsetParent !== null; };
  return {
    url: location.href,
    attr: document.documentElement.getAttribute('data-direccion'),
    noindex: !!document.querySelector('meta[name=robots][content=noindex]'),
    form: v('loginForm'), app: v('appWrap'), noExiste: v('direccionNoExiste'),
    texto: ((document.getElementById('direccionNoExiste') || {}).innerText || '').split('\n')[0],
    desborde: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    banner: v('demoBanner') ? document.getElementById('demoBanner').innerText.replace(/\s+/g, ' ').trim() : '',
  };
});
async function axe(page, etiquetas = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']) {
  if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ content: AXE });
  return page.evaluate(async (runOnly) => (await window.axe.run(document, { runOnly }))
    .violations.map((v) => `${v.id}(${v.impact}) x${v.nodes.length} ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`), etiquetas);
}
// Contraste WCAG de un elemento contra el primer fondo opaco de sus ancestros.
const estiloPestanas = (page) => page.evaluate(() => {
  const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const fondo = (el) => { for (let n = el; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length === 3 || (c.length === 4 && c[3] > 0.99)) return c.slice(0, 3); } return [255, 255, 255]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  return [...document.querySelectorAll('.tab-btn')].filter((b) => b.offsetParent !== null).map((b) => {
    const s = getComputedStyle(b);
    return { texto: b.textContent.trim(), activa: b.classList.contains('active'), color: s.color, peso: s.fontWeight,
      borde: `${s.borderBottomWidth} ${s.borderBottomStyle} ${s.borderBottomColor}`,
      contraste: Math.round(ratio(rgb(s.color).slice(0, 3), fondo(b)) * 100) / 100 };
  });
});

try {
  await provision('/empresa', { nombreEmpresa: 'Pulpería Ejemplo QA8', subdominio: EMP, stripeSubscriptionId: `sub_${EMP}` });
  await provision('/admin', { subdominio: EMP, stripeSubscriptionId: `sub_${EMP}`, usuario: USR, password: CLAVE });

  // P1. <empresa>.planilla.sticr.app con empresa existente → ingreso; entra con CORS real; cerrar sesión y volver.
  {
    const host = `${EMP}.planilla.sticr.app`;
    const o = await abrir(host);
    await listo(o.page);
    const e = await estado(o.page);
    marcar('P1a empresa existente → formulario de ingreso, sin noindex', e.form && !e.noindex && !e.noExiste && o.llamadas.some((l) => l.startsWith('GET /api/auth/direccion')), JSON.stringify({ ...e, llamadas: o.llamadas }));
    await o.page.fill('#loginUsuario', USR);
    await o.page.fill('#loginPassword', CLAVE);
    await o.page.click('#loginForm button[type=submit]');
    const entro = await o.page.waitForFunction(() => document.getElementById('appWrap').offsetParent !== null, null, { timeout: 15000 }).then(() => true, () => false);
    marcar('P1b entra con usuario y clave; CORS devuelve su origen', entro && o.acao.length > 0 && o.acao.every((a) => a === `https://${host}`), JSON.stringify({ acao: [...new Set(o.acao)] }));
    const salir = o.page.locator('#logoutBtn');
    if (await salir.isVisible()) {
      await salir.click();
      const volvio = await o.page.waitForFunction(() => document.getElementById('loginForm').offsetParent !== null, null, { timeout: 10000 }).then(() => true, () => false);
      marcar('P1c cerrar sesión vuelve al ingreso', volvio);
    } else marcar('P1c cerrar sesión vuelve al ingreso', false, 'sin botón de salir');
    marcar('P1d sin errores de JavaScript', o.errores.length === 0, o.errores.join(' | '));
    await o.ctx.close();
  }

  // P2. demo.planilla.sticr.app → demo con el aviso de contratar, sin consultar /direccion.
  {
    const o = await abrir('demo.planilla.sticr.app');
    await listo(o.page);
    const e = await estado(o.page);
    marcar('P2 demo.planilla.sticr.app → demo', e.app && !e.form && !e.noindex && /Contratar este sistema/.test(e.banner) && !o.llamadas.some((l) => l.includes('/direccion')), JSON.stringify({ banner: e.banner, llamadas: o.llamadas.slice(0, 4) }));
    await o.ctx.close();
  }

  // P3. planilla.sticr.app → ficha.
  {
    const o = await abrir('planilla.sticr.app');
    await listo(o.page);
    const e = await estado(o.page);
    marcar('P3 planilla.sticr.app → ficha, sin llamadas a la API', e.url === FICHA && o.llamadas.length === 0, JSON.stringify({ url: e.url, llamadas: o.llamadas }));
    await o.ctx.close();
  }

  // P4. Cualquier *.sticr.app de un nivel → "Esta dirección no existe" sin llamar a la API. Incluye el nombre de una
  // empresa que SÍ existe (EMP.sticr.app): no debe filtrarse a su ingreso por la forma vieja.
  for (const host of ['cliente.sticr.app', 'demo.sticr.app', 'crumble.sticr.app', `${EMP}.sticr.app`, 'planilla-api.sticr.app', 'pasteleria-demo.sticr.app', 'www.sticr.app', 'sticr.app']) {
    for (const [ancho, tema] of [[1280, 'light'], [390, 'dark']]) {
      const o = await abrir(host, { ancho, tema });
      await listo(o.page);
      await o.page.waitForTimeout(400); // da tiempo a cualquier llamada tardía
      const e = await estado(o.page);
      marcar(`P4 ${host} (${ancho}, ${tema}) → no existe sin API`, e.noExiste && e.texto === 'Esta dirección no existe' && e.noindex && !e.form && !e.app && o.llamadas.length === 0 && !e.desborde,
        JSON.stringify({ texto: e.texto, noindex: e.noindex, llamadas: o.llamadas }));
      if (['cliente.sticr.app', 'demo.sticr.app', 'crumble.sticr.app'].includes(host)) await o.page.screenshot({ path: path.join(CAP, `no-existe-${host.split('.')[0]}-${ancho}-${tema}.png`), fullPage: true });
      if (host === 'demo.sticr.app' && ancho === 1280) { const v = await axe(o.page); marcar('P4 axe en "no existe" (demo.sticr.app)', v.length === 0, v.join(' ; ')); }
      await o.ctx.close();
    }
  }

  // P5. CORS real del backend (petición HTTP directa con la cabecera Origin; la intercepción de Playwright no sirve para
  // esto porque route.fulfill entrega la respuesta sin el control CORS del navegador).
  {
    const ver = async (origen) => (await fetch(`${API}/api/auth/direccion?valor=demo`, { headers: { Origin: origen } })).headers.get('access-control-allow-origin');
    const rechazados = ['https://demo.sticr.app', 'https://cliente.sticr.app', 'https://crumble.sticr.app', `https://${EMP}.sticr.app`, 'https://a.b.planilla.sticr.app'];
    const aceptados = ['https://demo.planilla.sticr.app', `https://${EMP}.planilla.sticr.app`, 'https://planilla.sticr.app', 'https://sticr.app'];
    const r = {}; for (const o of [...rechazados, ...aceptados]) r[o] = await ver(o);
    marcar('P5 CORS real: *.sticr.app de un nivel sin permiso; *.planilla.sticr.app, la raíz y sticr.app con su origen',
      rechazados.every((o) => r[o] === null) && aceptados.every((o) => r[o] === o), JSON.stringify(r));
  }

  // P6. Contraste de la demo: capturas por tema y ancho, axe completo, pestaña activa distinguible, teclado.
  for (const tema of ['light', 'dark']) {
    for (const ancho of [1280, 390]) {
      const o = await abrir('demo.planilla.sticr.app', { ancho, alto: ancho === 390 ? 844 : 800, tema });
      await listo(o.page);
      await o.page.waitForFunction(() => document.querySelectorAll('#tab-empleados .emp-item, #tab-empleados li').length > 0, null, { timeout: 10000 }).catch(() => {});
      const temaReal = await o.page.evaluate(() => document.documentElement.getAttribute('data-theme'));
      const tabs = await estiloPestanas(o.page);
      const activa = tabs.find((t) => t.activa), resto = tabs.filter((t) => !t.activa);
      const distinta = activa && resto.every((t) => Number(activa.peso) - Number(t.peso) >= 200 && activa.borde.startsWith('2px solid') && !/transparent|rgba\(0, 0, 0, 0\)/.test(activa.borde) && /transparent|rgba\(0, 0, 0, 0\)/.test(t.borde));
      marcar(`P6a pestaña activa distinguible sin depender del color (${tema}, ${ancho})`, temaReal === tema && distinta, JSON.stringify({ activa, inactiva: resto[0] }));
      marcar(`P6b contraste de las pestañas >= 4.5:1 (${tema}, ${ancho})`, tabs.every((t) => t.contraste >= 4.5), tabs.map((t) => `${t.texto}:${t.contraste}`).join(', '));
      await o.page.screenshot({ path: path.join(CAP, `demo-colaboradores-${tema}-${ancho}.png`), fullPage: false });
      const fallas = [];
      const practicas = new Set();
      for (const t of ['empleados', 'colilla', 'boletas', 'reporte', 'historial', 'admin']) {
        await o.page.click(`.tab-btn[data-tab="${t}"]`);
        await o.page.waitForTimeout(250);
        const v = await axe(o.page);
        if (v.length) fallas.push(`${t}: ${v.join(' ; ')}`);
        const bp = await axe(o.page, ['best-practice']);
        if (bp.length) practicas.add(bp.map((x) => x.split(' ')[0]).join(' ; '));
        if (t === 'colilla' || t === 'reporte') await o.page.screenshot({ path: path.join(CAP, `demo-${t}-${tema}-${ancho}.png`), fullPage: false });
      }
      marcar(`P6c axe WCAG (2.0/2.1 A y AA, 2.2 AA) sin violaciones en las 6 pestañas (${tema}, ${ancho})`, fallas.length === 0, fallas.join(' || '));
      if (practicas.size) informar(`P6g axe best-practice, no WCAG (${tema}, ${ancho})`, [...practicas].join(' | '));
      const desborde = await o.page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      marcar(`P6d sin desborde horizontal de la página (${tema}, ${ancho})`, !desborde);
      // Teclado: foco en la primera pestaña, Tab a la siguiente, Enter la activa; el foco se ve.
      await o.page.click('.tab-btn[data-tab="empleados"]');
      await o.page.focus('.tab-btn[data-tab="empleados"]');
      await o.page.keyboard.press('Tab');
      const foco = await o.page.evaluate(() => { const a = document.activeElement; const s = getComputedStyle(a); return { tab: a.dataset.tab, outline: `${s.outlineStyle} ${s.outlineWidth}`, sombra: s.boxShadow }; });
      await o.page.keyboard.press('Enter');
      const activaTeclado = await o.page.evaluate(() => document.querySelector('.tab-btn.active').dataset.tab);
      marcar(`P6e teclado: Tab llega a la siguiente pestaña, foco visible y Enter la activa (${tema}, ${ancho})`,
        foco.tab === 'colilla' && activaTeclado === 'colilla' && (foco.outline !== 'none 0px' || foco.sombra !== 'none'), JSON.stringify({ foco, activaTeclado }));
      if (ancho === 1280) await o.page.screenshot({ path: path.join(CAP, `demo-foco-teclado-${tema}-1280.png`), clip: { x: 0, y: 0, width: 1280, height: 420 } });
      marcar(`P6f sin errores de JavaScript (${tema}, ${ancho})`, o.errores.length === 0, o.errores.join(' | '));
      await o.ctx.close();
    }
  }
} catch (e) {
  marcar('ejecución', false, String(e && e.stack || e));
} finally {
  await pool.query('DELETE FROM empresas WHERE subdominio = $1', [EMP]).catch(() => {});
  await pool.end();
  await browser.close();
}
const malos = resultados.filter((r) => !r.ok);
fs.writeFileSync(path.join(CAP, 'resultados-plan-paso8.json'), JSON.stringify(resultados, null, 2));
console.log(`\n${resultados.length - malos.length} de ${resultados.length} ok`);
process.exit(malos.length ? 1 : 0);
