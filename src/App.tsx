import { useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Bloom, EffectComposer, Pixelation } from '@react-three/postprocessing';
import {
  EMISORES,
  MEZCLAS,
  MAX_PARTICULAS,
  NUMEROS,
  PARAMETROS_INICIALES,
  type EfectoShader,
  type Emisor,
  type Mezcla,
  type Modo,
  type Parametros,
} from './esquema';
import { MedidorFps, Particulas, valoresDeParametros } from './Particulas';
import { FRAGMENTO, GLSL_INICIAL, VERTICE_ESQUEMA, compilar, verticeDeShader } from './shaders';

type Respuesta = {
  id: string;
  ok: boolean;
  datos?: unknown;
  errores: string[];
  crudo: string;
  ms: number;
  modelo: string;
  tokens?: { entrada?: number; salida?: number; pensamiento?: number };
};

const SHADER_INICIAL: EfectoShader = { cantidad: 30000, vida: 4, mezcla: 'aditiva', glsl: GLSL_INICIAL };
const COLORES = [
  ['colorInicial', 'Color inicial'],
  ['colorMedio', 'Color medio'],
  ['colorFinal', 'Color final'],
] as const;

function avisarCompilacion(id: string, error: string | null) {
  fetch('/api/compilacion', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id, compila: error === null, error: error ?? undefined }),
  }).catch(() => {});
}

type DeslizadorProps = {
  etiqueta: string;
  valor: number;
  min: number;
  max: number;
  paso: number;
  ayuda?: string;
  alCambiar: (v: number) => void;
};

function Deslizador({ etiqueta, valor, min, max, paso, ayuda, alCambiar }: DeslizadorProps) {
  return (
    <label title={ayuda}>
      <span>{etiqueta}</span>
      <input type="range" min={min} max={max} step={paso} value={valor} onChange={(e) => alCambiar(Number(e.target.value))} />
      <output>{valor}</output>
    </label>
  );
}

