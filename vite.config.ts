import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { apiLocal } from './servidor/api';

export default defineConfig(({ mode }) => {
  // Prefijo vacío: lee también variables sin VITE_, que no se exponen al cliente.
  const env = loadEnv(mode, process.cwd(), '');
  return { plugins: [react(), apiLocal(env)] };
});
