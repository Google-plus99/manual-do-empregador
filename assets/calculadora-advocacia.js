// assets/calculadora-advocacia.js
// Calculadora da Advocacia: autônomo com CNPJ técnico x sociedade unipessoal
// (Simples Nacional, Anexo IV, e Lucro Presumido). Valores mensais, um único advogado.
// Parâmetros de 2026; CBS e IBS de 2027 com a alíquota aprovada pelo Senado.

export const P = {
  salarioMinimo: 1621.00,
  tetoINSS: 8475.55,
  // Tabela progressiva mensal do IRPF (vigente em 2026)
  tabelaIR: [
    [2428.80, 0, 0],
    [2826.65, .075, 182.16],
    [3751.05, .15, 394.16],
    [4664.68, .225, 675.49],
    [Infinity, .275, 908.73],
  ],
  descontoSimplificado: 607.20,
  // Redução mensal da Lei 15.270/2025: zera até R$ 5.000 e reduz até R$ 7.350
  reducaoAte: 5000, reducaoLimite: 7350, reducaoA: 978.62, reducaoB: 0.133145,
  // Simples Nacional, Anexo IV: [limite RBT12, alíquota nominal, parcela a deduzir]
  anexoIV: [
    [180000, .045, 0],
    [360000, .09, 8100],
    [720000, .102, 12420],
    [1800000, .14, 39780],
    [3600000, .22, 183780],
    [4800000, .33, 828000],
  ],
  // CBS e IBS (2027): CBS de referência 10,5% cobrada a 10,4% + IBS de teste 0,1%; advocacia com redução de 30%
  cbs2027: .104, ibs2027: .001, reducaoAdvocacia: .30,
  pisCofinsPresumido: .0365,
  presuncao: .32, presuncaoAcima5mi: .352, limite5mi: 5000000,
  irpj: .15, adicional: .10, limiteAdicional: 20000, csll: .09,
  inssTitular: .11, cpp: .20, inssAutonomo: .20,
  dividendosLimite: 50000, dividendosAliquota: .10,
  irpfmInicio: 600000, irpfmFim: 1200000, irpfmMax: .10, cargaReferencia: .34,
};

const r2 = v => Math.round(v * 100) / 100;

// IR mensal pela tabela progressiva, com a redução da Lei 15.270/2025.
// rendimento: rendimento tributável bruto; deducoes: deduções legais (INSS, livro-caixa etc.)
export function irMensal(rendimento, deducoes) {
  const base = Math.max(0, rendimento - Math.max(deducoes, P.descontoSimplificado));
  const faixa = P.tabelaIR.find(([lim]) => base <= lim);
  let ir = Math.max(0, base * faixa[1] - faixa[2]);
  if (rendimento <= P.reducaoAte) ir = 0;
  else if (rendimento <= P.reducaoLimite) ir = Math.max(0, ir - Math.max(0, P.reducaoA - P.reducaoB * rendimento));
  return r2(ir);
}

export function aliquotaSimples(rbt12) {
  const f = P.anexoIV.find(([lim]) => rbt12 <= lim);
  if (!f || rbt12 <= 0) return f ? f[1] : null;
  return (rbt12 * f[1] - f[2]) / rbt12;
}

// Imposto mínimo anual (IRPFM): rendaAnual total, irPago já recolhido no ano,
// lucros anuais e carga efetiva da empresa sobre o lucro (para o redutor), se houver.
export function irpfmAnual(rendaAnual, irPago, lucrosAnuais = 0, cargaEmpresa = null) {
  if (rendaAnual <= P.irpfmInicio) return 0;
  const aliq = Math.min(P.irpfmMax, (rendaAnual - P.irpfmInicio) / (P.irpfmFim - P.irpfmInicio) * P.irpfmMax);
  let devido = aliq * rendaAnual - irPago;
  if (cargaEmpresa != null && lucrosAnuais > 0 && cargaEmpresa + aliq > P.cargaReferencia) {
    devido -= Math.min(aliq, cargaEmpresa + aliq - P.cargaReferencia) * lucrosAnuais;
  }
  return Math.max(0, devido);
}

const ivaAdvocacia = () => (P.cbs2027 + P.ibs2027) * (1 - P.reducaoAdvocacia);       // 7,35%
const creditoDe = despesas => despesas * (P.cbs2027 + P.ibs2027) / (1 + P.cbs2027 + P.ibs2027);

