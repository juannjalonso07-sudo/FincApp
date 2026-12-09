// Biblioteca de cultivos y variedades (precargada; el productor puede agregar las suyas).
export const ESP: Record<string, { n: string; c: string }> = { durazno: { n: 'Durazno', c: '#F2A65A' }, nectarina: { n: 'Nectarina', c: '#E8884A' }, damasco: { n: 'Damasco', c: '#F4B860' }, ciruela: { n: 'Ciruela', c: '#A26BC0' }, manzana: { n: 'Manzana', c: '#E8776A' }, pera: { n: 'Pera', c: '#C4D45E' },
    cereza: { n: 'Cereza', c: '#DB5A8A' }, vid: { n: 'Vid', c: '#8A4F84' }, olivo: { n: 'Olivo', c: '#93A55E' }, nogal: { n: 'Nogal', c: '#B8946A' }, almendro: { n: 'Almendro', c: '#D9B99B' }, higo: { n: 'Higo', c: '#7B5B8C' },
    granada: { n: 'Granada', c: '#C0392B' }, membrillo: { n: 'Membrillo', c: '#D8C94A' }, kiwi: { n: 'Kiwi', c: '#7FB03A' }, arandano: { n: 'Arándano', c: '#4A5FA8' }, frutilla: { n: 'Frutilla', c: '#E0485A' }, frambuesa: { n: 'Frambuesa', c: '#C2385F' },
    naranja: { n: 'Naranja', c: '#F28C28' }, mandarina: { n: 'Mandarina', c: '#F5A33A' }, limon: { n: 'Limón', c: '#E6D835' }, pomelo: { n: 'Pomelo', c: '#EE8F8A' }, palta: { n: 'Palta', c: '#5F8F3E' }, otro: { n: 'Otro cultivo', c: '#8A97A6' } };
