export type Dest = 'exportacion' | 'mercado_interno' | 'industria'
export const DEST: Record<Dest, string> = { exportacion: 'Exportación', mercado_interno: 'Mercado interno', industria: 'Industria' }

/** `geo`: contorno dibujado en el mapa, como [lat, lng]. */
/** `lug`: lugares marcados con ícono (casa, pozo, portón…). */
export interface Lugar { id: string; t: string; n: string; p: [number, number] }
export interface Finca { n: string; dest: Dest; cols: number; rows: number; ha?: number; geo?: [number, number][]; lug?: Lugar[] }
/** `i`, `j`: columna y fila en la grilla (puede haber huecos). `nom`: nombre opcional que le pone el productor ("Lote del fondo").
 *  `cond`: sistema de conducción (espaldero, vaso…). `pie`: portainjerto. `viv`: vivero donde se compraron las plantas.
 *  `dh`, `dp`: marco de plantación en metros (entre hileras y entre plantas); `dens` = plantas por hectárea que salen de ahí. */
/** Plano: `w`, `h` = casillas que ocupa en la grilla (1 si no está); `forma` = cómo se dibuja (ver FORMAS en cuadros.ts).
 *  `tipo`: si está, NO es un cuadro de cultivo sino un elemento del plano (entrada, pasillo, bomba, pileta…): no cuenta para curas, cosechas, riego ni hectáreas. */
export interface Cuadro { finca_id: string; i: number; j: number; w?: number; h?: number; forma?: string; tipo?: string; nom?: string; ha: number; esp: string; var: string; anio: number; dens: number | null; estado: 'vacio' | 'joven' | 'produccion'; nota: string; cond?: string; pie?: string; viv?: string; dh?: number | null; dp?: number | null }
/** Producto fitosanitario del propio productor. La carencia sale de la ETIQUETA del producto. */
/** `plaga`: para qué se usa normalmente (se propone al cargar la cura). `foto`: foto del envase o la etiqueta, achicada, como `data:image/jpeg;base64,…`; sin foto se muestra una imagen predeterminada. */
export interface Producto { n: string; t: string; c: number; e: number; d: number; u: string; pr: number | null; plaga?: string; foto?: string }   // c: días carencia mercado interno · e: exportación
/** `car`: copia de la carencia del producto al momento de cargar la cura. Si después se edita o borra el producto, la cura no cambia. */
/** `plaga`: plaga o enfermedad a la que apuntó esta aplicación (opcional; las curas viejas no la tienen). */
export interface ItemCura { p: string; dosis: number; plaga?: string; car?: { n: string; c: number; e: number } }
/** `cuadros`: por finca, los cuadros donde se aplicó. Si una finca no figura (o su lista está vacía), se curó la finca entera. Las curas viejas no lo tienen. */
/** Condiciones del tiempo al aplicar (GlobalG.A.P. las pide por la deriva). `viento` en km/h; `dir`: de dónde viene (N, NE…); `temp` en °C; `hum`: humedad relativa en %; `cielo`: soleado, nublado… */
export interface ClimaCura { viento?: number; dir?: string; temp?: number; hum?: number; cielo?: string }
/** Datos del cuaderno de campo (BPA obligatorias de SENASA y GlobalG.A.P.). Todos opcionales: las curas viejas no los tienen.
 *  `hora`: hora de inicio (HH:MM). `apl`: quién aplicó (nombre completo). `resp`: responsable técnico que decidió y autorizó (nombre y matrícula).
 *  `receta`: número de receta agronómica (la piden algunas provincias). `maq`: máquina o equipo. `caldo`: volumen de caldo en litros por hectárea (null = se borró al corregir la cura). */
export interface Curacion { fecha: string; cu: string[]; items: ItemCura[]; nota: string; cuadros?: Record<string, string[]>; hora?: string; apl?: string; resp?: string; receta?: string; maq?: string; caldo?: number | null; clima?: ClimaCura }
export interface Cosecha { cu: string; fecha: string; dest: Dest; n: number; kgBin: number; carencia: { motivo: string; libre: string } | null; cuadrilla?: string | null; cuadros?: string[] }   // cuadros: de dónde salió la fruta; vacío o ausente = toda la finca
export interface Bin { cosecha_id: string; kg: number | null }
export interface Riego { cu: string; fecha: string; horas: number; m3: number; mm: number }
export interface Tarea { t: string; cu: string | null; fecha: string; hecha: boolean }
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
export interface Fertilizante { n: string; t: string; N: number; P: number; K: number; otros?: string; d: number; u: 'kg/ha' | 'L/ha'; dens?: number | null; foto?: string }
/** `g`: copia del grado del fertilizante al momento de cargar (si después se edita o borra el fertilizante, el registro no cambia). */
export interface ItemFert { p: string; dosis: number; g?: { n: string; N: number; P: number; K: number; u: 'kg/ha' | 'L/ha'; dens?: number | null } }
export type MetodoFert = 'fertirriego' | 'suelo' | 'foliar'
/** Fertilización: como la cura (fincas `cu` y, por finca, `cuadros` elegidos), con el método, quién aplicó, el equipo y quién la indicó.
 *  `apl`, `maq`, `resp`, `hora`: opcionales; al corregir se mandan vacíos los que se borraron. */
export interface Fertilizacion { fecha: string; cu: string[]; items: ItemFert[]; met: MetodoFert; nota: string; cuadros?: Record<string, string[]>; hora?: string; apl?: string; maq?: string; resp?: string }
