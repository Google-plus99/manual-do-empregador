# Instituto Felipe Lopes: portal de infoprodutos e cursos

Portal de vendas do **Instituto Felipe Lopes** (institutofelipelopes.com.br), com uma página por produto e desconto de 15% oferecido no caixa para quem inclui mais um produto. Hospedagem na **Cloudflare (Workers, plano gratuito)**, dados no **Supabase**, pagamento pelo Mercado Pago em duas formas, escolhidas na janela de compra (decidido em 13/10/2026): **Pix com o QR Code no próprio site** (Checkout Transparente, modo `pix-no-site`) e **cartão de crédito em até 12x na página segura do Mercado Pago** (Checkout Pro, o cliente vai e volta para `/obrigado`; os dados do cartão nunca passam pelo site). O modo `checkout` (tudo na página do Mercado Pago) segue disponível e desligado. O repositório se chama `manual-do-empregador` por histórico: o projeto começou como a página de vendas desse e-book.

## Produtos

| Oferta (id) | O que entrega | Preço de lançamento (13/10/2026) |
|---|---|---|
| `manual` | PDF Manual do Empregador (Felipe Lopes e Lais Leite, 42 p., layout na identidade do Instituto desde 13/10/2026) | R$ 47 (de 97) |
| `cartilha` | PDF Cartilha do Bom Fornecedor (Felipe Lopes, Paulo Uchoa e Virgilio Calmon, 24 p.) | R$ 37 (de 67) |
| `simulador` | Licença do Simulador Regime Certo (Virgilio Calmon, co-autor) | R$ 97 (de 147) |
| `advocacia` | PDF Advocacia Empreendedora (Felipe Lopes, 44 p., e-book de gestão para advogados, adicionado em 15/10/2026) | R$ 47 (de 97) |
| `kit-...` | 2 a 4 produtos no mesmo pedido, escolhidos no caixa | soma dos avulsos com 15% de desconto (ex.: Manual+Cartilha R$ 71,40; Manual+Simulador R$ 122,40; Manual+Advocacia R$ 79,90; os 4 R$ 193,80) |

**Decisão (15/10/2026, substitui o Combo Gestão Segura):** não há combo nas páginas; cada produto é vendido separado. Na janela de compra, a "Oferta do caixa" mostra o produto escolhido fixo no topo e os outros como opção: incluindo 2 ou mais produtos, o pedido inteiro tem 15% de desconto (`DESCONTO_KIT`; as ofertas `kit-<produtos>` são geradas sozinhas em `assets/catalogo.js`, ex.: `kit-manual-simulador` R$ 122,40). Preços grandes com centavos quando não são inteiros. Os preços são de lançamento: abaixo de cada preço (cartões, carrossel, caixas das páginas e janela de compra) aparece "Condição de lançamento" (`.lancamento`), e a nota da seção de preços diz que os valores podem mudar para novas compras.

**Fonte única de preços e entregas: `assets/catalogo.js`.** É importado pelas páginas (`assets/app.js`) e pelo servidor (`servidor/rotas/criar-pagamento.js`, `servidor/rotas/criar-pix.js`, `servidor/pedidos.js`, `servidor/licenca.js`). Para mudar preço, prazo da licença (`LICENCA_MESES`) ou criar produto/combo, altere só esse arquivo. Os kits com desconto são gerados a partir de `PRODUTOS`, então um produto novo entra automaticamente na oferta do caixa.

Atenção: o gerador Python das páginas se perdeu com a troca do contêiner; desde 06/11/2026 as páginas são editadas direto no HTML.

Para um novo PDF: adicionar em `PRODUTOS` (tipo `pdf`, campo `arquivo`), criar a oferta em `OFERTAS`, enviar o PDF ao bucket `produtos` do Supabase com o mesmo nome e criar a página do produto.

## Estrutura