// Distribuição de lucros do titular: retenção de 10% sobre o total quando passa de R$ 50 mil no mês
const irrfLucros = l => (l > P.dividendosLimite ? l * P.dividendosAliquota : 0);

export function calcular(e) {
  const H = Math.max(0, e.honorarios), D = Math.max(0, e.despesas);
  const Dc = Math.min(D, Math.max(0, e.despesasCredito));
  const com2027 = e.ano === 2027;
  const res = {};

  // ---------- 1) Autônomo com CNPJ técnico ----------
  {
    const itens = [];
    const iva = com2027 ? Math.max(0, H * ivaAdvocacia() - creditoDe(Dc)) : 0;
    const inss = H > 0 ? Math.min(H, P.tetoINSS) * P.inssAutonomo : 0;
    const iss = Math.max(0, e.issAutonomo);
    const rend = Math.max(0, H - D - iva);         // livro-caixa: despesas e tributos sobre a receita
    const ir = irMensal(rend, inss + iss);
    const irpfm = irpfmAnual(rend * 12, ir * 12) / 12;
    itens.push(['CBS e IBS', iva], ['INSS (20% até o teto)', inss], ['ISS', iss], ['IR (carnê-leão)', ir]);
    if (irpfm > 0.5) itens.push(['Imposto mínimo anual (IRPFM)', irpfm]);
    const tributos = itens.reduce((t, [, v]) => t + v, 0);
    res.autonomo = { nome: 'Autônomo com CNPJ técnico', itens, tributos, custos: D, liquido: H - D - tributos, ok: true };
  }

  // ---------- 2) Sociedade unipessoal no Simples Nacional ----------
  {
    const rbt12 = H * 12;
    const aliq = aliquotaSimples(rbt12);
    if (aliq == null) {
      res.simples = { nome: 'Sociedade no Simples Nacional', ok: false, motivo: 'Receita anual acima de R$ 4,8 milhões: a sociedade não pode optar pelo Simples Nacional.' };
    } else {
      const pl = Math.max(0, e.prolabore);
      const das = H * aliq;
      const cpp = pl * P.cpp;
      const inssT = Math.min(pl, P.tetoINSS) * P.inssTitular;
      const irPL = irMensal(pl, inssT);
      const lucro = Math.max(0, H - D - e.custoSociedade - das - pl - cpp);
      // A retenção de 10% sobre lucros acima de R$ 50 mil/mês é antecipação do imposto mínimo anual:
      // o custo final é o IRPFM apurado no ajuste (o excedente retido é restituído).
      const irrf = irrfLucros(lucro);
      const irpfm = irpfmAnual((pl + lucro) * 12, irPL * 12) / 12;
      const itens = [['DAS (' + (aliq * 100).toFixed(2).replace('.', ',') + '%, com ISS e CBS)', das], ['INSS patronal (20% do pró-labore)', cpp], ['INSS do titular (11%)', inssT], ['IR sobre o pró-labore', irPL]];
      if (irpfm > 0.5) itens.push(['IR mínimo sobre os lucros (IRPFM)', irpfm]);
      const tributos = itens.reduce((t, [, v]) => t + v, 0);
      res.simples = { nome: 'Sociedade no Simples Nacional', itens, tributos, custos: D + e.custoSociedade, liquido: H - D - e.custoSociedade - tributos, ok: true, lucro, aliq, irrf };
    }
  }

  // ---------- 3) Sociedade unipessoal no Lucro Presumido ----------
  {
    const pl = Math.max(0, e.prolabore);
    const anual = H * 12;
    const basePres = (Math.min(anual, P.limite5mi) * P.presuncao + Math.max(0, anual - P.limite5mi) * P.presuncaoAcima5mi) / 12;
    const irpj = basePres * P.irpj + Math.max(0, basePres - P.limiteAdicional) * P.adicional;
    const csll = basePres * P.csll;
    const sobreReceita = com2027 ? Math.max(0, H * ivaAdvocacia() - creditoDe(Dc)) : H * P.pisCofinsPresumido;
    const iss = e.issModo === 'fixo' ? Math.max(0, e.issFixo) : H * Math.max(0, e.issPercentual) / 100;
    const cpp = pl * P.cpp;
    const inssT = Math.min(pl, P.tetoINSS) * P.inssTitular;
    const irPL = irMensal(pl, inssT);
    const lucroAntesIR = H - D - e.custoSociedade - sobreReceita - iss - pl - cpp;
    const lucro = Math.max(0, lucroAntesIR - irpj - csll);
    const cargaEmpresa = lucroAntesIR > 0 ? (irpj + csll) / lucroAntesIR : null;
    const irrf = irrfLucros(lucro);
    const irpfm = irpfmAnual((pl + lucro) * 12, irPL * 12, lucro * 12, cargaEmpresa) / 12;
    const itens = [[com2027 ? 'CBS e IBS' : 'PIS e Cofins (3,65%)', sobreReceita], ['IRPJ', irpj], ['CSLL', csll], ['ISS', iss], ['INSS patronal (20% do pró-labore)', cpp], ['INSS do titular (11%)', inssT], ['IR sobre o pró-labore', irPL]];
    if (irpfm > 0.5) itens.push(['IR mínimo sobre os lucros (IRPFM)', irpfm]);
    const tributos = itens.reduce((t, [, v]) => t + v, 0);
    res.presumido = { nome: 'Sociedade no Lucro Presumido', itens, tributos, custos: D + e.custoSociedade, liquido: H - D - e.custoSociedade - tributos, ok: true, lucro, irrf };
  }

  // Alertas
  const alertas = [];
  const anual = H * 12;
  if (com2027 && anual > 0 && anual < 55000) alertas.push('Com receita anual abaixo de R$ 55 mil, o autônomo poderia ser nanoempreendedor e ficar fora da CBS e do IBS, mas a aplicação dessa dispensa à advocacia ainda não foi definida. A calculadora considera a cobrança.');
  const maiorIrrf = Math.max(res.simples.ok ? res.simples.irrf : 0, res.presumido.irrf);
  if (maiorIrrf > 0) alertas.push(`A distribuição de lucros passa de R$ 50 mil por mês: a sociedade retém 10% na fonte (até ${brl(maiorIrrf)} por mês). Essa retenção é antecipação do imposto mínimo anual, e o que passar do imposto devido volta na declaração; a tabela mostra o custo final. No Simples Nacional, a retenção segue a posição da Receita Federal, mas há decisões liminares que a afastam para sociedades de advogados. No Simples, não aplicamos o redutor de 34%.`);
  if (e.prolabore < P.salarioMinimo) alertas.push('Pró-labore abaixo de um salário mínimo: a contribuição ao INSS do titular não pode ter base menor que o salário mínimo.');
  if (anual > 3600000 && anual <= 4800000) alertas.push('Receita anual acima de R$ 3,6 milhões: no Simples, o ISS passa a ser pago fora do DAS, o que não está detalhado aqui.');
  if (com2027) alertas.push('Em 2027, a CBS e o IBS do autônomo e do Lucro Presumido podem ser cobrados à parte do cliente. Se forem repassados no preço, o custo sai do bolso do cliente, e o cliente empresa do regime regular aproveita o crédito.');
  res.alertas = alertas;
  return res;
}

