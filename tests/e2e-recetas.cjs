// E2E modo local de Recetas: el Dueño firma una receta, se aplica desde Curación y queda "Aplicada".
// Correr con `npx vite preview --port 4173` levantado. SHOTS=<carpeta> guarda capturas.
const { chromium } = require(process.env.PW ?? '/opt/npm-tools/node_modules/playwright')
let bad = 0; const ok = (n, c) => { console.log((c ? 'ok   ' : 'FAIL ') + n); if (!c) bad++ }
const SHOTS = process.env.SHOTS, URL = 'http://localhost:4173/'
;(async () => {
  const b = await chromium.launch()
  for (const [nombre, viewport] of [['pc', { width: 1280, height: 900 }], ['celu', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport, deviceScaleFactor: nombre === 'celu' ? 2 : 1 }); const p = await ctx.newPage()
    const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => { errs.push('dialogo nativo: ' + d.message()); d.dismiss() })
    await ctx.route(/tiles\.maps\.eox\.at|arcgis|api\.met\.no|wikipedia/, (r) => r.abort())
    const shot = async (n) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${nombre}-${n}.png`, fullPage: false }) }
    await p.goto(URL); await p.waitForSelector('.tour'); await p.click('.tour button:has-text("Saltear")')
    await p.goto(URL + '#/fincas'); await p.fill('label:has-text("Nombre") input', 'Lote del río'); await p.click('button:has-text("Guardar finca")'); await p.waitForSelector('[data-cell]')
    await p.goto(URL + '#/curacion'); await p.click('button:has-text("Cargar productos de ejemplo")'); await p.waitForSelector('text=Recetas del agrónomo')
    await p.click('button:has-text("+ Nueva receta")')
    await p.click('.recetas .chips button:has-text("Lote del río")'); await p.click('.recetas .cpick button:has-text("Algunos cuadros")'); await p.click('.recetas .cpick .cell >> nth=0')
    await p.fill('label:has-text("Motivo") input', 'Carpocapsa, 2.ª generación')
    await p.click('.recetas .chips button.chip:has-text("+ ") >> nth=0')
    await p.fill('label:has-text("Tu matrícula") input', 'MP 1234')
    await shot('nueva-receta')
    await p.click('button:has-text("Firmar receta")'); await p.waitForSelector('.receta')
    ok(`${nombre}: la receta queda para aplicar`, /Para aplicar/.test(await p.innerText('.receta')) && /MP 1234/.test(await p.innerText('.receta')))
    await shot('receta-para-aplicar')
    await p.click('.receta button:has-text("Aplicar")'); await p.waitForSelector('text=Estás aplicando una')
    ok(`${nombre}: la cura arranca con los productos de la receta`, (await p.locator('.cura-item').count()) === 1)
    await p.click('button:has-text("Siguiente")')
    ok(`${nombre}: el responsable técnico viene de la receta`, /MP 1234/.test(await p.inputValue('label:has-text("Quién indicó la cura") input').catch(() => '')) || /MP 1234/.test(await p.innerText('.como-resumen').catch(() => '')))
    await shot('cura-desde-receta')
    await p.fill('label:has-text("Quién aplicó") input', 'Pedro').catch(() => {})
    await p.click('button:has-text("Siguiente")'); await p.click('button:has-text("Guardar cura")'); await p.waitForSelector('text=Cura guardada')
    ok(`${nombre}: no quedan recetas para aplicar`, await p.isVisible('text=No hay recetas para aplicar.'))
    await p.click('button:has-text("Ver las anteriores")')
    ok(`${nombre}: la receta figura como aplicada`, /Aplicada/.test(await p.innerText('.receta')))
    ok(`${nombre}: sin errores`, errs.length === 0); if (errs.length) console.log(errs)
    await ctx.close()
  }
  await b.close(); process.exit(bad ? 1 : 0)
})()
