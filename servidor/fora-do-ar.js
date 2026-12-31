// servidor/fora-do-ar.js
// Site fora do ar por decisão do Sérgio (31/12/2026), até segunda ordem.
// Com FORA_DO_AR = true, toda página responde 503 com o aviso abaixo (avisa ao Google que é temporário).
// Continua funcionando só /api/webhook, para entregar compras pagas antes da saída do ar.
// Para voltar ao ar: FORA_DO_AR = false aqui e "run_worker_first": ["/api/*"] em wrangler.jsonc
// (ou reverter o commit "Site fora do ar"). O site completo está salvo no ramo site-completo.

export const FORA_DO_AR = true;

// Arquivos que o próprio aviso usa
export const LIBERADOS = ["/assets/img/logo-ifl.png", "/assets/img/favicon.png", "/assets/fontes/anton.woff2", "/assets/fontes/saira.woff2"];

const HTML = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Instituto Felipe Lopes</title>
<link rel="icon" href="/assets/img/favicon.png">
<style>
@font-face{font-family:"Anton";src:url("/assets/fontes/anton.woff2") format("woff2");font-display:swap}
@font-face{font-family:"Saira";src:url("/assets/fontes/saira.woff2") format("woff2");font-weight:100 900;font-display:swap}
*{box-sizing:border-box;margin:0}
html,body{height:100%}
body{display:flex;align-items:center;justify-content:center;background:#0b0708;color:#fff;font-family:"Saira",system-ui,sans-serif;text-align:center;padding:32px}
main{max-width:520px}
img{width:220px;max-width:70vw;height:auto;display:block;margin:0 auto 36px}
h1{font-family:"Anton",Impact,sans-serif;font-weight:400;text-transform:uppercase;font-size:clamp(1.6rem,5vw,2.4rem);letter-spacing:.02em;line-height:1.15}
.linha{width:64px;height:2px;background:#c9a84c;margin:22px auto 0}
</style>
</head>
<body>
<main>
<img src="/assets/img/logo-ifl.png" alt="Instituto Felipe Lopes">
<h1>Site temporariamente<br>fora do ar</h1>
<div class="linha"></div>
</main>
</body>
</html>`;

export function avisoForaDoAr() {
  return new Response(HTML, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Retry-After": "86400",
      "X-Robots-Tag": "noindex",
    },
  });
}
