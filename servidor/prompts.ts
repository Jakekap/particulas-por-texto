import { EMISORES, MAX_GLSL, MAX_PARTICULAS, MEZCLAS, NUMEROS } from '../src/esquema';

const ESCENA = `La escena usa unidades de mundo con el eje Y hacia arriba. La cámara está en (0, 2, 8) mirando al origen, así que lo visible queda aproximadamente a 4 unidades del origen en cada dirección. El fondo es casi negro.`;

export const SISTEMA_ESQUEMA = `Conviertes la descripción de un efecto visual en los parámetros de un sistema de partículas. Respondes solo con el JSON pedido.

${ESCENA}

Parámetros numéricos (respeta el rango de cada uno):
${NUMEROS.map((c) => `- ${c.clave}: de ${c.min} a ${c.max}${c.entero ? ', entero' : ''}. ${c.ayuda}.`).join('\n')}

Otros:
- emisor: ${EMISORES.join(', ')}. Forma de la zona donde nacen las partículas.
- mezcla: ${MEZCLAS.join(' o ')}. Aditiva suma luz (fuego, chispas, magia); normal tapa lo de detrás (humo, polvo, nieve).
- colorInicial, colorMedio y colorFinal: colores #rrggbb al nacer, a mitad de vida y al morir.

La escena tiene un efecto de resplandor: con mezcla aditiva y brillo por encima de 1, las zonas densas se queman hacia el blanco y brillan. Busca un resultado vistoso: muchas partículas pequeñas suelen quedar mejor que pocas grandes, y tres colores distintos mejor que uno.`;

// Esquemas en el formato de responseSchema de Gemini (subconjunto de OpenAPI).
export const RESPUESTA_ESQUEMA = {
  type: 'OBJECT',
  properties: {
    ...Object.fromEntries(
      NUMEROS.map((c) => [c.clave, { type: c.entero ? 'INTEGER' : 'NUMBER', description: `${c.min} a ${c.max}` }]),
    ),
    emisor: { type: 'STRING', enum: [...EMISORES] },
    mezcla: { type: 'STRING', enum: [...MEZCLAS] },
    colorInicial: { type: 'STRING', description: '#rrggbb' },
    colorMedio: { type: 'STRING', description: '#rrggbb' },
    colorFinal: { type: 'STRING', description: '#rrggbb' },
  },
  required: [...NUMEROS.map((c) => c.clave), 'emisor', 'mezcla', 'colorInicial', 'colorMedio', 'colorFinal'],
};

export const SISTEMA_SHADER = `Escribes en GLSL ES 3.00 el comportamiento de un sistema de partículas a partir de la descripción de un efecto visual. Respondes solo con el JSON pedido.

${ESCENA}

Tu código se inserta dentro de un vertex shader que ya existe. En el campo "glsl" defines exactamente estas tres funciones, y puedes añadir funciones auxiliares antes de ellas:

vec3 mover(vec3 a, vec3 b, float edad, float progreso)   // posición de la partícula en unidades de mundo
vec4 pintar(vec3 a, vec3 b, float progreso)              // color rgb (0 a 1) y opacidad
float tamano(vec3 a, vec3 b, float progreso)             // diámetro en unidades de mundo, normalmente entre 0.02 y 0.5

Argumentos:
- a y b: seis números al azar entre 0 y 1, fijos para cada partícula. No uses b.z para nada visible salvo que quieras ligar algo a la fase.
- edad: segundos desde que nació la partícula. progreso: edad / vida, de 0 a 1. Al llegar a 1 la partícula vuelve a nacer.

Ya están definidos y puedes usarlos: uTiempo (float, segundos desde el inicio), uVida (float), PI, azar(vec3) que devuelve un float entre 0 y 1, enEsfera(vec2) que devuelve una dirección unitaria, y rotarY(vec3 p, float angulo).

Reglas:
- No declares uniforms, atributos, main, ni directivas que empiecen por #.
- Los literales float llevan punto decimal (1.0, no 1). No hay conversión implícita de int a float.
- No hay texturas. Los bucles deben tener un número de vueltas constante y pequeño.
- Haz que la opacidad sea 0 cuando progreso vale 0 y cuando vale 1 para que no se note el reinicio.
- Máximo ${MAX_GLSL} caracteres.

La escena tiene un efecto de resplandor: los colores con componentes por encima de 1.0 brillan más (úsalo en núcleos y chispas, hasta 3.0 más o menos). Busca un resultado vistoso: varias capas de movimiento, variación de color y de tamaño entre partículas usando a y b, y parpadeo con uTiempo cuando encaje.

Además del código devuelves: cantidad (entero de 100 a ${MAX_PARTICULAS}), vida (segundos, de 0.2 a 8) y mezcla (${MEZCLAS.join(' o ')}; aditiva suma luz, normal tapa lo de detrás).`;

export const RESPUESTA_SHADER = {
  type: 'OBJECT',
  properties: {
    cantidad: { type: 'INTEGER' },
    vida: { type: 'NUMBER' },
    mezcla: { type: 'STRING', enum: [...MEZCLAS] },
    glsl: { type: 'STRING' },
  },
  required: ['cantidad', 'vida', 'mezcla', 'glsl'],
};

export function mensajeUsuario(texto: string, previo?: { glsl: string; error: string }): string {
  if (!previo) return texto;
  return `${texto}

Tu intento anterior no compiló. Devuelve el JSON completo otra vez con el GLSL corregido.

Código anterior:
${previo.glsl}

Error del compilador:
${previo.error}`;
}
