import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Escreve em sw.js a lista de arquivos e a versão, para o aparelho guardar o jogo inteiro (menos a imagem da prévia do link, que o jogo não usa). */
const guardar = (dir: string): Plugin => ({
  name: 'guardar', apply: 'build', closeBundle() {
    const files = readdirSync(dir, { recursive: true }).map(f => String(f).replace(/\\/g, '/')).filter(f => /\.(js|css|webp|woff2|png|webmanifest)$/.test(f) && f !== 'sw.js' && f !== 'og-image.png').sort(), h = createHash('sha256').update(readFileSync(`${dir}/index.html`)).update(files.join()).update(readFileSync(`${dir}/sw.js`));
    const s = readFileSync(`${dir}/sw.js`, 'utf8'), out = s.replace("VERSION = 'dev', FILES = ['./']", `VERSION = '${h.digest('hex').slice(0, 10)}', FILES = ${JSON.stringify(['./', ...files])}`); if (out === s) throw Error('sw.js mudou: a lista de arquivos não foi escrita'); writeFileSync(`${dir}/sw.js`, out);
  },
});

// `npm run build`: o jogo inteiro em um único dist/index.html, que abre direto no navegador ou em qualquer lugar.
// `npm run build:site`: o mesmo jogo em pedaços, em site/. É o que vai ao ar: o celular baixa só o que usa.
export default defineConfig(({ mode }) => {
  const site = mode === 'site', outDir = site ? 'site' : 'dist';
  return {
    base: './',
    plugins: [...(site ? [] : [viteSingleFile()]), guardar(outDir)],
    build: {
      outDir, target: 'es2022', chunkSizeWarningLimit: 3000, assetsInlineLimit: site ? 0 : 1e8,
      rollupOptions: { output: { assetFileNames: (a: { originalFileNames?: string[] }) => `assets/${a.originalFileNames?.[0]?.includes('/leve/') ? 'leve-' : ''}[name]-[hash][extname]` } },
    },
  };
});
