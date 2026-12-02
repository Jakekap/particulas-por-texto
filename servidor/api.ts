// Servidor local mínimo: dos rutas montadas dentro del servidor de desarrollo de Vite.
// La clave de Gemini se lee de .env aquí y nunca llega al navegador.
import { appendFile, mkdir } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Plugin } from 'vite';
import { erroresDeZod, esquemaParametros, esquemaShader } from '../src/esquema';
import { RESPUESTA_ESQUEMA, RESPUESTA_SHADER, SISTEMA_ESQUEMA, SISTEMA_SHADER, mensajeUsuario } from './prompts';

const ARCHIVO_REGISTRO = path.resolve('registro', 'llamadas.jsonl');

async function registrar(linea: Record<string, unknown>) {
  await mkdir(path.dirname(ARCHIVO_REGISTRO), { recursive: true });
  await appendFile(ARCHIVO_REGISTRO, JSON.stringify({ fecha: new Date().toISOString(), ...linea }) + '\n');
}

async function leerJson(req: IncomingMessage): Promise<any> {
  let cuerpo = '';
  for await (const trozo of req) {
    cuerpo += trozo;
    if (cuerpo.length > 50_000) throw new Error('Petición demasiado grande.');
  }
  return JSON.parse(cuerpo || '{}');
}

function responder(res: ServerResponse, estado: number, datos: unknown) {
  res.statusCode = estado;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(datos));
}

async function llamarGemini(clave: string, modelo: string, sistema: string, usuario: string, esquema: unknown) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': clave },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: sistema }] },
      contents: [{ role: 'user', parts: [{ text: usuario }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: esquema },
    }),
  });
  const cuerpo: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Gemini respondió ${r.status}: ${cuerpo?.error?.message ?? 'sin detalle'}`);
  const partes: any[] = cuerpo?.candidates?.[0]?.content?.parts ?? [];
  return {
    crudo: partes.map((p) => p?.text ?? '').join(''),
    tokens: {
      entrada: cuerpo?.usageMetadata?.promptTokenCount as number | undefined,
      salida: cuerpo?.usageMetadata?.candidatesTokenCount as number | undefined,
      // Tokens de razonamiento: no aparecen en la respuesta, pero se facturan como salida.
      pensamiento: cuerpo?.usageMetadata?.thoughtsTokenCount as number | undefined,
    },
  };
}

export function apiLocal(env: Record<string, string>): Plugin {
  const clave = env.GEMINI_API_KEY ?? '';
  const modelo = env.GEMINI_MODEL || 'gemini-3.8-flash';

  const generar = async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== 'POST') return responder(res, 405, { error: 'Solo POST.' });
    if (!clave) {
      return responder(res, 500, {
        error: 'Falta GEMINI_API_KEY. Copia .env.example a .env, pon tu clave y reinicia npm run dev.',
      });
    }
    const id = randomUUID();
    let modo: unknown;
    let texto = '';
    const inicio = performance.now();
    try {
      const cuerpo = await leerJson(req);
      modo = cuerpo.modo;
      texto = String(cuerpo.texto ?? '').trim().slice(0, 500);
      if (modo !== 'esquema' && modo !== 'shader') return responder(res, 400, { error: 'Modo desconocido.' });
      if (!texto) return responder(res, 400, { error: 'Escribe una descripción.' });
      const previo =
        modo === 'shader' && cuerpo.previo?.glsl && cuerpo.previo?.error
          ? { glsl: String(cuerpo.previo.glsl).slice(0, 8000), error: String(cuerpo.previo.error).slice(0, 2000) }
          : undefined;

      const { crudo, tokens } = await llamarGemini(
        clave,
        modelo,
        modo === 'esquema' ? SISTEMA_ESQUEMA : SISTEMA_SHADER,
        mensajeUsuario(texto, previo),
        modo === 'esquema' ? RESPUESTA_ESQUEMA : RESPUESTA_SHADER,
      );
      const ms = Math.round(performance.now() - inicio);

      // El esquema que se le pasa al modelo fija la forma; los rangos los comprueba zod aquí.
      let datos: unknown;
      let errores: string[] = [];
      try {
        const json = JSON.parse(crudo);
        const r = (modo === 'esquema' ? esquemaParametros : esquemaShader).safeParse(json);
        if (r.success) datos = r.data;
        else errores = erroresDeZod(r.error);
      } catch {
        errores = ['La respuesta no es JSON válido.'];
      }
      const ok = errores.length === 0;
      await registrar({ tipo: 'llamada', id, modo, texto, modelo, ms, valido: ok, errores, tokens, reintento: !!previo });
      responder(res, 200, { id, ok, datos, errores, crudo, ms, modelo, tokens });
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : String(e);
      const ms = Math.round(performance.now() - inicio);
      await registrar({ tipo: 'error', id, modo, texto, modelo, ms, error: mensaje }).catch(() => {});
      responder(res, 502, { error: mensaje });
    }
  };

  // El navegador avisa de si el GLSL generado compiló, para que quede en el registro.
  const compilacion = async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== 'POST') return responder(res, 405, { error: 'Solo POST.' });
    try {
      const c = await leerJson(req);
      await registrar({
        tipo: 'compilacion',
        id: String(c.id ?? ''),
        compila: c.compila === true,
        error: c.error ? String(c.error).slice(0, 2000) : undefined,
      });
      responder(res, 200, { ok: true });
    } catch (e) {
      responder(res, 400, { error: e instanceof Error ? e.message : String(e) });
    }
  };

  return {
    name: 'api-local',
    configureServer(server) {
      server.middlewares.use('/api/generar', generar);
      server.middlewares.use('/api/compilacion', compilacion);
    },
  };
}
