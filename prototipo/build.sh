#!/usr/bin/env bash
# Junta src/ em dois arquivos: jogo.html (conteúdo do artifact) e index.html (página completa, abre direto no navegador)
cd "$(dirname "$0")"
{ cat src/head.html; echo "{const cv=document.getElementById('c');if(!cv.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'high-performance'}))document.getElementById('start').innerHTML='<div id=\"err\">Este navegador não conseguiu abrir o 3D (WebGL 2). Tente no Chrome ou no Safari atualizado.</div>';}"; echo '</script><script>'; echo '{'; cat src/engine.js src/models.js src/game.js; echo '}</script>'; } > jogo.html
{ echo '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}*{box-sizing:border-box}</style></head><body>'; cat jogo.html; echo '</body></html>'; } > index.html