export default function App() {
  const [modo, setModo] = useState<Modo>('esquema');
  const [texto, setTexto] = useState('');
  const [params, setParams] = useState<Parametros>(PARAMETROS_INICIALES);
  // shader.glsl es siempre el último código que compiló; el borrador es lo que hay en el editor.
  const [shader, setShader] = useState<EfectoShader>(SHADER_INICIAL);
  const [borrador, setBorrador] = useState(GLSL_INICIAL);
  const [errorGlsl, setErrorGlsl] = useState<string | null>(null);
  const [respuestas, setRespuestas] = useState<Record<Modo, Respuesta | null>>({ esquema: null, shader: null });
  const [cargando, setCargando] = useState(false);
  const [errorRed, setErrorRed] = useState<string | null>(null);
  const [fps, setFps] = useState(0);
  // Ajustes del visor: no los toca el modelo.
  const [resplandor, setResplandor] = useState(0.7);
  const [pixel, setPixel] = useState(0);

  const respuesta = respuestas[modo];
  const vertice = useMemo(
    () => (modo === 'esquema' ? VERTICE_ESQUEMA : verticeDeShader(shader.glsl)),
    [modo, shader.glsl],
  );
  const valores = useMemo(
    () => (modo === 'esquema' ? valoresDeParametros(params) : { uVida: shader.vida }),
    [modo, params, shader.vida],
  );
  const cantidad = modo === 'esquema' ? params.cantidad : shader.cantidad;
  const mezcla = modo === 'esquema' ? params.mezcla : shader.mezcla;

  function aplicarGlsl(glsl: string): string | null {
    const error = compilar(verticeDeShader(glsl), FRAGMENTO);
    setErrorGlsl(error);
    if (error === null) setShader((s) => ({ ...s, glsl }));
    return error;
  }

  async function generar(conError: boolean) {
    if (!texto.trim() || cargando) return;
    setCargando(true);
    setErrorRed(null);
    try {
      const previo = conError && errorGlsl ? { glsl: borrador, error: errorGlsl } : undefined;
      const r = await fetch('/api/generar', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ texto, modo, previo }),
      });
      const json = await r.json();
      if (!r.ok) throw new Error(json.error ?? `Error ${r.status}`);
      const resp = json as Respuesta;
      setRespuestas((actual) => ({ ...actual, [modo]: resp }));
      if (!resp.ok) return;
      if (modo === 'esquema') {
        setParams(resp.datos as Parametros);
      } else {
        const efecto = resp.datos as EfectoShader;
        setBorrador(efecto.glsl);
        setShader((s) => ({ ...s, cantidad: efecto.cantidad, vida: efecto.vida, mezcla: efecto.mezcla }));
        avisarCompilacion(resp.id, aplicarGlsl(efecto.glsl));
      }
    } catch (e) {
      setErrorRed(e instanceof Error ? e.message : String(e));
    } finally {
      setCargando(false);
    }
  }

  const tokensSalida = respuesta?.tokens ? (respuesta.tokens.salida ?? 0) + (respuesta.tokens.pensamiento ?? 0) : null;

  return (
    <div className="app">
      <main className="visor">
        <Canvas flat camera={{ position: [0, 2, 8], fov: 50 }} dpr={[1, 2]}>
          <color attach="background" args={['#05050c']} />
          <Particulas vertice={vertice} valores={valores} cantidad={cantidad} mezcla={mezcla} />
          <MedidorFps alMedir={setFps} />
          <OrbitControls enablePan={false} />
          <EffectComposer>
            <Bloom mipmapBlur radius={0.7} intensity={resplandor} luminanceThreshold={0.85} luminanceSmoothing={0.25} />
            {pixel > 0 ? <Pixelation granularity={pixel} /> : <></>}
          </EffectComposer>
        </Canvas>
        <div className="lineas" aria-hidden="true" />
        <div className="hud">
          <span>FPS {String(fps).padStart(3, '0')}</span>
          <span>PART {cantidad.toLocaleString('es')}</span>
        </div>
        <div className="hud derecha">{modo === 'esquema' ? 'MODO ESQUEMA' : 'MODO SHADER'}</div>
      </main>

      <aside className="panel">
        <h1>
          Partículas<em>×</em>texto
        </h1>

        <div className="modos" role="tablist">
          {(['esquema', 'shader'] as const).map((m) => (
            <button key={m} role="tab" aria-selected={modo === m} onClick={() => setModo(m)}>
              {m === 'esquema' ? 'Esquema' : 'Shader'}
            </button>
          ))}
        </div>
        <p className="nota">
          {modo === 'esquema'
            ? 'El modelo solo rellena parámetros con rango fijo. El movimiento lo calcula un shader fijo.'
            : 'El modelo escribe en GLSL las funciones mover, pintar y tamano. Se compila antes de usarlo.'}
        </p>

        <form
          className="caja"
          onSubmit={(e) => {
            e.preventDefault();
            generar(false);
          }}
        >
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Describe el efecto: fuego azul que sube en espiral"
            rows={3}
            maxLength={500}
          />
          <button type="submit" className="principal" disabled={cargando || !texto.trim()}>
            {cargando ? <span className="cargando">Generando</span> : '▶ Generar'}
          </button>
          {cargando && <div className="barra" role="progressbar" aria-label="Esperando al modelo" />}
        </form>

        {errorRed && <p className="aviso error">{errorRed}</p>}
        {respuesta && (
          <p className={respuesta.ok ? 'aviso bien' : 'aviso error'}>
            {respuesta.ok ? 'Respuesta válida' : 'Respuesta rechazada'} · {respuesta.ms} ms · {respuesta.modelo}
            {tokensSalida != null && ` · ${tokensSalida} tokens de salida`}
          </p>
        )}
        {respuesta && !respuesta.ok && (
          <ul className="error lista">
            {respuesta.errores.map((er) => (
              <li key={er}>{er}</li>
            ))}
          </ul>
        )}

        {modo === 'esquema' ? (
          <section className="controles">
            <h2>Parámetros</h2>
            {NUMEROS.map((c) => (
              <Deslizador
                key={c.clave}
                etiqueta={c.etiqueta}
                valor={params[c.clave]}
                min={c.min}
                max={c.max}
                paso={c.paso}
                ayuda={c.ayuda}
                alCambiar={(v) => setParams({ ...params, [c.clave]: v })}
              />
            ))}
            <label>
              <span>Emisor</span>
              <select value={params.emisor} onChange={(e) => setParams({ ...params, emisor: e.target.value as Emisor })}>
                {EMISORES.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Mezcla</span>
              <select value={params.mezcla} onChange={(e) => setParams({ ...params, mezcla: e.target.value as Mezcla })}>
                {MEZCLAS.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {COLORES.map(([clave, etiqueta]) => (
              <label key={clave}>
                <span>{etiqueta}</span>
                <input type="color" value={params[clave]} onChange={(e) => setParams({ ...params, [clave]: e.target.value })} />
                <output>{params[clave]}</output>
              </label>
            ))}
          </section>
        ) : (
          <section className="controles">
            <h2>Parámetros</h2>
            <Deslizador etiqueta="Cantidad" valor={shader.cantidad} min={100} max={MAX_PARTICULAS} paso={100} alCambiar={(v) => setShader({ ...shader, cantidad: v })} />
            <Deslizador etiqueta="Vida (s)" valor={shader.vida} min={0.2} max={8} paso={0.1} alCambiar={(v) => setShader({ ...shader, vida: v })} />
            <label>
              <span>Mezcla</span>
              <select value={shader.mezcla} onChange={(e) => setShader({ ...shader, mezcla: e.target.value as Mezcla })}>
                {MEZCLAS.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <h2>GLSL {respuestas.shader?.ok ? '· generado por el modelo' : '· ejemplo incluido, no generado'}</h2>
            <textarea className="codigo" value={borrador} onChange={(e) => setBorrador(e.target.value)} rows={16} spellCheck={false} />
            <div className="fila">
              <button type="button" onClick={() => aplicarGlsl(borrador)}>
                Compilar
              </button>
              {errorGlsl && (
                <button type="button" onClick={() => generar(true)} disabled={cargando || !texto.trim()}>
                  Reintentar con el error
                </button>
              )}
            </div>
            {errorGlsl && (
              <>
                <p className="aviso error">No compila. En pantalla sigue el último shader válido.</p>
                <pre className="error">{errorGlsl}</pre>
              </>
            )}
          </section>
        )}

        <section className="controles">
          <h2>Visor</h2>
          <Deslizador etiqueta="Resplandor" valor={resplandor} min={0} max={3} paso={0.1} ayuda="intensidad del resplandor de la escena" alCambiar={setResplandor} />
          <Deslizador etiqueta="Píxel" valor={pixel} min={0} max={12} paso={1} ayuda="tamaño del píxel del visor; 0 lo desactiva" alCambiar={setPixel} />
        </section>

        {respuesta && (
          <section>
            <h2>Respuesta del modelo, sin tocar</h2>
            <pre className="crudo">{respuesta.crudo}</pre>
          </section>
        )}
      </aside>
    </div>
  );
}
