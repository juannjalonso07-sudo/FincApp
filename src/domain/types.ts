export type Moneda = 'ARS' | 'USD'
export type Dest = 'exportacion' | 'mercado_interno' | 'industria'
export const DEST: Record<Dest, string> = { exportacion: 'Exportación', mercado_interno: 'Mercado interno', industria: 'Industria' }

/** `geo`: contorno dibujado en el mapa, como [lat, lng]. */
/** `lug`: lugares marcados con ícono (casa, pozo, portón…). */
export interface Lugar { id: string; t: string; n: string; p: [number, number] }
/** Datos de la finca (todos opcionales; las fincas viejas no los tienen). `ha`: hectáreas totales (se cargan a mano o salen del contorno del mapa).
 *  `dom`: domicilio. `renspa`: Registro Nacional Sanitario de Productores Agropecuarios (SENASA). `rut`: número del Registro Único de Tierras y `rutVto` su vencimiento (fecha ISO).
 *  `catastro`: número o nomenclatura catastral. `irr`: número de irrigación (derecho de riego / padrón de Irrigación).
 *  `casa`, `galpon`, `luz`: si tiene casa, galpón y corriente eléctrica (sin cargar = no se sabe). */
export interface Finca { n: string; dest: Dest; cols: number; rows: number; ha?: number; geo?: [number, number][]; lug?: Lugar[]
  dom?: string; renspa?: string; rut?: string; rutVto?: string; catastro?: string; irr?: string; casa?: boolean; galpon?: boolean; luz?: boolean }
/** `i`, `j`: columna y fila en la grilla (puede haber huecos). `nom`: nombre opcional que le pone el productor ("Lote del fondo").
 *  `cond`: sistema de conducción (espaldero, vaso…). `pie`: portainjerto. `viv`: vivero donde se compraron las plantas.
 *  `dh`, `dp`: marco de plantación en metros (entre hileras y entre plantas); `dens` = plantas por hectárea (sale del marco o se carga a mano).
 *  `ha`: superficie bruta (todo el cuadro); `han`: superficie neta plantada, sin callejones, cabeceras ni acequias (sin cargar = igual a la bruta).
 *  `hil`: cantidad de hileras del cuadro. `tplan`: tipo de plantación (tradicional, alta densidad, tresbolillo…). */
/** Plano: `w`, `h` = casillas que ocupa en la grilla (1 si no está); `forma` = cómo se dibuja (ver FORMAS en cuadros.ts).
 *  `tipo`: si está, NO es un cuadro de cultivo sino un elemento del plano (entrada, pasillo, bomba, pileta…): no cuenta para curas, cosechas, riego ni hectáreas. */
export interface Cuadro { finca_id: string; i: number; j: number; w?: number; h?: number; forma?: string; tipo?: string; nom?: string; ha: number; esp: string; var: string; anio: number; dens: number | null; estado: 'vacio' | 'joven' | 'produccion'; nota: string; cond?: string; pie?: string; viv?: string; dh?: number | null; dp?: number | null; hil?: number | null; tplan?: string; han?: number | null; med?: Firma | null }
/** Producto fitosanitario del propio productor. La carencia sale de la ETIQUETA del producto. */
/** `plaga`: para qué se usa normalmente (se propone al cargar la cura). `foto`: foto del envase o la etiqueta, achicada, como `data:image/jpeg;base64,…`; sin foto se muestra una imagen predeterminada. */
/** `pr`: precio por litro o kilo del envase (para Costos; null = sin cargar), en la moneda `prm` (pesos si no está). */
/** `senasa`: número de inscripción en el Registro Nacional de Terapéutica Vegetal de SENASA (está en la etiqueta; lo pide la auditoría). */
export interface Producto { n: string; t: string; c: number; e: number; d: number; u: string; pr: number | null; prm?: Moneda; plaga?: string; foto?: string; senasa?: string }   // c: días carencia mercado interno · e: exportación
/** `car`: copia de la carencia del producto al momento de cargar la cura. Si después se edita o borra el producto, la cura no cambia. */
/** `plaga`: plaga o enfermedad a la que apuntó esta aplicación (opcional; las curas viejas no la tienen). */
/** `lote`: de qué compra (lote del envase y vencimiento) salió el producto; se toma solo del stock al cargar la cura. Las curas viejas no lo tienen. */
export interface ItemCura { p: string; dosis: number; plaga?: string; car?: { n: string; c: number; e: number }; lote?: LoteUsado }
/** `cuadros`: por finca, los cuadros donde se aplicó. Si una finca no figura (o su lista está vacía), se curó la finca entera. Las curas viejas no lo tienen. */
/** Condiciones del tiempo al aplicar (GlobalG.A.P. las pide por la deriva). `viento` en km/h; `dir`: de dónde viene (N, NE…); `temp` en °C; `hum`: humedad relativa en %; `cielo`: soleado, nublado… */
export interface ClimaCura { viento?: number; dir?: string; temp?: number; hum?: number; cielo?: string }
/** Datos del cuaderno de campo (BPA obligatorias de SENASA y GlobalG.A.P.). Todos opcionales: las curas viejas no los tienen.
 *  `hora`: hora de inicio (HH:MM). `apl`: quién aplicó (nombre completo). `resp`: responsable técnico que decidió y autorizó (nombre y matrícula).
 *  `receta`: número de receta agronómica (la piden algunas provincias). `maq`: máquina o equipo. `caldo`: volumen de caldo en litros por hectárea (null = se borró al corregir la cura). */