export const VARS: Record<string, string[]> = {
    durazno: ['Elegant Lady', 'Rich Lady', 'Summer Lady', 'Zee Lady', 'Flavorcrest', 'Springcrest', 'Dixiland', 'Pavía tardío', 'Pavía Catherina', 'Royal Glory', 'O’Henry', 'Andross', 'Forastero', 'September Sun', 'Bowen', 'Carson', 'Dr. Davis', 'Ross', 'Loadel', 'Klamt', 'Hesse', 'Babygold 5', 'Babygold 6', 'Babygold 8', 'Calante', 'Fortuna', 'Red Haven', 'Cardinal', 'Early Grande', 'Flordaking', 'Ryan Sun', 'Spring Lady', 'Pavía Federica'],
    nectarina: ['Fantasia', 'Big Top', 'Sun Grand', 'Venus', 'Summer Fire', 'Arctic Snow', 'August Red', 'Fire Pearl'],
    damasco: ['Canino', 'Bebecou', 'Tilton', 'Patterson', 'Royal Blenheim', 'Moniqui', 'Palstein', 'Rojo Pasión', 'Búlida', 'Modesto', 'Castlebrite', 'Goldrich', 'Pinkcot', 'Farbaly', 'Orangered'],
    ciruela: ['D’Agen', 'Angeleno', 'Friar', 'Black Amber', 'Santa Rosa', 'Larry Ann', 'Fortune', 'President', 'Golden Japan', 'Red Beaut', 'Black Diamond', 'Stanley', 'Laetitia', 'Autumn Giant', 'Angeleno tardía', 'Sungold', 'Queen Rosa', 'Rosa Negra', 'Reina Claudia'],
    manzana: ['Red Delicious', 'Gala', 'Royal Gala', 'Fuji', 'Granny Smith', 'Cripps Pink (Pink Lady)', 'Cripps Red', 'Golden Delicious', 'Braeburn', 'Mondial Gala', 'Galaxy', 'Brookfield Gala', 'Red Chief', 'Scarlet Spur', 'Oregon Spur', 'Early Red One', 'Rome Beauty', 'Fuji Kiku'],
    pera: ['Williams', 'Packham’s Triumph', 'Beurré D’Anjou', 'Abate Fetel', 'Red Bartlett', 'Beurré Bosc', 'Forelle', 'Coscia', 'Rocha', 'Conference', 'Red Williams', 'Red D’Anjou', 'Clapp’s Favourite', 'Max Red Bartlett', 'Summer Bartlett'],
    cereza: ['Bing', 'Lapins', 'Sweetheart', 'Brooks', 'Santina', 'Royal Dawn', 'Rainier', 'Skeena', 'Regina', 'Kordia', 'Van', 'Stella', 'Early Lory', 'Royal Hazel', 'Glenred', 'Staccato', 'Sweet Lorenz', 'Black Star'],
    vid: ['Malbec', 'Cabernet Sauvignon', 'Bonarda', 'Torrontés Riojano', 'Torrontés Sanjuanino', 'Torrontés Mendocino', 'Chardonnay', 'Syrah', 'Merlot', 'Pinot Noir', 'Cabernet Franc', 'Petit Verdot', 'Tempranillo', 'Sangiovese', 'Tannat', 'Barbera', 'Ancellotta', 'Aspirant Bouschet', 'Sauvignon Blanc', 'Sémillon', 'Chenin Blanc', 'Viognier', 'Pinot Gris', 'Moscatel de Alejandría', 'Moscatel Rosado', 'Pedro Giménez', 'Ugni Blanc', 'Criolla Grande', 'Criolla Chica', 'Cereza', 'Superior Seedless', 'Flame Seedless', 'Crimson Seedless', 'Thompson Seedless', 'Red Globe', 'Arizul', 'Fiesta', 'Sultanina', 'Aconcagua', 'Moscatel de Austria'],
    olivo: ['Arauco', 'Arbequina', 'Frantoio', 'Manzanilla', 'Picual', 'Coratina', 'Farga', 'Nevadillo Blanco', 'Changlot Real', 'Empeltre'],
    nogal: ['Chandler', 'Franquette', 'Serr', 'Howard', 'Hartley', 'Tulare', 'Pedro', 'Vina', 'Lara', 'Fernor'],
    almendro: ['Nonpareil', 'Carmel', 'Monterey', 'Guara', 'Tuono', 'Marcona', 'Ferragnès', 'Texas'],
    higo: ['Black Mission', 'Kadota', 'Brown Turkey', 'Adriático', 'Brebas'],
    granada: ['Wonderful', 'Acco', 'Mollar de Elche', 'Wonderful One'],
    membrillo: ['Champion', 'Smyrna', 'Pineapple', 'Portugal'],
    kiwi: ['Hayward', 'Bruno', 'Jintao (amarillo)'],
    arandano: ['Duke', 'Brigitta', 'Emerald', 'Legacy', 'Biloxi', 'O’Neal', 'Misty', 'Star'],
    frutilla: ['Albion', 'Monterey', 'San Andreas', 'Camarosa', 'Festival', 'Camino Real'],
    frambuesa: ['Heritage', 'Tulameen', 'Meeker', 'Autumn Bliss'],
    naranja: ['Valencia', 'Navel', 'Washington Navel', 'Salustiana', 'Cara Cara', 'Sanguina'],
    mandarina: ['Satsuma', 'Clementina', 'Nova', 'Murcott', 'Ellendale', 'Ortanique', 'Nadorcott'],
    limon: ['Eureka', 'Lisbon', 'Génova', 'Fino', 'Verna', 'Meyer'],
    pomelo: ['Star Ruby', 'Marsh', 'Ruby Red', 'Duncan'], palta: ['Hass', 'Fuerte', 'Bacon', 'Zutano', 'Reed'], otro: []
  };

