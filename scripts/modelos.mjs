// Lista los modelos de Gemini que tu clave puede usar con generateContent.
// Uso: npm run modelos
import { readFileSync } from 'node:fs';

let clave = process.env.GEMINI_API_KEY;
if (!clave) {
  try {
    clave = readFileSync('.env', 'utf8').match(/^GEMINI_API_KEY=(.+)$/m)?.[1]?.trim();
  } catch {}
}
if (!clave) {
  console.error('Falta GEMINI_API_KEY en .env');
  process.exit(1);
}

const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
  headers: { 'x-goog-api-key': clave },
});
const json = await r.json();
if (!r.ok) {
  console.error(`Error ${r.status}: ${json?.error?.message ?? ''}`);
  process.exit(1);
}
for (const m of json.models ?? []) {
  if (m.supportedGenerationMethods?.includes('generateContent')) {
    console.log(m.name.replace('models/', ''));
  }
}
