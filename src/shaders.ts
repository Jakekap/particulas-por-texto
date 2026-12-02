// Un único vertex shader con tres huecos: mover, pintar y tamano.
// - Modo esquema: los huecos los rellena BLOQUE_ESQUEMA, que viene con el proyecto y lee uniforms.
// - Modo shader: los rellena el GLSL que devuelve el modelo.
// Las partículas no guardan estado: la posición se calcula cada frame a partir de
// números al azar fijos por partícula y de su edad.

const CABECERA = /* glsl */ `precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
uniform float uTiempo;
uniform float uVida;
uniform float uEscalaPx;
in vec3 position;
in vec3 semilla2;
out vec4 vColor;

const float PI = 3.141592653589793;

float azar(vec3 s) {
  return fract(sin(dot(s, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}
vec3 enEsfera(vec2 u) {
  float y = 1.0 - 2.0 * u.x;
  float r = sqrt(max(0.0, 1.0 - y * y));
  float f = 2.0 * PI * u.y;
  return vec3(r * cos(f), y, r * sin(f));
}
vec3 rotarY(vec3 p, float angulo) {
  float c = cos(angulo);
  float s = sin(angulo);
  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}
`;

const PRINCIPAL = /* glsl */ `
void main() {
  vec3 a = position;
  vec3 b = semilla2;
  float edad = mod(uTiempo + b.z * uVida, uVida);
  float progreso = edad / uVida;
  vec3 p = mover(a, b, edad, progreso);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(tamano(a, b, progreso), 0.0) * uEscalaPx / max(-mv.z, 0.001);
  vec4 c = pintar(a, b, progreso);
  // Los colores se escriben como se ven en pantalla; aquí pasan a lineal para el resplandor.
  vColor = vec4(pow(max(c.rgb, 0.0), vec3(2.2)), clamp(c.a, 0.0, 1.0));
}
`;

const BLOQUE_ESQUEMA = /* glsl */ `
uniform int uEmisor;
uniform float uRadio;
uniform float uVelocidad;
uniform vec3 uDireccion;
uniform float uDispersion;
uniform float uGravedad;
uniform float uEspiral;
uniform float uTurbulencia;
uniform float uTamano;
uniform float uTamanoFinal;
uniform float uOpacidad;
uniform float uBrillo;
uniform float uDestello;
uniform vec3 uColorA;
uniform vec3 uColorM;
uniform vec3 uColorB;

vec3 mover(vec3 a, vec3 b, float edad, float progreso) {
  vec3 origen = vec3(0.0);
  if (uEmisor == 1) {
    origen = enEsfera(a.xy) * uRadio * pow(a.z, 1.0 / 3.0);
  } else if (uEmisor == 2) {
    float r = sqrt(a.x) * uRadio;
    float f = 2.0 * PI * a.y;
    origen = vec3(r * cos(f), 0.0, r * sin(f));
  } else if (uEmisor == 3) {
    origen = (a - 0.5) * 2.0 * uRadio;
  }
  vec3 dir = length(uDireccion) > 0.001 ? normalize(uDireccion) : vec3(0.0, 1.0, 0.0);
  vec3 mezcla = mix(dir, enEsfera(b.xy), uDispersion);
  vec3 sentido = length(mezcla) > 0.001 ? normalize(mezcla) : dir;
  vec3 v = sentido * uVelocidad * (0.6 + 0.4 * azar(a));
  vec3 p = origen + v * edad;
  p.y -= 0.5 * uGravedad * edad * edad;
  p += uTurbulencia * progreso * 0.3 * vec3(
    sin(edad * 3.0 + a.x * 40.0),
    sin(edad * 2.3 + a.y * 40.0),
    sin(edad * 2.7 + a.z * 40.0)
  );
  return rotarY(p, uEspiral * edad);
}
vec4 pintar(vec3 a, vec3 b, float progreso) {
  vec3 color = progreso < 0.5
    ? mix(uColorA, uColorM, progreso * 2.0)
    : mix(uColorM, uColorB, progreso * 2.0 - 1.0);
  float parpadeo = mix(1.0, 0.25 + 0.75 * abs(sin(uTiempo * (5.0 + 9.0 * a.y) + a.x * 100.0)), uDestello);
  float alfa = uOpacidad * (1.0 - progreso) * smoothstep(0.0, 0.08, progreso) * parpadeo;
  return vec4(color * uBrillo, alfa);
}
float tamano(vec3 a, vec3 b, float progreso) {
  return uTamano * mix(1.0, uTamanoFinal, progreso) * (0.5 + azar(b));
}
`;