// ---------------------------------------------------------------------
// Interface
// ---------------------------------------------------------------------
const brl = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = v => (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
const num = s => {
  const t = String(s || '').replace(/[^\d,.-]/g, '');
  const v = t.includes(',') ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t);
  return Number.isFinite(v) ? v : 0;
};

function ler(form) {
  const f = new FormData(form);
  return {
    ano: Number(f.get('ano')), honorarios: num(f.get('honorarios')), despesas: num(f.get('despesas')),
    despesasCredito: num(f.get('despesasCredito')), issAutonomo: num(f.get('issAutonomo')),
    prolabore: num(f.get('prolabore')), custoSociedade: num(f.get('custoSociedade')),
    issModo: f.get('issModo'), issPercentual: num(f.get('issPercentual')), issFixo: num(f.get('issFixo')),
  };
}

function render(form) {
  const e = ler(form);
  const r = calcular(e);
  const regs = [r.autonomo, r.simples, r.presumido];
  const validos = regs.filter(x => x.ok);
  const melhor = validos.reduce((a, b) => (b.liquido > a.liquido ? b : a), validos[0]);
  const H = e.honorarios;

  document.getElementById('calc-cards').innerHTML = regs.map(x => x.ok
    ? `<article class="calc-card${x === melhor && H > 0 ? ' melhor' : ''}">
        ${x === melhor && H > 0 ? '<span class="selo">Sobra mais</span>' : ''}
        <h3>${x.nome}</h3>
        <p class="calc-rot">Fica no seu bolso por mês</p>
        <p class="calc-valor">${brl(x.liquido)}</p>
        <p class="calc-linha"><span>Tributos</span><b>${brl(x.tributos)}</b></p>
        <p class="calc-linha"><span>Carga sobre os honorários</span><b>${H > 0 ? pct(x.tributos / H) : '-'}</b></p>
        <p class="calc-linha"><span>No ano</span><b>${brl(x.liquido * 12)}</b></p>
      </article>`
    : `<article class="calc-card indisponivel"><h3>${x.nome}</h3><p>${x.motivo}</p></article>`).join('');

  const ord = [...validos].sort((a, b) => b.liquido - a.liquido);
  document.getElementById('calc-veredito').innerHTML = H > 0 && ord.length > 1
    ? `Com esses números, a opção <b>${melhor.nome}</b> deixa ${brl(ord[0].liquido - ord[1].liquido)} a mais por mês que a segunda colocada (${ord[1].nome}), ou ${brl((ord[0].liquido - ord[1].liquido) * 12)} por ano.`
    : 'Informe os honorários para comparar.';

  // Tabela detalhada
  const rotulos = [];
  validos.forEach(x => x.itens.forEach(([n]) => { if (!rotulos.includes(n)) rotulos.push(n); }));
  const cel = (x, n) => { const it = x.ok && x.itens.find(([k]) => k === n); return it ? brl(it[1]) : '<span class="nada">-</span>'; };
  document.getElementById('calc-tabela').innerHTML =
    `<thead><tr><th>Por mês</th>${regs.map(x => `<th>${x.nome.replace('Sociedade no ', 'Sociedade: ')}</th>`).join('')}</tr></thead><tbody>` +
    `<tr><td>Honorários</td>${regs.map(x => `<td>${x.ok ? brl(H) : '-'}</td>`).join('')}</tr>` +
    `<tr><td>Despesas e custos</td>${regs.map(x => `<td>${x.ok ? brl(x.custos) : '-'}</td>`).join('')}</tr>` +
    rotulos.map(n => `<tr><td>${n}</td>${regs.map(x => `<td>${cel(x, n)}</td>`).join('')}</tr>`).join('') +
    `<tr class="total"><td>Total de tributos</td>${regs.map(x => `<td>${x.ok ? brl(x.tributos) : '-'}</td>`).join('')}</tr>` +
    `<tr class="total"><td>Fica no bolso</td>${regs.map(x => `<td>${x.ok ? brl(x.liquido) : '-'}</td>`).join('')}</tr></tbody>`;

  document.getElementById('calc-alertas').innerHTML = r.alertas.map(a => `<p>${a}</p>`).join('');
}