- Páginas (HTML estático, sem build; topo e rodapé repetidos em cada arquivo, ao mudar o menu altere todos):
  - `index.html`: Instituto, vitrine em carrossel dos 4 produtos, preços (4 cartões), sobre, equipe, chamada de cursos, dúvidas, contato.
  - `manual-do-empregador.html`, `cartilha-do-bom-fornecedor.html`, `simulador-tributario.html`, `advocacia-empreendedora.html`: uma página por produto, sem bloco de combo. O menu usa nomes curtos (Manual, Cartilha, Simulador, Advocacia) para caber numa linha; o rodapé tem os nomes completos.
  - `obrigado.html`: retorno do Mercado Pago (noindex). Lê `payment_id`/`collection_id` da URL, consulta `api/status-pix` com o e-mail guardado na sessão (ou pede o e-mail) e mostra downloads e licença.
  - `consultoria.html` (no ar desde 21/10/2026): Consultoria para empresas, adaptada da apresentação comercial, tudo em nome do Instituto (sem menção ao escritório Felipe Lopes Advogados). Pacotes Bronze (Check-up express, R$ 1.997, sessão única), Prata (Elite DP, a partir de R$ 5.990, até 10 pessoas) e Ouro (Manual na prática, a partir de R$ 8.990; por porte: até 10 R$ 8.990, 11 a 50 R$ 13.990, 51 a 150 R$ 20.990, acima de 150 sob consulta). **Compra direta no site desde 06/11/2026**: cada pacote tem "Contratar agora" (`data-comprar`, abre a janela de compra em modo serviço: sem oferta do caixa, pede WhatsApp e aceita CPF ou CNPJ no Pix; cartão em até 12x) e "Tirar dúvidas antes" (`data-pacote`, leva ao formulário). Preços e ofertas em `CONSULTORIA` no `assets/catalogo.js` (`consultoria-bronze`, `consultoria-prata` até 10 pessoas, `consultoria-ouro-10/50/150`; acima de 150 só por contato), com `servico: true` e `itens: []`. No Ouro, o seletor de porte (`data-porte-ouro`) troca preço e oferta. Após a aprovação: tela e e-mail de confirmação com botão para agendar pelo WhatsApp, aviso da venda em contatos@ (`enviarAvisoVenda`, idempotência `venda-<id>`) e registro em `contatos` (origem `consultoria`, mensagem "COMPRA CONFIRMADA"). O WhatsApp do cliente vai no `metadata` do Mercado Pago. Crédito do e-book em até 30 dias: não é automático, a página e a janela pedem para falar com a equipe antes de pagar. Formulário com `origem = 'consultoria'` (pacote e porte vão na mensagem). Coordenação: Felipe Lopes; liderança técnica: Lais Leite. No topo, arte própria `assets/img/arte-consultoria.jpg` (1080x1350, foto "Condenação trabalhista" da apresentação tingida de vinho, frase "Resultados que protegem o seu futuro."), não uma capa de e-book; em "Comece pelo Manual do Empregador" a capa do Manual fica ao lado (`.ponto-partida`). Chamada na página inicial e link no menu e no rodapé.
  - Vídeo na página do Simulador (no ar desde 21/10/2026): seção "Veja o simulador funcionando" logo após a abertura, `assets/video/simulador-apresentacao.mp4` (2 min 12 s, 1280x720, narração do ElevenLabs enviada pelo Sérgio, legendas e destaque dourado em cada etapa, valores fictícios) e capa `simulador-poster.jpg`; `preload="none"`, só carrega no play. Gerado pela área de trabalho do Claude (gravação do simulador com Playwright, sincronizada à narração).
  - Página do Manual reestruturada em 21/10/2026: abertura, vídeo vertical do Felipe "Por que criamos o Manual do Empregador" (`assets/video/manual-felipe.mp4`, reel de 21 s enviado pelo Sérgio, com capa `manual-felipe-poster.jpg`, `.video-lado`/`.video-vertical`), problema, o que vai aprender e sumário (`#sumario`), para quem, por que faz diferença, autores, depoimentos e chamada final de compra (`#comprar`).
  - `calculadora-advocacia.html` (preparada em 23/12/2026): calculadora gratuita para advogados, autônomo com CNPJ técnico x sociedade unipessoal no Simples (Anexo IV) e no Lucro Presumido, ano 2026 ou 2027; explica o CNPJ técnico (obrigatório a partir de 1º/03/2027 após o adiamento homologado pelo STF em 21/12/2026) e as diferenças. Cálculo em `assets/calculadora-advocacia.js` (parâmetros de 2026 em `P`: tabela do IR com a redução da Lei 15.270/2025, salário mínimo 1.621, teto do INSS 8.475,55; CBS/IBS 7,35% com a redução de 30%; retenção de 10% sobre lucros acima de R$ 50 mil tratada como antecipação do IRPFM; redutor de 34% só no Lucro Presumido). Link no rodapé.
  - `cursos.html`: cursos em preparação, lista de espera (grava em `contatos` com `origem = 'cursos'`).
  - `termos.html`, `privacidade.html`: **minutas**, revisar antes de publicar.