export interface Curacion { fecha: string; cu: string[]; items: ItemCura[]; nota: string; cuadros?: Record<string, string[]>; hora?: string; apl?: string; resp?: string; receta?: string; maq?: string; caldo?: number | null; clima?: ClimaCura; rec?: string }   // rec: id de la receta que se aplicó
export interface Cosecha { cu: string; fecha: string; dest: Dest; n: number; kgBin: number; carencia: { motivo: string; libre: string } | null; cuadrilla?: string | null; cuadros?: string[] }   // cuadros: de dónde salió la fruta; vacío o ausente = toda la finca
export interface Bin { cosecha_id: string; kg: number | null }
/** `cuadros`: los regados (vacío o ausente = toda la finca). `det`: m³ de cada cuadro. `m3ha`: m³ por hectárea.
 *  `met`: con qué sistema se calculó ('manual' = el agua se midió y se cargó a mano). Los riegos viejos solo tienen cu/fecha/horas/m3/mm. */
export interface Riego { cu: string; fecha: string; horas: number; m3: number; mm: number; cuadros?: string[]; det?: Record<string, number>; m3ha?: number; met?: string }
/** Alguien a cargo de una tarea. `u`: id de usuario si es del equipo (tiene cuenta); sin `u`, es un nombre suelto (p. ej. alguien de la cuadrilla). */
export interface Responsable { u?: string; n: string }
/** Tarea. `cu`: finca (o null). `cuadros`: cuadros de esa finca (vacío o ausente = toda la finca). `resp`: a cargo. `asig`: id de quien la asignó.
 *  `foto`: como en Producto (data URL achicada, null = se quitó). `nota`: detalle. */
export interface Tarea { t: string; cu: string | null; fecha: string; hecha: boolean; cuadros?: string[]; resp?: Responsable | null; asig?: string; foto?: string | null; nota?: string }
export interface Precio { esp: string; zona: string; dest: Dest; moneda: 'ARS' | 'USD'; p: number; fecha: string; temp: string }

/** Turno de riego semanal: qué finca, qué días (0 = domingo), a qué hora y cuántas horas. */
export interface Turno { cu: string; dias: number[]; hora: string; horas: number; resp: string; activo: boolean }
/** Cuadrilla de cosecha. Solo datos de trabajo: nombre, jefe, cantidad de personas y pago por bin. */
export interface Cuadrilla { n: string; jefe: string; personas: number; tarifa: number | null; activa: boolean }
export type EstadoEntrega = 'enviada' | 'recibida' | 'liquidada'
export const ESTADO_ENTREGA: Record<EstadoEntrega, string> = { enviada: 'Enviada', recibida: 'Recibida', liquidada: 'Liquidada' }
/** Entrega de bines a un empaque, comprador o industria, con su remito. */
export interface Entrega { fecha: string; cu: string; dest: Dest; comprador: string; remito: string; bins: number; kg: number; precio: number | null; moneda: 'ARS' | 'USD'; estado: EstadoEntrega }