// Ponto de informação (i) em cada campo, como no simulador
const DICAS = {
  titular: 'Nome que aparece no cabeçalho do relatório impresso. Os dados ficam só no seu navegador.',
  ano: '2026: regras atuais, sem CBS e IBS efetivos; no Lucro Presumido entram PIS e Cofins. 2027: entra a CBS, que substitui PIS e Cofins, e o IBS em teste. A cobrança começa em 1º de março de 2027.',
  honorarios: 'Média do que o escritório recebe por mês, somando honorários contratuais e de êxito. Se a receita varia, some os últimos 12 meses e divida por 12. No autônomo é o que entra no CPF; na sociedade, a receita bruta.',
  despesas: 'Gastos mensais da atividade: aluguel, condomínio, sistemas, internet, telefone, material e anuidade da OAB. No autônomo, são deduzidas no livro-caixa do carnê-leão; na sociedade, reduzem o lucro a distribuir. Não inclua tributos.',
  despesasCredito: 'Parte das despesas paga com nota fiscal a empresas do regime regular de CBS e IBS (Lucro Presumido ou Real), como aluguel de imóvel de empresa, softwares e equipamentos. Em 2027, o imposto embutido nelas vira crédito para o autônomo e para a sociedade no Lucro Presumido. Compras de pessoas físicas e de empresas do Simples geram pouco ou nenhum crédito.',
  issAutonomo: 'ISS que o advogado autônomo paga ao município. Na maioria das cidades é um valor fixo por ano: divida por 12. Consulte o site ou o carnê da prefeitura.',
  prolabore: 'Retirada mensal do titular como remuneração pelo trabalho. Paga INSS (11% do titular e 20% da sociedade) e Imposto de Renda pela tabela. Deve ser de pelo menos um salário mínimo. O restante do lucro é distribuído como lucros.',
  custoSociedade: 'Custos que só existem com a sociedade: contador, anuidade da sociedade na OAB, taxas e certificado digital. Entram nos dois cenários de sociedade.',
  issModo: 'No Lucro Presumido, a sociedade paga ISS fixo por profissional se o município a reconhecer como sociedade uniprofissional (Decreto-Lei 406/1968, art. 9º). Se não reconhecer, paga um percentual sobre os honorários. No Simples, o ISS já está dentro do DAS.',
  issPercentual: 'Alíquota do ISS do seu município para serviços de advocacia, entre 2% e 5%.',
  issFixo: 'Valor mensal do ISS fixo cobrado da sociedade, por profissional. Se o município cobra por ano, divida por 12.',
};
const escAttr = t => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const iconeInfo = (texto, nome) => `<span class="info" tabindex="0" role="button" aria-label="Informação sobre ${escAttr(nome)}" data-dica="${escAttr(texto)}">i</span>`;