- `assets/estilo.css`: estilo único em **preto e vinho #3C181A, o mesmo das capas** (decidido em 11/10/2026, sem rosa desde 13/10/2026): fundo da página preto com grade sutil (seções sem classe, hero, contato), seções lisas (`.nevoa`, `.escuro`) e rodapé no vinho, cartões em preto avinhado. Botões no vinho com contorno dourado (`--vinho`). Todas as letras em branco (13/10/2026). Destaques dos títulos (`<span class="v">`) só em branco, sem faixa atrás (desde 13/10/2026). Links e pequenos rótulos em dourado (`--vinho-texto`). Botões de falar com a equipe (`.js-whats`, `.flutuante`) no verde do WhatsApp `--zap` #25D366 com branco. Títulos em Anton caixa alta, textos em Saira; as duas fontes ficam em `assets/fontes/`. Imagens com `?v=` (`VERSAO_IMG` no gerador): ao trocar uma imagem, mudar a versão.
- `assets/app.js`: preços, janela de compra Pix, carrossel, menu do celular, formulários. Bloco `CONFIG` no topo: WhatsApp, e-mail, dados da empresa (razão social, CNPJ, endereço; exigidos pelo Decreto 7.962/2013) `dominiosReais` e `pagamento` (`"pix-no-site"` = QR Code na janela, pede CPF, atual; `"checkout"` = redireciona ao Mercado Pago) e `cartao` (`true` = no modo `pix-no-site`, a janela oferece também cartão de crédito, que leva à página do Mercado Pago via `api/criar-pagamento` com `forma: "cartao"`). Ao trocar, mudar também `PAGAMENTO` no gerador das páginas (textos de FAQ, termos, privacidade e passos do simulador dependem do modo). Fora desses domínios a compra entra em modo pré-visualização (pagamento simulado).
- `assets/img/`: logo do Instituto (adotada em 11/10/2026): `logo-ifl-original.png` (cores originais, para fundo claro), `logo-ifl.png` (versão para fundo escuro desde 13/10/2026: símbolo em prata 3D, recortado da arte enviada pelo Sérgio, e nome em branco, sem rosa), `logo-ifl-simbolo.png` (só o símbolo prateado, no topo, no simulador e nas capas dos PDFs), `og-imagem.jpg` (compartilhamento), favicon e apple-touch-icon com o símbolo sobre o vinho; capas (renderizadas da página 1 dos PDFs; desde 15/10/2026 as capas seguem o padrão da apresentação "Advocacia Empreendedora" (vinho liso #3C191D, título grande condensado em creme, subtítulo dourado espaçado, autores em creme à direita, "Edição 2026/2027" abaixo, marca do Instituto com o símbolo prateado centralizada no rodapé; geradas por HTML, script `capas4/capas.py` na área de trabalho do Claude; desde 16/10/2026 o miolo dos três e-books é em fundo branco com texto escuro e títulos em vinho, só a capa e a última página (divulgação com QR Code, sem nomes de autores) ficam escuras; todos trazem foto e currículo de Felipe iguais aos do site, e a Cartilha ganhou a página "Os autores" com Felipe, Paulo e Virgilio); ao trocar um PDF, regenerar a capa do site a partir dele), fotos dos autores (Felipe e Lais recortadas de prints, resolução baixa; `paulo.jpg` e `virgilio.jpg` de ensaio, recortadas em 4:5). Equipe na página inicial em 4 colunas (Felipe, Lais, Paulo Uchoa, Virgilio), textos dos autores sempre justificados; na página da Cartilha, "Quem elaborou" mostra Felipe, Paulo e Virgilio.
- `simulador/index.html`: o simulador em modo `profissional` (exige chave). Aceita `?chave=` na URL. Desde 10/12/2026: CBS de referência 10,5% (fixada pelo Senado para 2027, PRS 76/2026) e IBS estimado em 18,7% (Resolução CGIBS 14/2026); 28 setores em `SET` (novos: farmácia, autopeças, fretamento (alerta de vedação do Simples, alíquota padrão na Reforma), fisioterapia, representação comercial, escolas de esporte, eventos/cultura, imobiliária, transporte urbano; construção e imobiliária com redução de 50%, transporte intermunicipal com 40%, urbano isento), opção de redução de 50% em `REDOPTS`, termos `2026-12`.
- `servidor/` (código do servidor na Cloudflare, ESM, sem dependências; nada dessa pasta é publicado como arquivo):
  - `worker.js`: entrada. Só `/api/*` passa por ele (`run_worker_first`); o resto é arquivo estático servido pela Cloudflare. Roteia `/api/criar-pagamento`, `/api/criar-pix`, `/api/status-pix`, `/api/webhook`, `/api/contato` e `/api/saude` para `rotas/`.
  - `ambiente.js`: `ENV` (variáveis do painel, copiadas a cada chamada), `json()`, `lerCorpo()`, `enderecoSite()`. Nunca usar `process.env`, `Buffer` ou `node:*` (o Workers não é Node); usar `crypto` global, `btoa`, `TextEncoder`.
  - `rotas/criar-pagamento.js`: Checkout Pro. Hoje usado só pelo cartão (corpo com `forma = "cartao"`: só cartão de crédito, `PARCELAS_MAX` 12; juros conforme a configuração da conta no Mercado Pago). Cria a preferência e devolve `init_point`; `back_urls` para `/obrigado`, `notification_url` para `/api/webhook`, `metadata {oferta, nome, email}`. Constante `FORMAS`: `"pix"` (só Pix) ou `"todas"` (cartão em até 12x e boleto também).
  - `rotas/criar-pix.js`: QR Code no site (modo `pix-no-site`, atual). Usa a API Payments (`/v1/payments`), que o Mercado Pago mantém, mas recomenda a Orders API para integrações novas. Ambos usam `external_reference = ifl:<oferta>`.
  - `rotas/status-pix.js` e `rotas/webhook.js`: usam `pedidos.js`, que grava o pedido, gera um link assinado (24 h) para cada PDF e emite a licença uma única vez. `status-pix` só devolve downloads e licença se o `email` enviado for o da compra (senão responde `confirme_email`), para que o número do pagamento sozinho não libere a entrega.
  - `licenca.js`: chave `RC1.<dados>.<assinatura>` (ECDSA P-256) compatível com o simulador.
  - `supabase.js`: REST com a service_role (chave legacy `eyJ...` vai no `apikey` e no `Authorization`; chave nova `sb_secret_...` só no `apikey`; valores com espaço são aparados). Sem variáveis, não grava nada e o site segue vendendo.
  - `email.js`: e-mail de entrega pelo Resend (API REST), remetente e resposta em contatos@ (`EMAIL_OFICIAL`). Mandado uma única vez por pagamento (trava `email_enviado_em` em `pedidos` e chave de idempotência `entrega-<id>`), com links dos PDFs válidos por 7 dias e a chave de licença.
  - `rotas/saude.js`: diagnóstico em `/api/saude` (GET). Diz se cada variável existe e se Supabase (tabelas e PDFs no bucket), chave de licença, Mercado Pago e Resend respondem; nunca devolve valores de chaves. Primeiro lugar a olhar quando algo não grava ou não entrega.
  - Aviso de venda (desde 12/11/2026): toda compra aprovada (e-books, simulador, kits e consultoria) manda "Nova venda" (ou "Consultoria vendida") para contatos@ com produto, valor, forma de pagamento, nome, e-mail, WhatsApp (obrigatório na janela de compra para todos os produtos desde 12/11/2026, vai no `metadata` do Mercado Pago), licença e número do pagamento (`avisarVenda` em `pedidos.js`, `enviarAvisoVenda`/`htmlVenda` em `email.js`). Todos os e-mails usam `moldura()` com as cores do site (09/11/2026).
  - `rotas/contato.js`: formulários; `origem` = `site`, `cursos` ou `consultoria`; campo invisível `site` contra robôs. Grava em `contatos` e, desde 05/11/2026, avisa por e-mail (Resend, `enviarContato` em `email.js`) em `contatos@institutofelipelopes.com.br` (endereço único, ver `EMAIL_CONTATOS`), com "responder para" no e-mail do visitante. Uma falha num dos dois não impede o outro.
- `supabase/schema.sql`: tabelas `pedidos` e `contatos` (RLS ligado, sem políticas públicas), bucket privado `produtos`, visão `vendas_aprovadas`. Idempotente.
- `wrangler.jsonc`: configuração da Cloudflare. `name` precisa ser igual ao nome do projeto no painel (`instituto-felipe-lopes`). `assets.directory = "."` com `html_handling: auto-trailing-slash` (endereços sem `.html`, `/obrigado.html` redireciona para `/obrigado`); `keep_vars: true`.
- `.assetsignore`: o que NÃO vai para o ar (servidor, supabase, referencias, node_modules, CLAUDE.md, configs). Ao criar pasta interna nova, incluir aqui.
- `_redirects` (`/ebook`, `/manual`, `/cartilha`, `/advocacia`) e `_headers` (cache de imagens e fontes).
- `package.json`: só o `wrangler` (para `npm run dev` e para a publicação automática).
- `referencias/`: arquivos originais. Não são publicados (`.assetsignore`).

**Os PDFs dos produtos nunca entram no repositório** (ele é público). Ficam só no bucket `produtos` do Supabase.

## Publicação e variáveis de ambiente (Cloudflare)

O GitHub está ligado ao projeto na Cloudflare (Workers Builds): cada push no `main` publica sozinho com `npx wrangler deploy`. Endereço provisório: `instituto-felipe-lopes.<conta>.workers.dev`. O domínio usa os DNS da Cloudflare (servidores trocados no Registro.br); os registros do Resend ficam no DNS da Cloudflare.

Teste local: `npx wrangler dev` (as variáveis de teste vão em `.dev.vars`, que não entra no git). Fora de `CONFIG.dominiosReais` (`institutofelipelopes.com.br`, `workers.dev`) a compra é simulada.

Variáveis em Workers & Pages > projeto > Settings > Variables and Secrets, todas do tipo **Secret**:

- `MP_ACCESS_TOKEN`: Access Token de produção do Mercado Pago. A conta precisa de chave Pix.
- `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`.
- `URL_SITE`: ex. https://institutofelipelopes.com.br (retorno do Mercado Pago, webhook e link do simulador).
- `LIC_CHAVE_PRIVADA`: chave privada JWK do gerador de licenças (par da chave pública embutida no simulador).
- `LIC_DOMINIO`: institutofelipelopes.com.br (a licença só funciona nesse domínio).
- `PDF_BUCKET` (opcional, padrão `produtos`).
- `RESEND_API_KEY`: ativa o e-mail de entrega e o aviso dos formulários. Sem ela, a venda funciona e só não manda e-mail. `EMAIL_REMETENTE` e `EMAIL_RESPOSTA` não são mais usadas (desde 05/11/2026).
- `EMAIL_CONTATOS` (opcional, padrão `contatos@institutofelipelopes.com.br`): **endereço único do Instituto** (decidido em 05/11/2026). Os e-mails de entrega saem dele (remetente "Instituto Felipe Lopes"), as respostas dos clientes voltam para ele e os avisos dos formulários chegam nele. Recebido pelo Email Routing da Cloudflare, que encaminha para institutofelipelopes@gmail.com (conta do Instituto criada em 09/11/2026, que também envia como contatos@; só existe a regra `contatos@`, o antigo `contato@` foi desativado). Para responder como contatos@ no Gmail: "Enviar e-mail como" via SMTP do Resend (`smtp.resend.com`, 465, usuário `resend`, senha = chave de API própria).

Nunca colocar token ou chave privada no HTML nem no repositório.

## Entrega ao cliente

Sem login e senha. A tela de confirmação mostra um botão de download por PDF (link de 24 h) e, se houver simulador, a chave de licença. O mesmo conteúdo vai por e-mail ao comprador (links de 7 dias), inclusive se ele fechar a página antes da confirmação. Tudo fica gravado na tabela `pedidos`; para reenviar, buscar pelo e-mail.

## Pendências

- Pagamento ligado e testado em 13/10/2026 (Pix no site e cartão no Mercado Pago, downloads, chave do simulador e e-mail sem erros). Se precisar testar de novo, uma oferta temporária de R$ 1 no catálogo basta; lembrar de remover.


- Preços de lançamento definidos em 13/10/2026; ao encerrar o lançamento, ajustar o catálogo e retirar "Condição de lançamento" (gerador e `assets/app.js`).
- CNPJ fora do site por decisão do Sérgio (por enquanto). Preencher `CONFIG.empresa` e `CONFIG.email` em `assets/app.js` quando houver; revisar termos e privacidade.
- WhatsApp: `WHATSAPP` em `assets/catalogo.js` (confirmado o número 558198590139), usado no site e no e-mail.
- Par de chaves de licença gerado em 09/10/2026: a pública está em `simulador/index.html` (`CONFIG.chavePublica`); a privada foi entregue ao Sérgio e vai só na variável `LIC_CHAVE_PRIVADA`. Se a privada vazar, gerar um par novo (as licenças antigas deixam de valer).
- Configurar o Resend (verificar o domínio com os registros DNS na Cloudflare) para ativar o e-mail de entrega.
- Página `/evento` do site antigo não foi migrada.
- Revisar textos à luz do Provimento 205/2021 da OAB.

## Estilo dos textos

Português do Brasil. Não usar travessão ou hífen ligando orações; usar vírgulas.
