import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// O jogo inteiro sai em um único dist/index.html: dá para abrir direto no navegador ou publicar em qualquer lugar.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { target: 'es2022', chunkSizeWarningLimit: 3000, assetsInlineLimit: 1e8 },
});
