/** Celular: tela pequena e toque. Usa texturas menores, sombra menor e materiais mais simples. ?leve=1 liga em qualquer aparelho; ?leve=0 desliga. */
const p = new URLSearchParams(location.search).get('leve'), KEY = 'comidinha-abrindo';
let tries = 0; try { tries = Number(sessionStorage.getItem(KEY) ?? 0) || 0; } catch { /* sem memória */ }
const USE = 'comidinha-leve'; let light = false; try { if (p === '0') localStorage.removeItem(USE); light = !!localStorage.getItem(USE); } catch { /* sem memória */ }
/** Quantas vezes seguidas o jogo fechou sozinho enquanto abria: na próxima, abre no modo mais leve. */
export const crashed = tries;
const mark = (n: number) => { try { if (n) sessionStorage.setItem(KEY, String(n)); else sessionStorage.removeItem(KEY); } catch { /* sem memória */ } };
/** Começou a abrir. */
export const opening = () => mark(tries + 1);
/** Saiu da página por conta própria: não foi queda. */
export const forget = () => mark(0);
/** Abriu até o fim. */
export const opened = () => { mark(0); if (tries) try { localStorage.setItem(USE, '1'); } catch { /* sem memória */ } }; // só abriu no modo leve: continua nele
export const LITE = p != null ? p !== '0' : crashed > 0 || light || matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