/** Fertilizante propio del productor. `N`, `P`, `K`: grado de la etiqueta en % (N, P₂O₅ y K₂O, como "15-15-15").
 *  `t`: presentación (granulado, soluble, líquido…). `otros`: otros nutrientes de la etiqueta ("Ca 19 %", "S 18 %").
 *  `d`, `u`: dosis habitual por ha y su unidad (kg/ha o L/ha). `dens`: densidad en kg/L, para pasar a kg los líquidos. `foto`: como en Producto. */
/** `pr`: precio por kg (o por litro si `u` es L/ha) para Costos, en la moneda `prm` (pesos si no está). */
export interface Fertilizante { n: string; t: string; N: number; P: number; K: number; otros?: string; d: number; u: 'kg/ha' | 'L/ha'; dens?: number | null; foto?: string; pr?: number | null; prm?: Moneda }
/** `g`: copia del grado del fertilizante al momento de cargar (si después se edita o borra el fertilizante, el registro no cambia). */
export interface ItemFert { p: string; dosis: number; lote?: LoteUsado; g?: { n: string; N: number; P: number; K: number; u: 'kg/ha' | 'L/ha'; dens?: number | null } }
export type MetodoFert = 'fertirriego' | 'suelo' | 'foliar'
/** Fertilización: como la cura (fincas `cu` y, por finca, `cuadros` elegidos), con el método, quién aplicó, el equipo y quién la indicó.
 *  `apl`, `maq`, `resp`, `hora`: opcionales; al corregir se mandan vacíos los que se borraron. */
export interface Fertilizacion { fecha: string; cu: string[]; items: ItemFert[]; met: MetodoFert; nota: string; cuadros?: Record<string, string[]>; hora?: string; apl?: string; maq?: string; resp?: string }

export type CatGasto = 'agroquimicos' | 'fertilizantes' | 'mano_obra' | 'terceros' | 'riego' | 'combustible' | 'maquinaria' | 'flete' | 'servicios' | 'impuestos' | 'otros'
/** Gasto cargado a mano. `cu`: finca. `cuadros`: a qué cuadros va; vacío o ausente = toda la finca (se reparte por hectárea). `monto`: total del gasto. */
export interface Gasto { fecha: string; cu: string; cuadros?: string[]; cat: CatGasto; desc: string; monto: number; moneda: Moneda; nota?: string }
export type LaborServicio = 'poda' | 'pulverizacion' | 'raleo' | 'cosecha' | 'desmalezado' | 'otra'
export type UnidadServicio = 'ha' | 'hora' | 'jornal' | 'bin'
/** Labor hecha por un tercero (contratista o cuadrilla). `prov`: id de la cuadrilla/contratista o null con el nombre suelto en `provN`.
 *  `labor` ('otra' con su nombre en `laborN`), `u` unidad, `cant`, `tarifa` por unidad (null = todavía no se sabe), `moneda`.
 *  `cu`: finca; `cuadros`: dónde (vacío = toda la finca). `carg`: quién la cargó. La aprobación y el pago van aparte, en ServicioOk. */
export interface Servicio { fecha: string; cu: string; cuadros?: string[]; prov: string | null; provN?: string; labor: LaborServicio; laborN?: string; u: UnidadServicio; cant: number; tarifa: number | null; moneda: Moneda; nota?: string; carg?: { u?: string; n: string } }
export type EstadoOk = 'aprobado' | 'rechazado' | 'pagado'
/** Quién y cuándo. */
export interface Firma { u: string; n: string; f: string }   // quién (usuario y nombre) y cuándo (fecha ISO)
/** Aprobación y pago de un Servicio. Solo el Dueño la escribe (owner_only en el servidor). Id: derivedId(servicioId, 'ok').
 *  Guarda una copia de lo aprobado (cant, tarifa, moneda, monto): si después se corrige la labor, vuelve a quedar por aprobar.
 *  `estado` null = se deshizo y vuelve a pendiente. `motivo`: por qué se rechazó. */
