// E2E modo local de Stock: finca de ejemplo, galpón con lotes, compra nueva, cura que toma el lote sola y descuenta, n° SENASA del producto.
const { chromium } = require(process.env.PW ?? '/opt/npm-tools/node_modules/playwright')
const OUT = process.env.SHOTS ?? require('node:os').tmpdir()   // capturas
;(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}); const errs = []
  for (const [nom, vp] of [['pc', { width: 1280, height: 900 }], ['celu', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: nom === 'celu' ? 2 : 1 }); const p = await ctx.newPage()
    p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => { errs.push('dialogo ' + d.message()); d.dismiss() })
    await ctx.route(/tiles\.maps\.eox\.at|arcgis|api\.met\.no|wikipedia/, (r) => r.abort())
    await p.goto('http://localhost:4173/'); await p.waitForSelector('.tour')
    for (let i = 0; i < 4; i++) await p.click('.tour button:has-text("Siguiente")')
    await p.waitForTimeout(500); await p.click('.tour button:has-text("Ver finca de ejemplo")'); await p.waitForSelector('.banner.ejemplo')
    await p.goto('http://localhost:4173/#/stock'); await p.waitForSelector('h1:has-text("Stock de insumos")'); await p.waitForTimeout(400)
    const galpon = () => p.innerText('section.card:has(h2:has-text("En el galpón"))')
    console.log(nom, 'galpón:', (await galpon()).replace(/\n/g, ' | '))
    console.log(nom, 'avisos:', (await p.locator('section.card:has(h2:has-text("Para mirar"))').count()) ? (await p.innerText('section.card:has(h2:has-text("Para mirar"))')).replace(/\n/g, ' | ') : 'ninguno')
    await p.screenshot({ path: `${OUT}/${nom}-galpon.png`, fullPage: false })
    // compra nueva de Azufre con lote y vencimiento
    await p.selectOption('label:has-text("Agroquímico") select', { label: 'Azufre mojable' })
    await p.fill('label:has-text("Cantidad") input', '25'); await p.fill('label:has-text("Lote del envase") input', 'AZ-77'); await p.fill('label:has-text("Vencimiento") input', '2028-06-30')
    await p.fill('label:has-text("Remito o factura") input', 'Rto 0002-00009999')
    await p.click('button:has-text("Guardar compra")'); await p.waitForSelector('text=Compra guardada'); console.log(nom, 'compra ok')
    if (nom === 'pc') await p.locator('section.card:has(h2:has-text("Cargar compra"))').screenshot({ path: `${OUT}/pc-cargar-compra.png` })
    // cura nueva con Spinosad y Azufre: el lote se toma solo
    await p.goto('http://localhost:4173/#/curacion'); await p.waitForSelector('h1:has-text("Registrar cura")')
    await p.click('.chips button.chip:has-text("Finca de ejemplo")'); await p.click('button:has-text("Siguiente")')
    await p.click('.prod-tile:has-text("Spinosad")'); await p.click('.prod-tile:has-text("Azufre mojable")'); await p.waitForTimeout(200)
    console.log(nom, 'lotes en la cura:', (await p.locator('.lote-item').allInnerTexts()).join(' / '))
    await p.locator('.cura-item').first().screenshot({ path: `${OUT}/${nom}-cura-lote.png` })
    await p.click('button:has-text("Siguiente")'); await p.click('button:has-text("Siguiente")')
    const conf = await p.innerText('section.card:has(h2:has-text("Revisá antes de guardar"))'); console.log(nom, 'confirmar:', conf.replace(/\n/g, ' | ').slice(0, 600))
    await p.locator('section.card:has(h2:has-text("Revisá antes de guardar"))').screenshot({ path: `${OUT}/${nom}-cura-confirmar.png` })
    await p.click('button:has-text("Guardar cura")'); await p.waitForSelector('text=Cura guardada')
    await p.goto('http://localhost:4173/#/stock'); await p.waitForSelector('h1:has-text("Stock de insumos")'); await p.waitForTimeout(400)
    console.log(nom, 'galpón después:', (await galpon()).replace(/\n/g, ' | '))
    if (nom === 'pc') {
      // contar lo que hay
      const li = p.locator('li.stock-item:has-text("Aceite mineral")'); await li.locator('button:has-text("Contar lo que hay")').click()
      await li.locator('input').fill('9'); await li.locator('button:has-text("Ajustar")').click(); await p.waitForTimeout(300)
      console.log('aceite tras contar:', (await li.innerText()).replace(/\n/g, ' | '))
      // n° SENASA en el producto, y en el cuaderno
      await p.goto('http://localhost:4173/#/curacion'); await p.waitForSelector('h1:has-text("Registrar cura")')
      await p.click('summary:has-text("Mis productos")'); await p.click('button[aria-label="Editar Spinosad"]')
      await p.fill('label:has-text("N° de inscripción SENASA") input', '33.456'); await p.click('button:has-text("Guardar cambios")'); await p.waitForTimeout(300)
      console.log('producto:', (await p.innerText('details li:has-text("Spinosad")')).replace(/\n/g, ' | '))
      await p.locator('details.card').screenshot({ path: `${OUT}/pc-producto-senasa.png` })
    }
    await ctx.close()
  }
  console.log('errores:', errs); await b.close(); if (errs.length) process.exit(1)
})()
