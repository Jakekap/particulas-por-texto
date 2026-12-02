// Resume registro/llamadas.jsonl. De aquí salen las cifras de la bitácora.
// Uso: npm run resumen
import { existsSync, readFileSync } from 'node:fs';

const ARCHIVO = 'registro/llamadas.jsonl';
if (!existsSync(ARCHIVO)) {
  console.log('Todavía no hay llamadas registradas.');
  process.exit(0);
}
const lineas = readFileSync(ARCHIVO, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const mediana = (xs) => {
  if (!xs.length) return null;
  const o = [...xs].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : Math.round((o[m - 1] + o[m]) / 2);
};
const compilaciones = new Map(lineas.filter((l) => l.tipo === 'compilacion').map((l) => [l.id, l.compila]));

for (const modo of ['esquema', 'shader']) {
  const llamadas = lineas.filter((l) => l.tipo === 'llamada' && l.modo === modo);
  const errores = lineas.filter((l) => l.tipo === 'error' && l.modo === modo);
  const validas = llamadas.filter((l) => l.valido);
  const salida = llamadas.map((l) => l.tokens?.salida).filter((n) => typeof n === 'number');
  console.log(`\nModo ${modo}`);
  console.log(`  llamadas con respuesta: ${llamadas.length} (de ellas, reintentos con error: ${llamadas.filter((l) => l.reintento).length})`);
  console.log(`  llamadas fallidas (red o API): ${errores.length}`);
  console.log(`  pasan la validación: ${validas.length} de ${llamadas.length}`);
  console.log(`  mediana de tiempo: ${mediana(llamadas.map((l) => l.ms)) ?? '-'} ms`);
  console.log(`  mediana de tokens de salida: ${mediana(salida) ?? '-'}`);
  const pensados = llamadas.map((l) => l.tokens?.pensamiento).filter((n) => typeof n === 'number');
  console.log(`  mediana de tokens de razonamiento: ${mediana(pensados) ?? 'sin dato'} (${pensados.length} llamadas con dato)`);
  // Precio en dólares por millón de tokens. Se cambia con PRECIO_ENTRADA y PRECIO_SALIDA.
  const pe = Number(process.env.PRECIO_ENTRADA ?? 0.75);
  const ps = Number(process.env.PRECIO_SALIDA ?? 3.75);
  const costes = llamadas.map(
    (l) => ((l.tokens?.entrada ?? 0) * pe + ((l.tokens?.salida ?? 0) + (l.tokens?.pensamiento ?? 0)) * ps) / 1e6,
  );
  if (costes.length) {
    const media = costes.reduce((s, c) => s + c, 0) / costes.length;
    console.log(`  coste medio por generación: $${media.toFixed(5)} (a $${pe} y $${ps} por millón; sin razonamiento donde no hay dato)`);
  }
  if (modo === 'shader') {
    const conDato = validas.filter((l) => compilaciones.has(l.id));
    console.log(`  compilan: ${conDato.filter((l) => compilaciones.get(l.id)).length} de ${conDato.length} validadas`);
  }
  for (const l of llamadas.filter((l) => !l.valido)) console.log(`  rechazada "${l.texto}": ${l.errores.join('; ')}`);
}