function iniciarDicas(form) {
  for (const [nome, texto] of Object.entries(DICAS)) {
    const campo = form.elements[nome];
    const el = campo && (campo.length && !campo.tagName ? campo[0] : campo);
    if (!el) continue;
    const alvo = nome === 'ano' ? form.querySelector('.calc-ano legend') : el.closest('label');
    if (!alvo || alvo.querySelector('.info')) continue;
    const textoNo = [...alvo.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
    const rotulo = (textoNo ? textoNo.textContent : alvo.textContent).trim();
    if (textoNo) textoNo.after(document.createRange().createContextualFragment(' ' + iconeInfo(texto, rotulo)));
    else alvo.insertAdjacentHTML('beforeend', ' ' + iconeInfo(texto, rotulo));
  }
  const tip = document.createElement('div');
  tip.id = 'dica'; tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);
  let atual = null;
  const mostrar = el => {
    atual = el; tip.textContent = el.dataset.dica; tip.classList.add('on'); el.classList.add('on');
    const r = el.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    const x = Math.max(8, Math.min(r.left + r.width / 2 - tw / 2, innerWidth - tw - 8));
    let y = r.bottom + 8; if (y + th > innerHeight - 8) y = r.top - th - 8;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  };
  const esconder = () => { if (atual) atual.classList.remove('on'); atual = null; tip.classList.remove('on'); };
  const info = e => e.target.closest && e.target.closest('.info');
  document.addEventListener('mouseover', e => { const i = info(e); if (i) mostrar(i); });
  document.addEventListener('mouseout', e => { const i = info(e); if (i && document.activeElement !== i) esconder(); });
  document.addEventListener('focusin', e => { if (e.target.classList?.contains('info')) mostrar(e.target); });
  document.addEventListener('focusout', e => { if (e.target.classList?.contains('info')) esconder(); });
  // O (i) fica dentro do rótulo: o clique mostra a dica sem mexer no campo
  document.addEventListener('click', e => { const i = info(e); if (i) { e.preventDefault(); e.stopPropagation(); i.focus(); mostrar(i); } }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') esconder(); });
  addEventListener('scroll', () => { if (atual) mostrar(atual); }, true);
  addEventListener('resize', () => { if (atual) mostrar(atual); });
}

function iniciar() {
  const form = document.getElementById('calc-form');
  if (!form) return;
  iniciarDicas(form);
  const issModo = form.elements.issModo;
  const trocaIss = () => {
    document.getElementById('campo-iss-perc').hidden = issModo.value !== 'percentual';
    document.getElementById('campo-iss-fixo').hidden = issModo.value !== 'fixo';
  };
  form.addEventListener('input', () => render(form));
  form.addEventListener('change', () => { trocaIss(); render(form); });
  form.addEventListener('submit', ev => ev.preventDefault());
  form.querySelectorAll('input[inputmode="decimal"]').forEach(i => i.addEventListener('blur', () => {
    i.value = num(i.value).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }));
  trocaIss();
  render(form);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
}
