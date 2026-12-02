import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MAX_PARTICULAS, type Mezcla, type Parametros } from './esquema';
import { FRAGMENTO } from './shaders';

export type Valores = Record<string, number | number[]>;

const EMISOR_A_ENTERO = { punto: 0, esfera: 1, disco: 2, caja: 3 } as const;

function hexARgb(hex: string): number[] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function valoresDeParametros(p: Parametros): Valores {
  return {
    uVida: p.vida,
    uEmisor: EMISOR_A_ENTERO[p.emisor],
    uRadio: p.radioEmisor,
    uVelocidad: p.velocidad,
    uDireccion: [p.direccionX, p.direccionY, p.direccionZ],
    uDispersion: p.dispersion,
    uGravedad: p.gravedad,
    uEspiral: p.espiral,
    uTurbulencia: p.turbulencia,
    uTamano: p.tamano,
    uTamanoFinal: p.tamanoFinal,
    uOpacidad: p.opacidad,
    uBrillo: p.brillo,
    uDestello: p.destello,
    uColorA: hexARgb(p.colorInicial),
    uColorM: hexARgb(p.colorMedio),
    uColorB: hexARgb(p.colorFinal),
  };
}

function crearGeometria(): THREE.BufferGeometry {
  // Seis números al azar por partícula. No son posiciones: el shader las calcula.
  const a = new Float32Array(MAX_PARTICULAS * 3);
  const b = new Float32Array(MAX_PARTICULAS * 3);
  for (let i = 0; i < a.length; i++) {
    a[i] = Math.random();
    b[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  g.setAttribute('semilla2', new THREE.BufferAttribute(b, 3));
  return g;
}

type Props = { vertice: string; valores: Valores; cantidad: number; mezcla: Mezcla };

export function Particulas({ vertice, valores, cantidad, mezcla }: Props) {
  const geometria = useMemo(crearGeometria, []);
  const valoresRef = useRef(valores);
  valoresRef.current = valores;

  const material = useMemo(() => {
    const uniforms: Record<string, THREE.IUniform> = {
      uTiempo: { value: 0 },
      uEscalaPx: { value: 1 },
    };
    for (const [k, v] of Object.entries(valoresRef.current)) uniforms[k] = { value: v };
    return new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: vertice,
      fragmentShader: FRAGMENTO,
      uniforms,
      transparent: true,
      depthWrite: false,
    });
  }, [vertice]);

  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => geometria.dispose(), [geometria]);

  useEffect(() => {
    material.blending = mezcla === 'aditiva' ? THREE.AdditiveBlending : THREE.NormalBlending;
  }, [material, mezcla]);

  useEffect(() => {
    geometria.setDrawRange(0, Math.min(cantidad, MAX_PARTICULAS));
  }, [geometria, cantidad]);

  useFrame((estado) => {
    const u = material.uniforms;
    const camara = estado.camera as THREE.PerspectiveCamera;
    u.uTiempo.value = estado.clock.elapsedTime;
    // Convierte un tamaño en unidades de mundo a píxeles a distancia 1 de la cámara.
    u.uEscalaPx.value =
      (estado.size.height * estado.viewport.dpr) / (2 * Math.tan((camara.fov * Math.PI) / 360));
    for (const [k, v] of Object.entries(valoresRef.current)) {
      if (u[k]) u[k].value = v;
      else u[k] = { value: v };
    }
  });

  return <points geometry={geometria} material={material} frustumCulled={false} />;
}

export function MedidorFps({ alMedir }: { alMedir: (fps: number) => void }) {
  const cuenta = useRef({ frames: 0, desde: performance.now() });
  useFrame(() => {
    const c = cuenta.current;
    c.frames++;
    const ahora = performance.now();
    if (ahora - c.desde >= 500) {
      alMedir(Math.round((c.frames * 1000) / (ahora - c.desde)));
      c.frames = 0;
      c.desde = ahora;
    }
  });
  return null;
}
