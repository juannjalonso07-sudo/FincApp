// E2E modo local de labores de terceros: finca de ejemplo, cargar una poda por jornal, aprobar, rechazar, marcar pagada,
// corregir algo aprobado (vuelve a quedar por aprobar) y ver que en Costos solo suma lo aprobado.
const { chromium } = require(process.env.PW ?? '/opt/npm-tools/node_modules/playwright')
const OUT = process.env.SHOTS ?? require('node:os').tmpdir()   // capturas
const ok = (c, m) => { if (!c) { console.error('FALLA:', m); process.exitCode = 1 } else console.log('ok', m) }
;(async () => {
  const b = await chromium.launch(); const errs = []
  for (const [nom, vp] of [['pc', { width: 1280, height: 900 }], ['celu', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: nom === 'celu' ? 2 : 1 }); const p = await ctx.newPage()
    p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => { errs.push('dialogo ' + d.message()); d.dismiss() })
    await ctx.route(/tiles\.maps\.eox\.at|arcgis|api\.met\.no|wikipedia/, (r) => r.abort())
    await p.goto('http://localhost:4173/'); await p.waitForSelector('.tour')
    for (let i = 0; i < 4; i++) await p.click('.tour button:has-text("Siguiente")')
    await p.waitForTimeout(500); await p.click('.tour button:has-text("Ver finca de ejemplo")'); await p.waitForSelector('.banner.ejemplo')
    await p.goto('http://localhost:4173/#/costos'); await p.waitForSelector('h1:has-text("Costos y resultado")'); await p.waitForTimeout(500)
    const banner0 = await p.innerText('.banner.warn'); ok(/labor de terceros está por aprobar \(\$\s112\.000\)/.test(banner0), `${nom}: Costos avisa la pulverización por aprobar`)
    const costo0 = await p.innerText('.tiles .tile >> nth=0')
    await p.goto('http://localhost:4173/#/cuadrillas'); await p.waitForSelector('h1:has-text("Cuadrillas y contratistas")'); await p.waitForTimeout(300)
    ok(await p.isVisible('li.labor:has-text("Pulverizaciones Pérez"):has-text("Por aprobar")'), `${nom}: la pulverización del ejemplo está por aprobar`)
    await p.screenshot({ path: `${OUT}/${nom}-por-aprobar.png`, fullPage: false })
    if (nom === 'pc') {
      // cargar una poda por jornal a la cuadrilla, con tarifa
      const form = p.locator('section.card:has(label:has-text("¿Qué labor?"))')
      await form.locator('label:has-text("¿Quién la hizo?") select').selectOption({ label: 'Cuadrilla Los Álamos' })
      await form.locator('button.chip:has-text("Poda")').click()
      await form.locator('label:has-text("Cantidad") input').fill('6'); await form.locator('label:has-text("Tarifa por jornal") input').fill('40000')
      ok(await form.isVisible('text=Total: $ 240.000'), 'muestra el total antes de guardar')
      await form.scrollIntoViewIfNeeded(); await form.screenshot({ path: `${OUT}/pc-cargar-labor.png` })
      await p.click('button:has-text("Guardar labor")'); await p.waitForSelector('text=Labor guardada')
      // aprobar la poda, rechazar la pulverización
      await p.click('li.labor:has-text("Poda") button:has-text("Aprobar $ 240.000")'); await p.waitForTimeout(200)
      await p.click('li.labor:has-text("Pulverizaciones Pérez") button:has-text("Rechazar")'); await p.fill('input[aria-label="Motivo del rechazo"]', 'Fueron 3 ha, no 4')
      await p.click('li.labor:has-text("Pulverizaciones Pérez") button.btn:has-text("Rechazar")'); await p.waitForTimeout(200)
      await p.click('button.chip:has-text("Todas")')
      ok(await p.isVisible('li.labor:has-text("Poda"):has-text("Aprobada, a pagar")'), 'poda aprobada')
      ok(await p.isVisible('li.labor:has-text("Pulverizaciones Pérez"):has-text("Rechazada"):has-text("Fueron 3 ha")'), 'pulverización rechazada con motivo')
      // corregir la pulverización a 3 ha: vuelve a quedar por aprobar; aprobarla
      await p.click('li.labor:has-text("Pulverizaciones Pérez") button:has-text("Editar")'); await form.locator('label:has-text("Cantidad") input').fill('3')
      await p.click('button:has-text("Guardar corrección")'); await p.waitForSelector('text=Labor corregida')
      ok(await p.isVisible('li.labor:has-text("Pulverizaciones Pérez"):has-text("Corregida: volver a aprobar")'), 'corregida después del rechazo vuelve a aprobar')
      await p.click('li.labor:has-text("Pulverizaciones Pérez") button:has-text("Aprobar $ 84.000")'); await p.waitForTimeout(200)
      // pagar la poda
      await p.click('li.labor:has-text("Poda") button:has-text("Marcar pagada")'); await p.waitForTimeout(200)
      ok(await p.isVisible('li.labor:has-text("Poda"):has-text("Pagada")'), 'poda pagada')
      const tiles = await p.innerText('.tiles'); console.log('tiles:', tiles.replace(/\n/g, ' | '))
      ok(/504\.000[\s\S]*aprobado, a pagar[\s\S]*Pagado: \$\s240\.000/.test(tiles), 'a pagar 504.000 (raleo 420.000 + pulverización 84.000) y pagado 240.000')
      await p.locator('section.card:has-text("Labores de")').screenshot({ path: `${OUT}/pc-labores.png` })
      await p.locator('section.card:has-text("Cuenta con cada uno")').screenshot({ path: `${OUT}/pc-cuenta-contratistas.png` })
      await p.goto('http://localhost:4173/#/costos'); await p.waitForSelector('h1:has-text("Costos y resultado")'); await p.waitForTimeout(500)
      ok(!(await p.innerText('.banner.warn').catch(() => '')).includes('labor'), 'Costos ya no avisa labores por aprobar')
      const fila = await p.innerText('section.card:has(table) >> nth=0'); ok(fila.includes('Labores de terceros'), 'Costos muestra el rubro Labores de terceros')
      console.log('costo antes:', costo0.replace(/\n/g, ' '), '| después:', (await p.innerText('.tiles .tile >> nth=0')).replace(/\n/g, ' '))
      await p.locator('section.card:has(table)').first().screenshot({ path: `${OUT}/pc-costos-terceros.png` })
    } else {
      await p.locator('li.labor:has-text("Pulverizaciones Pérez")').scrollIntoViewIfNeeded(); await p.screenshot({ path: `${OUT}/celu-labor.png` })
      await p.locator('section.card:has-text("Cargar una labor de terceros")').scrollIntoViewIfNeeded(); await p.waitForTimeout(200)
      await p.locator('section.card:has-text("Cargar una labor de terceros") button.chip:has-text("Pulverización")').click()
      await p.screenshot({ path: `${OUT}/celu-cargar-labor.png` })
    }
    await ctx.close()
  }
  console.log('errores:', errs); await b.close(); if (errs.length) process.exit(1)
})()
