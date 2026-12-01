// Vite: de ontwikkelserver (npm run dev) en de bouwstap (npm run build -> map dist/).
// Elke pagina is een eigen HTML-bestand (geen framework, geen router).
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const paginas = ['index', 'login', 'registreren', 'contact', 'dashboard', 'transacties', 'budgetten', 'rekeningen'];

export default defineConfig({
  base: './', // relatieve paden: werkt ook op GitHub Pages in de submap /maandbalans-v2/
  plugins: [tailwindcss()],
  build: {
    rollupOptions: {
      input: Object.fromEntries(paginas.map((p) => [p, resolve(import.meta.dirname, `${p}.html`)])),
    },
  },
});
