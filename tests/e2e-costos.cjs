// E2E modo local de Costos: finca de ejemplo, resumen, tabla por cuadro, gasto en dólares, cotización, precio de un producto y corrección.
const { chromium } = require(process.env.PW ?? '/opt/npm-tools/node_modules/playwright')
const OUT = process.env.SHOTS ?? require('node:os').tmpdir()   // capturas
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
    console.log(nom, 'tiles:', (await p.innerText('.tiles')).replace(/\n/g, ' | '))
    console.log(nom, 'banner:', (await p.locator('.banner.warn').count()) ? (await p.innerText('.banner.warn')).replace(/\n/g, ' | ') : 'sin avisos')
    await p.screenshot({ path: `${OUT}/${nom}-resumen.png`, fullPage: false })
    await p.locator('section.card:has(table)').first().scrollIntoViewIfNeeded(); await p.waitForTimeout(300)
    await p.locator('section.card:has(table)').first().screenshot({ path: `${OUT}/${nom}-finca-por-cuadro.png` })
    console.log(nom, 'tabla:', (await p.innerText('table.tabla')).replace(/\t/g, ' ; ').replace(/\n/g, ' | '))
    if (nom === 'pc') {
      // cargar un gasto a un cuadro, en dólares
      await p.click('section.card:has-text("Cargar un gasto") button.chip:has-text("Asesoramiento")')
      await p.fill('label:has-text("Qué fue") input', 'Análisis de suelo'); await p.selectOption('label:has-text("Monto total") select', 'USD'); await p.fill('label:has-text("Monto total") input', '120')
      await p.click('button:has-text("Guardar gasto")'); await p.waitForSelector('text=Gasto guardado'); console.log('gasto guardado ok')
      await p.waitForSelector('label:has-text("Dólar para sumar") input'); await p.fill('label:has-text("Dólar para sumar") input', '1200'); await p.waitForTimeout(300)
      console.log('con dólar:', (await p.innerText('.tiles')).replace(/\n/g, ' | '))
      await p.locator('section.card:has-text("Cargar un gasto")').screenshot({ path: `${OUT}/pc-cargar-gasto.png` })
      // poner precio a un producto
      const li = p.locator('section.card:has-text("Precios para calcular") li:has-text("Abamectina")'); await li.locator('input').fill('40000'); await li.locator('input').press('Tab'); await p.waitForTimeout(300)
      await p.locator('section.card:has-text("Precios para calcular")').screenshot({ path: `${OUT}/pc-precios.png` })
      // editar y anular
      await p.click('li:has-text("Análisis de suelo") button:has-text("Editar")'); await p.fill('label:has-text("Monto total") input', '150'); await p.click('button:has-text("Guardar corrección")'); await p.waitForSelector('text=Gasto corregido')
      console.log('corregido:', await p.isVisible('li:has-text("Análisis de suelo"):has-text("US$ 150")'))
    }
    await ctx.close()
  }
  console.log('errores:', errs); await b.close(); if (errs.length) process.exit(1)
})()