export const VERTICE_ESQUEMA = CABECERA + BLOQUE_ESQUEMA + PRINCIPAL;

export function verticeDeShader(glsl: string): string {
  return `${CABECERA}\n${glsl}\n${PRINCIPAL}`;
}

export const FRAGMENTO = /* glsl */ `precision highp float;
in vec4 vColor;
out vec4 colorSalida;
void main() {
  // Núcleo pequeño y muy brillante con un halo suave alrededor.
  float f = 1.0 - clamp(length(gl_PointCoord - 0.5) * 2.0, 0.0, 1.0);
  float alfa = vColor.a * (0.45 * f * f + 0.6 * pow(f, 6.0));
  if (alfa < 0.003) discard;
  colorSalida = vec4(vColor.rgb * (1.0 + 1.2 * pow(f, 8.0)), min(alfa, 1.0));
}
`;

// Punto de partida del modo shader. Viene con el proyecto; no lo generó el modelo en ejecución.
export const GLSL_INICIAL = `vec3 mover(vec3 a, vec3 b, float edad, float progreso) {
  float brazo = floor(a.y * 3.0);
  float radio = 0.15 + 3.3 * pow(a.x, 0.7);
  float angulo = brazo * 2.0 * PI / 3.0 + radio * 1.7
    + (b.x - 0.5) * 1.6 / (0.5 + radio)
    - uTiempo * (0.9 / (0.5 + radio));
  float grosor = 0.12 + 0.5 * exp(-radio * 0.9);
  float altura = (a.z - 0.5) * grosor + 0.08 * sin(uTiempo * 1.5 + radio * 4.0);
  return vec3(radio * cos(angulo), altura, radio * sin(angulo));
}
vec4 pintar(vec3 a, vec3 b, float progreso) {
  vec3 nucleo = vec3(1.8, 1.3, 0.7);
  vec3 medio = vec3(1.0, 0.3, 1.3);
  vec3 borde = vec3(0.2, 0.6, 1.6);
  vec3 c = a.x < 0.3 ? mix(nucleo, medio, a.x / 0.3) : mix(medio, borde, (a.x - 0.3) / 0.7);
  float parpadeo = 0.55 + 0.45 * sin(uTiempo * (3.0 + 6.0 * b.y) + b.x * 60.0);
  return vec4(c, 0.5 * sin(progreso * PI) * parpadeo);
}
float tamano(vec3 a, vec3 b, float progreso) {
  return 0.025 + 0.07 * b.x * b.x + 0.05 * (1.0 - a.x);
}`;

// Compila y enlaza en un contexto WebGL2 aparte, con el mismo texto que usará three.js.
// Devuelve null si todo va bien o el log del compilador si falla.
let glPrueba: WebGL2RenderingContext | null = null;

export function compilar(vertice: string, fragmento: string): string | null {
  if (!glPrueba) {
    glPrueba = document.createElement('canvas').getContext('webgl2');
    if (!glPrueba) return 'Este navegador no ofrece WebGL2.';
  }
  const gl = glPrueba;
  const VERSION = '#version 300 es\n';
  const crear = (tipo: number, fuente: string) => {
    const s = gl.createShader(tipo)!;
    gl.shaderSource(s, VERSION + fuente);
    gl.compileShader(s);
    return s;
  };
  const vs = crear(gl.VERTEX_SHADER, vertice);
  const fs = crear(gl.FRAGMENT_SHADER, fragmento);
  const programa = gl.createProgram()!;
  gl.attachShader(programa, vs);
  gl.attachShader(programa, fs);
  gl.linkProgram(programa);
  let error: string | null = null;
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
    error = gl.getShaderInfoLog(vs) || 'El vertex shader no compila.';
  } else if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    error = gl.getShaderInfoLog(fs) || 'El fragment shader no compila.';
  } else if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) {
    error = gl.getProgramInfoLog(programa) || 'El programa no enlaza.';
  }
  gl.deleteProgram(programa);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return error ? error.trim() : null;
}
