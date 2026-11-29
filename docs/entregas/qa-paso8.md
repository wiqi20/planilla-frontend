# Entrega: QA · Control de Planilla (paso 8 de mover el comodín: quitar la transición `<etiqueta>.sticr.app`)

- **Fecha:** 28 nov 2026
- **Rama / archivos:** `docs/qa-paso8` (desde `origin/chore/quitar-transicion-comodin`, dc55083) en `wiqi20/planilla-frontend`: este informe, `qa-paso8/plan-paso8.mjs` (prueba nueva) y `docs/qa-paso8/` (salidas y capturas). Probado: `planilla-backend` `chore/quitar-transicion-comodin` (0673b91 CORS, 793daf7 prueba de SIGTERM, bbfc90c entrega) y `planilla-frontend` `chore/quitar-transicion-comodin` (dc55083).
- **Veredicto:** **APROBADO**

## Resumen
El paso 8 de `docs/proyectos/planilla/mover-comodin.md` (STICR_landingpage) cumple: el frontend ya no reconoce `<etiqueta>.sticr.app` (cae en «Esta dirección no existe» sin llamar a la API) y el CORS del backend ya no da permiso a esos orígenes. La prueba de SIGTERM dejó de ser inestable con la CPU ocupada (0 de 15 fallas; la versión anterior falla 5 de 8 en las mismas condiciones). El cambio de `--ink-soft` en tema claro quita las fallas de contraste sin perder la distinción de la pestaña activa. No hay defectos bloqueantes, altos ni medios; quedan tres observaciones bajas que ya existían antes de este cambio.

## Qué se entrega
- `docs/entregas/qa-paso8.md`: este informe.
- `qa-paso8/plan-paso8.mjs`: prueba de navegador nueva contra el backend real. Cubre la tabla del plan, el CORS real, axe WCAG en las 6 pestañas de la demo (claro y oscuro, 1280 y 390 px), la distinción de la pestaña activa, el teclado y las capturas. Contra el commit anterior (c5bc4b9, con la transición) falla en P4 y P6c, así que atrapa una vuelta atrás.
- `docs/qa-paso8/`: salidas de las cuatro pruebas de navegador (`*.log`, `capturas/resultados-plan-paso8.json`), `sigterm-corridas.txt` y 20 capturas.

## Cómo se comprobó
Entorno: worktrees propios (`/home/claude/wt-qa-paso8-be`, `/home/claude/wt-qa-paso8-fe`), Postgres 16 desechable en `/var/lib/postgresql/qa-paso8-pl-91c3` (localhost:55871), backend real de la rama en localhost:24879 con `DEMO_ENABLED=true`, Chromium de `/opt/pw-browsers`, axe-core 4.14.1. Solo datos de ejemplo (prefijos `qa8`, `qaea`, `qacb`), que se borran al final. No hubo pagos.

| Comprobación | Resultado |
| --- | --- |
| Backend `npm test` completo (`TEST_DATABASE_URL=…/planilla_test`) | **115 de 115**, 0 fallas (153 s) |
| SIGTERM (`test/cierre-arranque.test.js`) 15 veces con la CPU ocupada (2 bucles, nproc=2) | **15 de 15 sin fallas** (6 de 6 pruebas cada vez) |
| Control: la prueba anterior (9f83c6b) con la misma carga, 8 veces | 5 de 8 fallan con ECONNRESET: la carga reproduce la inestabilidad y el arreglo la quita |
| `pruebas/direccion-inexistente.mjs` (API simulada) | 35 de 35 ok; incluye `cliente.sticr.app` y `demo.sticr.app` → no existe, y axe color-contrast de la demo sin fallas |
| `qa-subdominio-inexistente/e2e-backend-real.mjs` (backend real) | **42 de 42 ok**; F10 (`<empresa>.sticr.app`, `demo.sticr.app`, `libre….sticr.app`) → no existe sin llamadas |
| `qa-comodin-planilla/planilla-e2e.mjs` (backend real, CORS real) | **49 de 49 ok**; Q5 y Q7 → no existe sin llamadas |
| `qa-paso8/plan-paso8.mjs` (nueva, backend real) | **52 de 52 ok** (más 4 avisos informativos de axe best-practice, ver pendientes) |
| `npx tsc --noEmit`, `npm run lint`, `npm run build` | No aplican: el frontend es un solo `index.html` sin `package.json` y el backend solo define `npm test` |
| Restos de la transición (`TRANSICI`, `COMODIN_VIEJO`, `permitidoEnTransicion`) en código, pruebas y documentación | Ninguno |

### Tabla del plan (paso 8), con evidencia de `plan-paso8.log`

