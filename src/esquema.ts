// Fuente única de verdad de los parámetros del modo esquema.
// De esta tabla salen: la validación (zod), el esquema que se le pasa al modelo,
// el texto de rangos del prompt y los sliders de la interfaz.
import { z } from 'zod';

export const MAX_PARTICULAS = 50000;
export const EMISORES = ['punto', 'esfera', 'disco', 'caja'] as const;
export const MEZCLAS = ['aditiva', 'normal'] as const;
export type Emisor = (typeof EMISORES)[number];
export type Mezcla = (typeof MEZCLAS)[number];

export const NUMEROS = [
  { clave: 'cantidad', etiqueta: 'Cantidad', min: 100, max: MAX_PARTICULAS, paso: 100, entero: true, ayuda: 'número de partículas vivas a la vez' },
  { clave: 'radioEmisor', etiqueta: 'Radio del emisor', min: 0, max: 3, paso: 0.05, entero: false, ayuda: 'tamaño de la zona donde nacen (se ignora si el emisor es punto)' },
  { clave: 'vida', etiqueta: 'Vida (s)', min: 0.2, max: 8, paso: 0.1, entero: false, ayuda: 'segundos que dura cada partícula' },
  { clave: 'velocidad', etiqueta: 'Velocidad', min: 0, max: 10, paso: 0.1, entero: false, ayuda: 'unidades por segundo al nacer' },
  { clave: 'direccionX', etiqueta: 'Dirección X', min: -1, max: 1, paso: 0.05, entero: false, ayuda: 'componente X de la dirección principal' },
  { clave: 'direccionY', etiqueta: 'Dirección Y', min: -1, max: 1, paso: 0.05, entero: false, ayuda: 'componente Y (arriba es positivo)' },
  { clave: 'direccionZ', etiqueta: 'Dirección Z', min: -1, max: 1, paso: 0.05, entero: false, ayuda: 'componente Z (hacia la cámara es positivo)' },
  { clave: 'dispersion', etiqueta: 'Dispersión', min: 0, max: 1, paso: 0.01, entero: false, ayuda: '0 = todas siguen la dirección; 1 = salen en todas direcciones' },
  { clave: 'gravedad', etiqueta: 'Gravedad', min: -10, max: 10, paso: 0.1, entero: false, ayuda: 'positivo hace caer, negativo hace subir' },
  { clave: 'espiral', etiqueta: 'Espiral', min: -10, max: 10, paso: 0.1, entero: false, ayuda: 'giro alrededor del eje Y en radianes por segundo' },
  { clave: 'turbulencia', etiqueta: 'Turbulencia', min: 0, max: 3, paso: 0.05, entero: false, ayuda: 'desorden que crece con la edad de la partícula' },
  { clave: 'tamano', etiqueta: 'Tamaño', min: 0.01, max: 1, paso: 0.01, entero: false, ayuda: 'diámetro al nacer, en unidades de mundo' },
  { clave: 'tamanoFinal', etiqueta: 'Tamaño final (×)', min: 0, max: 3, paso: 0.05, entero: false, ayuda: 'multiplicador del tamaño al morir' },
  { clave: 'brillo', etiqueta: 'Brillo', min: 0.5, max: 4, paso: 0.05, entero: false, ayuda: 'multiplica el color; por encima de 1 la partícula resplandece' },
  { clave: 'destello', etiqueta: 'Destello', min: 0, max: 1, paso: 0.01, entero: false, ayuda: '0 = luz estable; 1 = cada partícula parpadea' },
  { clave: 'opacidad', etiqueta: 'Opacidad', min: 0, max: 1, paso: 0.01, entero: false, ayuda: 'opacidad máxima' },
] as const;

export type ClaveNumero = (typeof NUMEROS)[number]['clave'];

export type Parametros = Record<ClaveNumero, number> & {
  emisor: Emisor;
  mezcla: Mezcla;
  colorInicial: string;
  colorMedio: string;
  colorFinal: string;
};

const colorHex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'debe ser un color #rrggbb');

const formaNumeros = Object.fromEntries(
  NUMEROS.map((c) => {
    const n = z.number().min(c.min).max(c.max);
    return [c.clave, c.entero ? n.int() : n];
  }),
);

export const esquemaParametros = z.object({
  ...formaNumeros,
  emisor: z.enum(EMISORES),
  mezcla: z.enum(MEZCLAS),
  colorInicial: colorHex,
  colorMedio: colorHex,
  colorFinal: colorHex,
});

// Modo shader: el modelo escribe tres funciones GLSL; el resto sigue acotado.
export const FUNCIONES_GLSL = ['vec3 mover(', 'vec4 pintar(', 'float tamano('] as const;
export const MAX_GLSL = 12000;

export type EfectoShader = { cantidad: number; vida: number; mezcla: Mezcla; glsl: string };

export const esquemaShader = z.object({
  cantidad: z.number().int().min(100).max(MAX_PARTICULAS),
  vida: z.number().min(0.2).max(8),
  mezcla: z.enum(MEZCLAS),
  glsl: z
    .string()
    .max(MAX_GLSL, `el GLSL supera ${MAX_GLSL} caracteres`)
    .refine((s) => FUNCIONES_GLSL.every((f) => s.includes(f)), 'faltan mover, pintar o tamano')
    .refine((s) => !/^\s*#/m.test(s), 'no se admiten directivas de preprocesador')
    .refine((s) => !/\bvoid\s+main\b/.test(s), 'no debe definir main'),
});

export const PARAMETROS_INICIALES: Parametros = {
  cantidad: 18000,
  radioEmisor: 0.35,
  vida: 2.6,
  velocidad: 2.4,
  direccionX: 0,
  direccionY: 1,
  direccionZ: 0,
  dispersion: 0.22,
  gravedad: -0.6,
  espiral: 2.2,
  turbulencia: 0.7,
  tamano: 0.09,
  tamanoFinal: 0.15,
  brillo: 1.3,
  destello: 0.35,
  opacidad: 0.4,
  emisor: 'disco',
  mezcla: 'aditiva',
  colorInicial: '#fff1a8',
  colorMedio: '#ff7a1a',
  colorFinal: '#b3122e',
};

export type Modo = 'esquema' | 'shader';

export function erroresDeZod(error: z.ZodError): string[] {
  return error.issues.map((i) => `${i.path.join('.') || '(raíz)'}: ${i.message}`);
}
