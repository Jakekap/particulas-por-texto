# Partículas por texto

Editor de sistemas de partículas en el navegador. Escribes el efecto ("fuego azul que sube en espiral") y Gemini lo convierte en partículas de dos maneras que se pueden comparar:

- **Esquema cerrado**: el modelo solo rellena 21 parámetros con rango fijo. Quedan en sliders para corregirlos a mano.
- **Shader libre**: el modelo escribe en GLSL tres funciones (`mover`, `pintar`, `tamano`). Se compila antes de usarlo y, si falla, se muestra el error y se puede reenviar al modelo.

Hecho con React, TypeScript, Three.js (React Three Fiber) y Vite.

## Ejecutar

Requisitos: Node 20 o superior y una clave de la API de Gemini (se crea en Google AI Studio).

```bash
npm install
cp .env.example .env      # en PowerShell: copy .env.example .env
# edita .env y pon tu clave en GEMINI_API_KEY
npm run dev
```

Abre la dirección que imprime Vite (por defecto `http://localhost:5173`). Sin clave la aplicación arranca igual y los sliders y el editor de GLSL funcionan; solo falla el botón Generar, con un mensaje que lo explica.

Si Gemini responde que el modelo no existe, lista los que admite tu clave y pon uno en `GEMINI_MODEL`:

```bash
npm run modelos
```

## Cifras

Cada llamada al modelo se guarda en `registro/llamadas.jsonl` (texto, modelo, milisegundos, tokens, si pasó la validación y, en modo shader, si compiló).

```bash
npm run resumen
```

El resumen incluye el coste medio por generación. Usa el precio de Gemini 3.8 Flash ($0,75 y $3,75 por millón de tokens de entrada y salida); para otro modelo:

```bash
PRECIO_ENTRADA=0.30 PRECIO_SALIDA=2.50 npm run resumen
```

Los FPS se leen en la esquina superior izquierda del visor. Los controles Resplandor y Píxel del apartado Visor cambian cómo se ve la escena y no forman parte de lo que genera el modelo.

## Cómo está hecho

| Archivo | Qué hace |
|---|---|
| `src/esquema.ts` | Tabla de parámetros. De ella salen la validación con zod, los sliders y los rangos del prompt. |
| `src/shaders.ts` | Vertex shader con tres huecos, el relleno del modo esquema y la compilación de prueba. |
| `src/Particulas.tsx` | Componente de React Three Fiber: geometría de números al azar, material y uniforms. |
| `src/App.tsx` | Interfaz: modos, texto, sliders, editor de GLSL y respuesta del modelo. |
| `servidor/api.ts` | Rutas `/api/generar` y `/api/compilacion` dentro del servidor de Vite. Llama a Gemini, valida y registra. |
| `servidor/prompts.ts` | Instrucciones y esquemas de respuesta para cada modo. |

Las partículas no guardan estado. Cada una tiene seis números al azar fijos y el vertex shader calcula su posición en cada frame a partir de esos números y de su edad. Por eso mover un slider solo cambia un uniform y no hay que recrear nada.

La API vive en el servidor de desarrollo, así que el proyecto se usa con `npm run dev`. `npm run build` solo sirve para comprobar que compila.

