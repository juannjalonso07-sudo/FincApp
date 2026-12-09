// E2E modo local de Tareas: responsable (equipo y persona sin la app), finca y cuadros, foto, editar y "Para mí".
// Correr con `npx vite preview --port 4173` levantado (como e2e-local.cjs). SHOTS=<carpeta> guarda capturas.
const { chromium } = require(process.env.PW ?? '/opt/npm-tools/node_modules/playwright')
const path = require('node:path')
let bad = 0; const ok = (n, c) => { console.log((c ? 'ok   ' : 'FAIL ') + n); if (!c) bad++ }
const SHOTS = process.env.SHOTS, URL = 'http://localhost:4173/'
;(async () => {
  const b = await chromium.launch()
  for (const [nombre, viewport] of [['pc', { width: 1280, height: 900 }], ['celu', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport, deviceScaleFactor: nombre === 'celu' ? 2 : 1 }); const p = await ctx.newPage()
    const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => { errs.push('dialogo nativo: ' + d.message()); d.dismiss() })
    await ctx.route(/tiles\.maps\.eox\.at|arcgis|api\.met\.no|wikipedia/, (r) => r.abort())
    const shot = async (n) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${nombre}-${n}.png`, fullPage: false }) }
    // Equipo guardado (como si ya se hubiera pedido al servidor) para poder asignar.
    await p.goto(URL); await p.evaluate(() => {
      localStorage.setItem('fincapp.equipo:local', JSON.stringify([{ u: 'juan', n: 'Juan', rol: 'owner' }, { u: 'pedro', n: 'Pedro', rol: 'manager' }]))
    })
    await p.reload(); await p.waitForSelector('.tour'); await p.click('.tour button:has-text("Saltear")')
    await p.goto(URL + '#/fincas'); await p.fill('label:has-text("Nombre") input', 'Lote del río'); await p.click('button:has-text("Guardar finca")'); await p.waitForSelector('[data-cell]')
    await p.goto(URL + '#/tareas'); await p.waitForSelector('text=¿Quién la hace?')
    ok(`${nombre}: el equipo aparece para asignar`, (await p.locator('label:has-text("¿Quién la hace?") option').allInnerTexts()).join('|') === 'Nadie en particular|Juan|Pedro|Otra persona (sin la app)…')
    await p.fill('label:has-text("¿Qué hay que hacer?") input', 'Atar las plantas nuevas')
    await p.selectOption('label:has-text("Finca (opcional)") select', { label: 'Lote del río' })
    await p.click('.cpick button:has-text("Algunos cuadros")'); await p.click('.cpick .cell >> nth=0'); await p.click('.cpick .cell >> nth=1')
    await p.selectOption('label:has-text("¿Quién la hace?") select', { label: 'Pedro' })
    await p.fill('label:has-text("Detalle") textarea', 'Empezar por la hilera 10')
    await p.setInputFiles('input[type=file]:not([capture])', path.join(__dirname, '..', 'public', 'icon-512.png'))
    await p.waitForSelector('.prod-elegir img.prod-foto')
    await shot('nueva')
    await p.click('button:has-text("+ Agregar tarea")'); await p.waitForSelector('.row.tarea')
    const fila = await p.innerText('.row.tarea')
    ok(`${nombre}: la tarea muestra responsable, finca, cuadros y detalle`, /Pedro/.test(fila) && /Lote del río \(cuadros 1 y 2\)/.test(fila) && /hilera 10/.test(fila))
    ok(`${nombre}: la foto se ve en la lista`, await p.isVisible('.row.tarea img.prod-foto'))
    await p.fill('label:has-text("¿Qué hay que hacer?") input', 'Revisar goteros'); await p.selectOption('label:has-text("¿Quién la hace?") select', 'otro:')
    await p.click('button:has-text("+ Agregar tarea")'); ok(`${nombre}: pide el nombre de la persona sin la app`, await p.isVisible('text=Escribí el nombre de quién la tiene que hacer.'))
    await p.fill('label:has-text("Nombre") input', 'Don Ramón'); await p.click('button:has-text("+ Agregar tarea")'); await p.waitForTimeout(200)
    ok(`${nombre}: persona sin la app`, await p.isVisible('.row.tarea .pill2:has-text("Don Ramón")'))
    await p.click('.row.tarea:has-text("Atar") button:has-text("Editar")')
    ok(`${nombre}: Editar carga la tarea con su foto`, (await p.inputValue('label:has-text("¿Qué hay que hacer?") input')) === 'Atar las plantas nuevas' && await p.isVisible('.prod-elegir img.prod-foto') && (await p.locator('.cpick .cell.on').count()) === 2)
    await shot('editando')
    await p.selectOption('label:has-text("¿Quién la hace?") select', { label: 'Juan (vos)' }).catch(() => p.selectOption('label:has-text("¿Quién la hace?") select', { label: 'Juan' }))
    await p.click('button:has-text("Guardar corrección")'); await p.waitForTimeout(200)
    ok(`${nombre}: la corrección se guarda en la misma tarea`, (await p.locator('.row.tarea').count()) === 2 && /Juan/.test(await p.innerText('.row.tarea:has-text("Atar")')))
    await p.click('.seg button:has-text("Para mí")'); await p.waitForTimeout(150)
    ok(`${nombre}: "Para mí" filtra`, (await p.locator('.row.tarea').count()) === 0)   // en modo local "yo" es el equipo, no Juan
    await p.click('.seg button:has-text("Todas")')
    await p.click('.row.tarea:has-text("Atar") .tarea-foto'); ok(`${nombre}: la foto se agranda`, await p.isVisible('.foto-grande img')); await shot('foto-grande'); await p.click('.foto-grande button')
    await shot('lista')
    await p.click('.row.tarea:has-text("Goteros") button:has-text("Quitar"), .row.tarea:has-text("goteros") button:has-text("Quitar")'); await p.click('.dialog button[data-ok]'); await p.waitForTimeout(200)
    ok(`${nombre}: quitar pide confirmación y borra`, (await p.locator('.row.tarea').count()) === 1)
    ok(`${nombre}: sin errores`, errs.length === 0 || (console.log(errs), false))
    await ctx.close()
  }
  await b.close(); process.exit(bad ? 1 : 0)
})()