/** Pies (portainjertos) más usados en Argentina, por cultivo. El productor puede escribir otro. */
const PIE_CAROZO = ['Franco de durazno (Cuaresmillo)', 'Nemaguard', 'Nemared', 'GF 677', 'Garnem', 'Cadaman', 'Mariana 2624', 'Myrobalan 29C', 'Montclar', 'Rootpac R', 'Rootpac 20', 'Adesoto 101']
const PIE_CITRUS = ['Trifolio (Poncirus trifoliata)', 'Citrumelo Swingle', 'Citrange Troyer', 'Citrange Carrizo', 'Limón rugoso', 'Naranjo agrio', 'Lima Rangpur', 'Volkameriano', 'Flying Dragon']
export const PIES: Record<string, string[]> = {
  durazno: PIE_CAROZO, nectarina: PIE_CAROZO,
  damasco: ['Franco de damasco', 'Franco de durazno (Cuaresmillo)', 'Nemaguard', 'Mariana 2624', 'Myrobalan 29C', 'Montclar', 'GF 677'],
  ciruela: ['Mariana 2624', 'Myrobalan 29C', 'Franco de ciruelo', 'Pollizo', 'Adesoto 101', 'GF 677', 'Nemaguard', 'Rootpac 20', 'Ishtara'],
  almendro: ['GF 677', 'Garnem', 'Nemaguard', 'Franco de almendro', 'Rootpac R', 'Hansen 536'],
  cereza: ['Mazzard (franco)', 'Mahaleb (Santa Lucía)', 'Colt', 'Gisela 5', 'Gisela 6', 'Gisela 12', 'MaxMa 14', 'MaxMa 60', 'CAB 6P'],
  manzana: ['Franco', 'M9', 'M26', 'M7', 'MM106', 'MM111', 'M793', 'G.41', 'G.202', 'G.935', 'G.11'],
  pera: ['Franco (Pyrus communis)', 'Membrillero EMA', 'Membrillero EMC', 'Membrillero BA29', 'OHxF 97', 'OHxF 333', 'Pyrus betulaefolia', 'Pyrodwarf'],
  membrillo: ['Franco', 'Membrillero BA29', 'Membrillero EMA'],
  vid: ['Pie franco', '1103 Paulsen', '110 Richter', '140 Ruggeri', '101-14 Mgt', '3309 Couderc', 'SO4', 'Kober 5BB', '1613 Couderc', 'Harmony', 'Freedom', 'Salt Creek (Ramsey)', 'Dog Ridge'],
  nogal: ['Franco (Juglans regia)', 'Paradox', 'Vlach', 'VX211', 'RX1', 'Juglans nigra'],
  olivo: ['Estaca propia (sin injertar)', 'Franco (semilla)'],
  palta: ['Franco (semilla)', 'Mexícola', 'Topa Topa', 'Duke 7', 'Dusa'],
  kiwi: ['Franco', 'Bruno'],
  naranja: PIE_CITRUS, mandarina: PIE_CITRUS, limon: PIE_CITRUS, pomelo: PIE_CITRUS,
}
export const PIE_PROPIO = 'Pie propio (sin injertar)'

/** Sistemas de conducción (cómo está plantado), por cultivo. El productor puede escribir otro. */
const COND_FRUTAL = ['Vaso', 'Vaso mejorado', 'Eje central', 'Bi-eje', 'Tatura (en V)', 'Palmeta', 'Multieje (KGB / UFO)', 'Seto', 'Libre']
const COND_BAYAS = ['Arbusto libre', 'En espaldera', 'Lomos con mulching', 'En macetas']
export const CONDUCCION: Record<string, string[]> = {
  vid: ['Espaldero alto', 'Espaldero bajo', 'Parral cuyano', 'Cordón bilateral', 'Lira (en U)', 'Vaso (cabeza)', 'Pérgola', 'Tendido'],
  olivo: ['Vaso', 'Vaso policónico', 'Monocono', 'Seto (superintensivo)', 'Libre'],
  nogal: ['Eje central', 'Vaso', 'Seto', 'Libre'],
  almendro: ['Vaso', 'Eje central', 'Seto (superintensivo)'],
  naranja: ['Libre (globo)', 'Seto'], mandarina: ['Libre (globo)', 'Seto'], limon: ['Libre (globo)', 'Seto'], pomelo: ['Libre (globo)', 'Seto'], palta: ['Libre', 'Eje central', 'Seto'],
  kiwi: ['Pérgola (parral)', 'T-bar', 'Espaldera'],
  arandano: COND_BAYAS, frutilla: COND_BAYAS, frambuesa: COND_BAYAS,
  higo: ['Vaso', 'Libre'], granada: ['Vaso', 'Multitronco', 'Seto'],
}
export const condDe = (esp: string) => CONDUCCION[esp] ?? COND_FRUTAL
export const piesDe = (esp: string) => [...new Set([...(PIES[esp] ?? []), PIE_PROPIO])]

/** Plantas por hectárea a partir del marco de plantación (metros entre hileras × entre plantas). */
export function plantasHa(dh: number | null | undefined, dp: number | null | undefined): number | null {
  if (!dh || !dp || !(dh > 0) || !(dp > 0)) return null
  return Math.round(10000 / (dh * dp))
}

/** Tipo de plantación del cuadro: por densidad y por cómo se ubican las plantas. Se puede escribir otro. */
export const TIPOS_PLANTACION = ['Tradicional', 'Alta densidad', 'Superintensiva (seto)', 'Marco real (en cuadro)', 'Rectangular', 'Tresbolillo', 'Doble hilera']