| Host | Esperado | Obtenido | |
| --- | --- | --- | --- |
| `<empresa existente>.planilla.sticr.app` | Ingreso | Formulario, sin `noindex`, una consulta `/direccion`; entra con usuario y clave, CORS devuelve su origen; cerrar sesión vuelve al ingreso (P1a–d) | Pasa |
| `demo.planilla.sticr.app` | Demo | Demo con «Contratar este sistema», sin consultar `/direccion` ni `noindex` (P2) | Pasa |
| `planilla.sticr.app` | Ficha | `https://sticr.app/proyectos/control-de-planilla`, sin llamadas a la API (P3) | Pasa |
| `cliente.sticr.app`, `demo.sticr.app`, `crumble.sticr.app`, `<empresa existente>.sticr.app`, `planilla-api.sticr.app`, `pasteleria-demo.sticr.app`, `www.sticr.app`, `sticr.app` | «Esta dirección no existe» sin llamar a la API | Ese texto, `noindex`, sin formulario ni app, **0 llamadas** a la API, sin desborde, en 1280 claro y 390 oscuro (P4) | Pasa |
| CORS del backend real | Sin permiso para `*.sticr.app` de un nivel | `demo`, `cliente`, `crumble`, `<empresa>.sticr.app` y `a.b.planilla.sticr.app` sin `Access-Control-Allow-Origin`; `demo.planilla`, `<empresa>.planilla`, `planilla.sticr.app` y `sticr.app` con su origen (P5) | Pasa |

### Contraste (`--ink-soft` = Olive Ink en tema claro)
- **axe WCAG** (2.0/2.1 A y AA, 2.2 AA) en las 6 pestañas de la demo, claro y oscuro, 1280 y 390 px: **0 violaciones** (P6c). En c5bc4b9 había 15 a 19 nodos `color-contrast` por pestaña en tema claro. axe en «no existe»: 0 violaciones.
- **Pestaña activa:** en tema claro activa e inactivas tienen el mismo color (9,65:1). Se distinguen por el peso (700 frente a 500) y el subrayado de 2 px; no depende del color (WCAG 1.4.1). En tema oscuro no cambia nada (activa 14,06:1, inactivas 6,67:1) (P6a, P6b).
- **Teclado:** Tab llega a la pestaña siguiente con un contorno visible de 2 px; Enter la activa (P6e). Sin errores de JavaScript (P6f) y sin desborde de la página (P6d).
- **Capturas revisadas una por una** (`docs/qa-paso8/capturas/`): colaboradores, colilla y reporte en claro y oscuro, a 1280 y 390; foco con teclado; «no existe» de `cliente`, `demo` y `crumble`. Los textos se leen bien. En tema claro, nombres y detalles (salario, antigüedad) ahora tienen el mismo color: la jerarquía la dan el tamaño y la negrita, y se sigue leyendo bien. La pestaña activa se ve claramente en negrita y subrayada.

## Decisiones tomadas
- El CORS se comprobó con peticiones HTTP directas con la cabecera `Origin` (P5) y no con `fetch` desde la página. Al reenviar con `route.fulfill`, Playwright entrega la respuesta sin el control CORS del navegador: una primera versión de P5 «leyó 200» aunque el backend no mandó `Access-Control-Allow-Origin`. Era un problema de la prueba, no de la aplicación.
- Las reglas `best-practice` de axe (no WCAG) se informan aparte y no deciden el veredicto: ya fallaban igual en c5bc4b9.
- Las capturas de los tres scripts existentes quedaron fuera del repositorio (en `/home/claude/capturas-qa-paso8/`). Se suben solo las de la prueba nueva, que cubren los mismos casos.

## Pendientes y riesgos
Observaciones de gravedad **baja**. Todas existían antes de este cambio y ninguna bloquea:

1. **Campo «Fin del período» cortado a 390 px (Reporte general).**
   - **Pasos:** abrir `demo.planilla.sticr.app` a 390 × 844 y entrar a «Reporte general».
   - **Esperado:** los dos campos de fecha caben en la tarjeta.
   - **Obtenido:** el segundo campo sale del borde derecho de la tarjeta. La página no se desborda (lo recorta la tarjeta).
   - **Evidencia:** `capturas/demo-reporte-light-390.png`. Pasa igual en c5bc4b9.
2. **La pestaña activa no se anuncia al lector de pantalla.**
   - **Pasos:** revisar el marcado de `.tab-btn` en `index.html` (líneas ~465–470 y `switchTab`).
   - **Obtenido:** solo cambia la clase `active`; no hay `aria-selected`, `aria-current` ni `role="tab"`. Se ve, pero no se anuncia.
   - **Esperado:** el estado activo se anuncia.
3. **axe best-practice:** `landmark-one-main` y `region` (falta `<main>`) en todas las pestañas (P6g). No es WCAG.

Además:
- No se pudo probar en producción: DNS, certificados, Railway y el humo de 3.4. Eso lo hace DevOps cuando despliegue.
- Antes de unir el PR del backend, confirmar que `CORS_ORIGINS` no está definida en `planilla-api` con valores de la forma vieja (2.2, punto 2 del plan). Si lo estuviera, mandaría sobre este cambio.
- Orden del plan: este paso va después del 7. Si se despliega antes de que `*.sticr.app` deje de apuntar a `planilla-web`, `demo.sticr.app` mostrará «no existe».

## Preguntas para el Project Manager
- ¿Abro las observaciones 1 y 2 como historias aparte para el Frontend de Planilla?

## Dependencias nuevas
- Ninguna en los repositorios. Para correr las pruebas se instaló axe-core 4.14.1 en una carpeta de herramientas fuera de los repositorios.