export interface ServicioOk { s: string; estado: EstadoOk | null; cant: number; tarifa: number; moneda: Moneda; monto: number; apr?: Firma; pag?: Firma; motivo?: string }
/** Trampa de monitoreo de la finca. `plaga`: clave de PLAGAS (src/domain/monitoreo.ts) o 'otra' con su nombre en `pn`.
 *  `cuadro`: dónde está (opcional). `inst`: fecha en que se colocó (ISO). `umbral`: capturas por trampa por semana que el productor
 *  usa para decidir (null = sin umbral). `capDias`: cuántos días dura la cápsula (lo dice el fabricante). `activa`: false = levantada. */
export interface Trampa { n: string; finca_id: string; plaga: string; pn?: string; cuadro?: string | null; inst?: string; umbral?: number | null; capDias?: number | null; nota?: string; activa?: boolean }
/** Lectura de una trampa: capturas desde la lectura anterior; `cap`/`piso`: se cambió la cápsula o el piso. `g`: copia de la trampa al momento de leer. */
export interface LecturaTrampa { t: string; n: number; cap?: boolean; piso?: boolean; g?: { n: string; plaga: string; pn?: string; umbral: number | null } }
export type OrganoObs = 'frutos' | 'brotes' | 'hojas' | 'racimos' | 'plantas'
/** Observación en planta: de `rev` órganos revisados, `con` tenían la plaga o el daño. `cuadros`: dónde (vacío = toda la finca). */
export interface ObsPlaga { plaga: string; pn?: string; org: OrganoObs; rev: number; con: number; cuadros?: string[] }
/** Estado fenológico de un cultivo de la finca: `est` código de la escala, `et` copia del nombre. `cuadros` vacío = todos los de ese cultivo. */
export interface FenFinca { esp: string; est: string; et: string; cuadros?: string[] }
/** Monitoreo: una recorrida por una finca (`cu`). Puede tener lecturas de trampas, observaciones en planta y estado fenológico. */
export interface Monitoreo { fecha: string; cu: string; lect?: LecturaTrampa[]; obs?: ObsPlaga[]; fen?: FenFinca[]; quien?: string; nota: string }

/** Movimiento del galpón: una compra (entra con su lote y vencimiento) o un ajuste (diferencia al contar lo que hay, rotura, devolución).
 *  Las salidas NO se cargan: se calculan solas con las curas y fertilizaciones guardadas (si se corrige o anula una cura, el stock se corrige solo).
 *  `clase`: agroquímico (`producto`) o `fertilizante`; `p`: su id. `cant`: litros o kilos (en un ajuste puede ser negativa).
 *  `lote`, `vto`: del envase. `m`: en un ajuste, la compra (lote) que se corrige. `prov`: proveedor. `doc`: remito o factura del proveedor. */
export interface MovStock { fecha: string; tipo: 'compra' | 'ajuste'; clase: 'producto' | 'fertilizante'; p: string; cant: number; lote?: string; vto?: string; m?: string; prov?: string; doc?: string; nota?: string }
/** Copia del lote en el ítem de la cura: `m` id de la compra, `l` lote, `vto` vencimiento. */
export interface LoteUsado { m: string; l: string; vto?: string }

/** Receta (orden de cura) que firma el Ingeniero agrónomo o el Dueño. El Encargado la aplica desde Curación y la cura guarda `rec`.
 *  `cu`: finca; `cuadros`: vacío o ausente = toda la finca. `mat`: matrícula profesional; `nro`: n° de receta agronómica (si la provincia la pide).
 *  `hasta`: hasta qué fecha conviene aplicarla (opcional). `anulada`: la retiró quien la firmó. */
export interface Receta { fecha: string; cu: string; cuadros?: string[]; items: { p: string; dosis: number; plaga?: string }[]; motivo: string; nota?: string; firma: Firma; mat?: string; nro?: string; hasta?: string; anulada?: boolean }
