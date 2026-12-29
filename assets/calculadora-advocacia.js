// assets/calculadora-advocacia.js
// Calculadora da Advocacia: autônomo com CNPJ técnico x sociedade unipessoal
// (Simples Nacional, Anexo IV, e Lucro Presumido). Valores mensais, um único advogado.
// Regras de 2027: salário mínimo de 2027, tabela do IR e teto do INSS vigentes (atualizar o teto em janeiro); CBS e IBS com a alíquota aprovada pelo Senado.

export const P = {
  salarioMinimo: 1743.00, // 2027, anunciado pelo governo em dez/2026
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
  // CBS de referência 10,5% (Senado) e IBS estimado em 18,7% (Resolução CGIBS 14/2026), como no simulador;
  // em 2027 e 2028 a CBS é cobrada a 10,4% com IBS de teste de 0,1%. Advocacia com redução de 30%.
  cbsReferencia: .105, ibsTeste: .001, ibsReferencia: .187, reducaoAdvocacia: .30,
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

// Transição da Reforma (LC 214/2025), como no simulador: 2027 e 2028 com CBS cobrada a 10,4% e IBS de teste
// de 0,1%; de 2029 a 2032 o IBS sobe 10% da alíquota cheia por ano e o ISS cai na mesma proporção; 2033 pleno.
export const ANOS = [2027, 2028, 2029, 2030, 2031, 2032, 2033];
export const FASES = {
  2027: 'CBS entra no lugar de PIS e Cofins; IBS em teste (0,1%)',
  2028: 'Igual a 2027: CBS cheia e IBS em teste',
  2029: 'IBS com 10% da alíquota; ISS a 90%',
  2030: 'IBS com 20% da alíquota; ISS a 80%',
  2031: 'IBS com 30% da alíquota; ISS a 70%',
  2032: 'IBS com 40% da alíquota; ISS a 60%',
  2033: 'Reforma concluída: IBS pleno e fim do ISS',
};
export function aliquotasDoAno(ano) {
  if (ano <= 2028) return { cbs: P.cbsReferencia - P.ibsTeste, ibs: P.ibsTeste, fatorIss: 1 };
  if (ano >= 2033) return { cbs: P.cbsReferencia, ibs: P.ibsReferencia, fatorIss: 0 };
  const k = (ano - 2028) / 10;
  return { cbs: P.cbsReferencia, ibs: P.ibsReferencia * k, fatorIss: 1 - k };
}

// Distribuição de lucros do titular: retenção de 10% sobre o total quando passa de R$ 50 mil no mês
const irrfLucros = l => (l > P.dividendosLimite ? l * P.dividendosAliquota : 0);
const soma = itens => itens.reduce((t, it) => t + it[1], 0);

export const MAX_SOCIOS = 5;

// Sócios: [{nome, pl (pró-labore), part (fração dos lucros)}]. Unipessoal = um sócio com 100%.
function normalizarSocios(e) {
  let lista = Array.isArray(e.socios) && e.socios.length ? e.socios.slice(0, MAX_SOCIOS)
    : [{ nome: 'Titular', pl: Math.max(0, e.prolabore || 0), part: 1 }];
  const soma = lista.reduce((t, x) => t + Math.max(0, x.part), 0);
  lista = lista.map((x, i) => ({ nome: x.nome || `Sócio ${i + 1}`, pl: Math.max(0, x.pl), part: soma > 0 ? Math.max(0, x.part) / soma : 1 / lista.length }));
  return lista;
}

// Remuneração de cada sócio na sociedade: INSS e IR do pró-labore, lucros, retenção e IRPFM (individual)
function porSocio(socios, lucroTotal, cargaEmpresa, comRedutor) {
  return socios.map(x => {
    const inss = Math.min(x.pl, P.tetoINSS) * P.inssTitular;
    const ir = irMensal(x.pl, inss);
    const lucro = lucroTotal * x.part;
    const irrf = irrfLucros(lucro);
    const irpfm = irpfmAnual((x.pl + lucro) * 12, ir * 12, comRedutor ? lucro * 12 : 0, comRedutor ? cargaEmpresa : null) / 12;
    return { nome: x.nome, part: x.part, pl: x.pl, inss, ir, lucro, irrf, irpfm, liquido: x.pl - inss - ir + lucro - irpfm };
  });
}
const somar = (l, k) => l.reduce((t, x) => t + x[k], 0);

// Cada regime devolve: itens = tributos [nome, valor, memória]; base = linhas informativas [nome, valor, memória]
export function calcular(e, anoPedido) {
  const ano = anoPedido || e.ano || 2027;
  const { cbs, ibs, fatorIss } = aliquotasDoAno(ano);
  const tIva = (cbs + ibs) * (1 - P.reducaoAdvocacia);          // alíquota efetiva da advocacia
  const H = Math.max(0, e.honorarios), D = Math.max(0, e.despesas);
  // Sucumbência: IR e INSS sempre; CBS, IBS e ISS só se o usuário adotar a posição conservadora (sucIva)
  const S = Math.max(0, e.sucumbencia || 0), sucIva = e.sucIva !== 'nao';
  const RT = H + S;                       // tudo o que o escritório recebe
  const Hc = H + (sucIva ? S : 0);        // base de CBS, IBS e ISS
  const notaSuc = S > 0 ? (sucIva ? ', incluindo a sucumbência (posição conservadora)' : ', sem a sucumbência (tese da não incidência)') : '';
  const Dc = Math.min(D, Math.max(0, e.despesasCredito));
  const CS = Math.max(0, e.custoSociedade);
  const socios = normalizarSocios(e);
  const n = socios.length, pluri = n > 1;
  const quem = pluri ? 'dos sócios' : 'do titular';
  const credito = Dc * (cbs + ibs) / (1 + cbs + ibs);
  // CBS e IBS são cobrados por fora: sem repasse ao cliente, o valor recebido já contém o tributo
  const porFora = v => v * tIva / (1 + tIva);
  const debito = porFora(Hc);
  const ivaLiq = Math.max(0, debito - credito);
  const memoIva = `${pct2(tIva)} por fora (CBS ${pct2(cbs)} + IBS ${pct2(ibs)}, com redução de 30%) sobre ${brl(Hc - debito)}, valor do serviço contido nos ${brl(Hc)} recebidos${notaSuc} = ${brl(debito)}, menos crédito de ${brl(credito)} embutido em ${brl(Dc)} de despesas com nota`;
  const sumPL = somar(socios, 'pl');
  const res = { ano, pluri, socios, aliquotas: { cbs, ibs, fatorIss, tIva } };
  const linhasSocios = (lista, comRetencao) => pluri ? lista.flatMap(x => [
    [`${x.nome}: pró-labore`, x.pl, `Informado; ${pct0(x.part)} dos lucros`],
    [`${x.nome}: lucros distribuídos`, x.lucro, `${pct2(x.part)} do lucro da sociedade` + (comRetencao && x.irrf > 0 ? `; retenção de ${brl(x.irrf)} na fonte (antecipação)` : '')],
  ]) : [];

  // ---------- 1) Autônomo com CNPJ técnico (cada sócio sozinho, com a sua parte dos honorários) ----------
  {
    const aliqIss = Math.max(0, e.issAutonomo) / 100;
    const cada = socios.map(x => {
      const h = H * x.part, sc = S * x.part, hc = Hc * x.part, d = D * x.part, dc = Dc * x.part;
      const cr = dc * (cbs + ibs) / (1 + cbs + ibs);
      const iva = Math.max(0, porFora(hc) - cr);
      // INSS do contribuinte individual: 20% do que recebe, entre o salário mínimo e o teto
      const inss = h + sc > 0 ? Math.min(Math.max(h + sc, P.salarioMinimo), P.tetoINSS) * P.inssAutonomo : 0;
      const iss = hc * aliqIss * fatorIss;
      // Rendimento tributável bruto (sem a CBS e o IBS, que não são receita do advogado): é sobre ele que
      // se aplica a redução da Lei 15.270/2025 e o imposto mínimo anual, que não admite deduções
      const rend = Math.max(0, h + sc - iva);
      // Livro-caixa, ISS e INSS são deduções do art. 4º da Lei 9.250/1995; o desconto simplificado substitui todas elas
      const deducoes = d + iss + inss;
      const ir = irMensal(rend, deducoes);
      const irpfm = irpfmAnual(rend * 12, ir * 12) / 12;
      return { nome: x.nome, part: x.part, h: h + sc, d, iva, inss, iss, rend, deducoes: Math.min(rend, Math.max(deducoes, P.descontoSimplificado)), simplificado: deducoes < P.descontoSimplificado, ir, irpfm, liquido: h + sc - d - iva - inss - iss - ir - irpfm };
    });
    const t = k => somar(cada, k);
    const um = cada[0];
    const issMemo = `${pct2(aliqIss)} sobre ${brl(Hc)}${notaSuc}` + (fatorIss === 1 ? '' : fatorIss === 0 ? '; ISS extinto em 2033' : ` × ${pct0(fatorIss)} (redução da transição)`);
    const itens = [
      ['CBS e IBS', t('iva'), memoIva + (pluri ? ', somando os sócios' : '')],
      ['INSS do autônomo (contribuinte individual)', t('inss'), pluri ? `20% do que cada sócio recebe${S > 0 ? ', com a sucumbência' : ''}, entre o salário mínimo e o teto de ${brl(P.tetoINSS)}` : `20% de ${brl(Math.min(Math.max(RT, P.salarioMinimo), P.tetoINSS))} (honorários${S > 0 ? ' e sucumbência' : ''}, entre o salário mínimo e o teto de ${brl(P.tetoINSS)})`],
      ['ISS', t('iss'), issMemo],
      ['IR (carnê-leão)', t('ir'), pluri ? 'Tabela progressiva para cada sócio, com a redução da Lei 15.270/2025 calculada sobre o rendimento bruto' : `Tabela progressiva sobre ${brl(Math.max(0, um.rend - um.deducoes))}, com a redução da Lei 15.270/2025 calculada sobre o rendimento bruto de ${brl(um.rend)}`],
    ];
    if (t('irpfm') > 0.5) itens.push(['Imposto mínimo anual (IRPFM), por mês', t('irpfm'), pluri ? 'Calculado para cada sócio sobre a própria renda bruta anual, sem abater o livro-caixa' : `Renda bruta anual de ${brl(um.rend * 12)}, sem abater o livro-caixa (o imposto mínimo não admite deduções), menos o IR já pago no ano, dividido por 12`]);
    const base = [
      ['Honorários contratuais', H, pluri ? `Divididos entre os sócios na proporção de cada um, cada um no próprio CPF` : 'Média mensal informada; recebidos no CPF'],
      ...(S > 0 ? [['Honorários de sucumbência', S, `Recebidos no CPF${pluri ? ' de cada sócio, na mesma proporção' : ''}; entram no IR e no INSS` + (sucIva ? ', e também em CBS, IBS e ISS (posição conservadora)' : '; fora de CBS, IBS e ISS (tese da não incidência)')]] : []),
      ['Despesas do escritório', D, pluri ? 'Divididas na mesma proporção; deduzidas no livro-caixa de cada um' : 'Deduzidas no livro-caixa'],
      ['Rendimento tributável bruto', t('rend'), `Honorários${S > 0 ? ' e sucumbência' : ''} recebidos, menos a CBS e o IBS`],
      ['Deduções do IR', t('deducoes'), pluri ? 'Livro-caixa (despesas e ISS) e INSS, ou o desconto simplificado, o maior para cada um' : (um.simplificado ? `Desconto simplificado de ${brl(P.descontoSimplificado)}, maior que livro-caixa, ISS e INSS` : 'Despesas e ISS no livro-caixa, mais o INSS pago')],
      ...(pluri ? cada.map(x => [`${x.nome}: recebido no CPF`, x.h, `${pct2(x.part)} dos honorários${S > 0 ? ' e da sucumbência' : ''}`]) : []),
    ];
    const tributos = soma(itens);
    res.autonomo = { nome: pluri ? 'Cada sócio como autônomo com CNPJ técnico' : 'Autônomo com CNPJ técnico', curto: 'Autônomo', ok: true, itens, base, tributos, custos: D, liquido: RT - D - tributos, irrf: 0,
      socios: cada.map(x => ({ nome: x.nome, part: x.part, bruto: x.h - x.d, tributos: x.iva + x.inss + x.iss + x.ir + x.irpfm, liquido: x.liquido })) };
  }

  // ---------- 2) Sociedade no Simples Nacional ----------
  {
    const rbt12 = RT * 12;
    const aliq = aliquotaSimples(rbt12);
    if (aliq == null) {
      res.simples = { nome: 'Sociedade no Simples Nacional', curto: 'Simples Nacional', ok: false, motivo: 'Receita anual acima de R$ 4,8 milhões: a sociedade não pode optar pelo Simples Nacional.' };
    } else {
      const f = P.anexoIV.find(([lim]) => rbt12 <= lim);
      const das = RT * aliq;
      const cpp = sumPL * P.cpp;
      const lucro = Math.max(0, RT - D - CS - das - sumPL - cpp);
      const ps = porSocio(socios, lucro, null, false);
      const itens = [
        ['DAS do Simples (Anexo IV)', das, `${pct2(aliq)} sobre ${brl(RT)}${S > 0 ? ' (honorários e sucumbência: no Simples a receita entra inteira no DAS)' : ''}: alíquota efetiva da faixa de receita anual até ${brl(f[0])} (nominal ${pct2(f[1])}, dedução ${brl(f[2])}); inclui IRPJ, CSLL, CBS e ISS` + (pluri ? '; a faixa considera a receita de todo o escritório' : '')],
        ['INSS patronal (20% do pró-labore)', cpp, `20% de ${brl(sumPL)}, pago fora do DAS no Anexo IV`],
        [`INSS ${quem} (11%)`, somar(ps, 'inss'), pluri ? '11% do pró-labore de cada sócio, até o teto' : `11% de ${brl(Math.min(sumPL, P.tetoINSS))}`],
        ['IR sobre o pró-labore', somar(ps, 'ir'), 'Tabela progressiva sobre o pró-labore menos as deduções, com a redução da Lei 15.270/2025' + (pluri ? ', para cada sócio' : '')],
      ];
      if (somar(ps, 'irpfm') > 0.5) itens.push(['Imposto mínimo anual (IRPFM), por mês', somar(ps, 'irpfm'), pluri ? 'Calculado para cada sócio sobre o pró-labore e a sua parte dos lucros, sem redutor no Simples' : `Renda anual de ${brl((sumPL + lucro) * 12)} (pró-labore e lucros), menos o IR já pago, sem redutor no Simples`]);
      const irrf = somar(ps, 'irrf');
      const base = [
        ['Honorários contratuais', H, `Receita da sociedade; ${brl(rbt12)} por ano${S > 0 ? ' com a sucumbência' : ''}`],
        ...(S > 0 ? [['Honorários de sucumbência', S, 'Pagos à sociedade a pedido do advogado (CPC, art. 85, § 15); somam-se à receita bruta do Simples']] : []),
        ['Despesas do escritório', D, 'Informadas'],
        ['Custo de manter a sociedade', CS, 'Contador, taxas e anuidade da sociedade'],
        [pluri ? 'Pró-labore dos sócios (total)' : 'Pró-labore do titular', sumPL, 'Informado'],
        [pluri ? 'Lucro distribuído aos sócios (total)' : 'Lucro distribuído ao titular', lucro, `Honorários${S > 0 ? ' e sucumbência' : ''} menos despesas, custos, DAS, pró-labore e INSS patronal`],
        ['Retenção na fonte sobre lucros (antecipação)', irrf, irrf > 0 ? '10% sobre lucros acima de R$ 50 mil no mês, por sócio; compensada no IRPFM' : 'Não há: nenhum sócio recebe lucros acima de R$ 50 mil no mês'],
        ...linhasSocios(ps, true),
      ];
      const tributos = soma(itens);
      res.simples = { nome: 'Sociedade no Simples Nacional', curto: 'Simples Nacional', ok: true, itens, base, tributos, custos: D + CS, liquido: RT - D - CS - tributos, lucro, aliq, irrf,
        socios: ps.map(x => ({ nome: x.nome, part: x.part, bruto: x.pl + x.lucro, tributos: x.inss + x.ir + x.irpfm, liquido: x.liquido, irrf: x.irrf })) };
    }
  }

  // ---------- 3) Sociedade no Lucro Presumido ----------
  {
    // Receita bruta sem a CBS e o IBS destacados na nota (Decreto-Lei 1.598/1977, art. 12, § 4º)
    const receitaLP = RT - debito;
    const anual = receitaLP * 12;
    const basePres = (Math.min(anual, P.limite5mi) * P.presuncao + Math.max(0, anual - P.limite5mi) * P.presuncaoAcima5mi) / 12;
    const irpj = basePres * P.irpj + Math.max(0, basePres - P.limiteAdicional) * P.adicional;
    const csll = basePres * P.csll;
    const issCheio = e.issModo === 'fixo' ? Math.max(0, e.issFixo) * n : Hc * Math.max(0, e.issPercentual) / 100;
    const iss = issCheio * fatorIss;
    const cpp = sumPL * P.cpp;
    const lucroAntesIR = RT - D - CS - ivaLiq - iss - sumPL - cpp;
    const lucro = Math.max(0, lucroAntesIR - irpj - csll);
    const cargaEmpresa = lucroAntesIR > 0 ? (irpj + csll) / lucroAntesIR : null;
    const ps = porSocio(socios, lucro, cargaEmpresa, true);
    const issMemo = (e.issModo === 'fixo' ? (pluri ? `Valor fixo de ${brl(Math.max(0, e.issFixo))} por profissional × ${n} sócios (sociedade uniprofissional)` : 'Valor fixo informado (sociedade uniprofissional)') : `${pct2(Math.max(0, e.issPercentual) / 100)} sobre ${brl(Hc)}${notaSuc}`) + (fatorIss === 1 ? '' : fatorIss === 0 ? '; ISS extinto em 2033' : ` × ${pct0(fatorIss)} (redução da transição)`);
    const itens = [
      ['CBS e IBS', ivaLiq, memoIva],
      ['IRPJ', irpj, `15% de ${brl(basePres)} (base presumida)` + (basePres > P.limiteAdicional ? ` + 10% sobre ${brl(basePres - P.limiteAdicional)} acima de R$ 20 mil` : '')],
      ['CSLL', csll, `9% de ${brl(basePres)} (base presumida)`],
      ['ISS', iss, issMemo],
      ['INSS patronal (20% do pró-labore)', cpp, `20% de ${brl(sumPL)}`],
      [`INSS ${quem} (11%)`, somar(ps, 'inss'), pluri ? '11% do pró-labore de cada sócio, até o teto' : `11% de ${brl(Math.min(sumPL, P.tetoINSS))}`],
      ['IR sobre o pró-labore', somar(ps, 'ir'), 'Tabela progressiva sobre o pró-labore menos as deduções, com a redução da Lei 15.270/2025' + (pluri ? ', para cada sócio' : '')],
    ];
    if (somar(ps, 'irpfm') > 0.5) itens.push(['Imposto mínimo anual (IRPFM), por mês', somar(ps, 'irpfm'), `${pluri ? 'Calculado para cada sócio' : `Renda anual de ${brl((sumPL + lucro) * 12)}`}, menos o IR já pago, com o redutor de 34% (carga da sociedade de ${cargaEmpresa != null ? pct2(cargaEmpresa) : '-'})`]);
    const irrf = somar(ps, 'irrf');
    const base = [
      ['Honorários contratuais', H, `Receita da sociedade; ${brl(RT * 12)} por ano${S > 0 ? ' com a sucumbência' : ''}`],
      ...(S > 0 ? [['Honorários de sucumbência', S, 'Pagos à sociedade a pedido do advogado (CPC, art. 85, § 15); entram na base de IRPJ e CSLL' + (sucIva ? ' e em CBS, IBS e ISS (posição conservadora)' : '; fora de CBS, IBS e ISS (tese da não incidência)')]] : []),
      ['Despesas do escritório', D, 'Informadas'],
      ['Custo de manter a sociedade', CS, 'Contador, taxas e anuidade da sociedade'],
      ['Base presumida de IRPJ e CSLL', basePres, (anual > P.limite5mi ? '32% da receita até R$ 5 milhões por ano e 35,2% acima (LC 224/2025)' : `32% de ${brl(receitaLP)}`) + (debito > 0 ? `; receita sem os ${brl(debito)} de CBS e IBS destacados na nota (DL 1.598/1977, art. 12, § 4º)` : '')],
      [pluri ? 'Pró-labore dos sócios (total)' : 'Pró-labore do titular', sumPL, 'Informado'],
      [pluri ? 'Lucro distribuído aos sócios (total)' : 'Lucro distribuído ao titular', lucro, `Honorários${S > 0 ? ' e sucumbência' : ''} menos despesas, custos, tributos da sociedade, pró-labore e INSS patronal`],
      ['Retenção na fonte sobre lucros (antecipação)', irrf, irrf > 0 ? '10% sobre lucros acima de R$ 50 mil no mês, por sócio; compensada no IRPFM' : 'Não há: nenhum sócio recebe lucros acima de R$ 50 mil no mês'],
      ...linhasSocios(ps, true),
    ];
    const tributos = soma(itens);
    res.presumido = { nome: 'Sociedade no Lucro Presumido', curto: 'Lucro Presumido', ok: true, itens, base, tributos, custos: D + CS, liquido: RT - D - CS - tributos, lucro, irrf,
      socios: ps.map(x => ({ nome: x.nome, part: x.part, bruto: x.pl + x.lucro, tributos: x.inss + x.ir + x.irpfm, liquido: x.liquido, irrf: x.irrf })) };
  }

  // Alertas
  const alertas = [];
  const anual = RT * 12;
  if (anual > 0 && anual / n < 55000) alertas.push(`Com receita anual abaixo de R$ 55 mil${pluri ? ' por advogado' : ''}, o autônomo estaria no limite do nanoempreendedor e ficaria fora da CBS e do IBS, mas a Receita Federal entende que a advocacia não pode usar essa dispensa. A calculadora considera a cobrança.`);
  const maiorIrrf = Math.max(res.simples.ok ? res.simples.irrf : 0, res.presumido.irrf);
  if (maiorIrrf > 0) alertas.push(`A distribuição de lucros passa de R$ 50 mil por mês${pluri ? ' para algum sócio' : ''}: a sociedade retém 10% na fonte (até ${brl(maiorIrrf)} por mês). Essa retenção é antecipação do imposto mínimo anual, e o que passar do imposto devido volta na declaração; a tabela mostra o custo final. No Simples Nacional, a retenção segue a posição da Receita Federal, mas há decisões liminares que a afastam para sociedades de advogados. No Simples, não aplicamos o redutor de 34%.`);
  if (socios.some(x => x.pl < P.salarioMinimo)) alertas.push(`Pró-labore abaixo de um salário mínimo${pluri ? ' para algum sócio' : ''}: a contribuição ao INSS não pode ter base menor que o salário mínimo.`);
  if (anual > 3600000 && anual <= 4800000) alertas.push('Receita anual acima de R$ 3,6 milhões: no Simples, o ISS passa a ser pago fora do DAS, o que não está detalhado aqui.');
  if (pluri) alertas.push('Na comparação com o autônomo, cada sócio recebe no próprio CPF a parte dos honorários e das despesas igual à sua participação nos lucros. Advogados que atuam juntos sem sociedade não podem dividir lucros entre si: cada um tributa o que recebe.');
  if (S > 0) alertas.push(sucIva
    ? 'Sucumbência: a calculadora aplica CBS, IBS e ISS sobre ela (posição conservadora). A LC 214/2025 não resolveu a questão e há bons argumentos pela não incidência; escolha a outra opção para ver a diferença. No Simples, a sucumbência recebida pela sociedade entra inteira no DAS.'
    : 'Sucumbência: a calculadora não aplica CBS, IBS e ISS sobre ela (tese da não incidência). A LC 214/2025 não resolveu a questão e o Fisco pode entender de outra forma; o IR e o INSS incidem normalmente. No Simples, a sucumbência recebida pela sociedade entra inteira no DAS.');
  alertas.push('A CBS e o IBS do autônomo e do Lucro Presumido podem ser cobrados à parte do cliente. Se forem repassados no preço, o custo sai do bolso do cliente, e o cliente empresa do regime regular aproveita o crédito.');
  res.alertas = alertas;
  return res;
}

// Projeção de 2027 a 2033 com os mesmos dados (valores de hoje, sem inflação)
export function projetar(e) {
  return ANOS.map(ano => {
    const r = calcular(e, ano);
    const regs = ['autonomo', 'simples', 'presumido'];
    let melhor = null;
    for (const k of regs) if (r[k].ok && (!melhor || r[k].liquido > r[melhor].liquido)) melhor = k;
    return { ano, fase: FASES[ano], ...r.aliquotas, autonomo: r.autonomo, simples: r.simples, presumido: r.presumido, melhor };
  });
}

// ---------------------------------------------------------------------
// Interface
// ---------------------------------------------------------------------
const brl = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct2 = v => (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
const pct0 = v => (v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + '%';
const pct = v => (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
const num = s => {
  const t = String(s || '').replace(/[^\d,.-]/g, '');
  const v = t.includes(',') ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t);
  return Number.isFinite(v) ? v : 0;
};

function ler(form) {
  const f = new FormData(form);
  const pluri = f.get('tipoSociedade') === 'pluripessoal';
  const n = pluri ? Math.min(MAX_SOCIOS, Math.max(2, Number(f.get('nSocios')) || 2)) : 1;
  const socios = pluri
    ? Array.from({ length: n }, (_, i) => ({ nome: (f.get(`socioNome${i + 1}`) || '').trim() || `Sócio ${i + 1}`, part: num(f.get(`socioPart${i + 1}`)), pl: num(f.get(`socioPL${i + 1}`)) }))
    : null;
  return {
    ano: 2027, honorarios: num(f.get('honorarios')), sucumbencia: num(f.get('sucumbencia')), sucIva: f.get('sucIva') || 'sim', despesas: num(f.get('despesas')),
    despesasCredito: num(f.get('despesasCredito')), issAutonomo: num(f.get('issAutonomo')),
    prolabore: num(f.get('prolabore')), custoSociedade: num(f.get('custoSociedade')),
    issModo: f.get('issModo'), issPercentual: num(f.get('issPercentual')), issFixo: num(f.get('issFixo')),
    tipoSociedade: pluri ? 'pluripessoal' : 'unipessoal', socios, regime: f.get('regime') || 'comparar',
  };
}

function render(form) {
  const e = ler(form);
  const r = calcular(e);
  const regs = [r.autonomo, r.simples, r.presumido];
  const validos = regs.filter(x => x.ok);
  const melhor = validos.reduce((a, b) => (b.liquido > a.liquido ? b : a), validos[0]);
  const H = e.honorarios + e.sucumbencia;   // tudo o que o escritório recebe
  const atual = e.regime === 'simples' ? r.simples : e.regime === 'presumido' ? r.presumido : null;

  document.getElementById('calc-cards').innerHTML = regs.map(x => x.ok
    ? `<article class="calc-card${x === melhor && H > 0 ? ' melhor' : ''}${x === atual ? ' atual' : ''}">
        ${x === melhor && H > 0 ? '<span class="selo">Sobra mais</span>' : ''}${x === atual ? '<span class="selo selo-atual">Regime atual</span>' : ''}
        <h3>${x.nome}</h3>
        <p class="calc-rot">Fica no seu bolso por mês</p>
        <p class="calc-valor">${brl(x.liquido)}</p>
        <p class="calc-linha"><span>Tributos</span><b>${brl(x.tributos)}</b></p>
        <p class="calc-linha"><span>Carga sobre o total recebido</span><b>${H > 0 ? pct(x.tributos / H) : '-'}</b></p>
        <p class="calc-linha"><span>No ano</span><b>${brl(x.liquido * 12)}</b></p>
      </article>`
    : `<article class="calc-card indisponivel"><h3>${x.nome}</h3><p>${x.motivo}</p></article>`).join('');

  const ord = [...validos].sort((a, b) => b.liquido - a.liquido);
  let veredito = 'Informe os honorários para comparar.';
  if (H > 0 && ord.length > 1) {
    if (atual && atual.ok && atual !== melhor) {
      veredito = `Hoje a sociedade está no <b>${atual.curto}</b> e fica com ${brl(atual.liquido)} por mês. A melhor opção com esses números é <b>${melhor.nome}</b>, que deixaria ${brl(melhor.liquido - atual.liquido)} a mais por mês, ou ${brl((melhor.liquido - atual.liquido) * 12)} por ano. Lembre que a troca de regime só pode ser feita em janeiro.`;
    } else if (atual && atual.ok) {
      veredito = `O regime atual, <b>${atual.curto}</b>, é a melhor opção com esses números: deixa ${brl(ord[0].liquido - ord[1].liquido)} a mais por mês que a segunda colocada (${ord[1].nome}), ou ${brl((ord[0].liquido - ord[1].liquido) * 12)} por ano.`;
    } else if (atual && !atual.ok) {
      veredito = `${atual.motivo} A melhor opção possível é <b>${melhor.nome}</b>.`;
    } else {
      veredito = `Com esses números, a opção <b>${melhor.nome}</b> deixa ${brl(ord[0].liquido - ord[1].liquido)} a mais por mês que a segunda colocada (${ord[1].nome}), ou ${brl((ord[0].liquido - ord[1].liquido) * 12)} por ano.`;
    }
  }
  document.getElementById('calc-veredito').innerHTML = veredito;

  // Detalhe mês a mês: todas as linhas de base e de tributos dos três cenários
  const ORDEM = ['Honorários contratuais', 'Honorários de sucumbência', 'Despesas do escritório', 'Custo de manter a sociedade', 'Rendimento tributável (livro-caixa)', 'Deduções do IR', 'Base presumida de IRPJ e CSLL', 'Pró-labore do titular', 'Lucro distribuído ao titular', 'Retenção na fonte sobre lucros (antecipação)'];
  const ordenar = l => l.sort((a, b) => (ORDEM.indexOf(a) + 1 || 99) - (ORDEM.indexOf(b) + 1 || 99));
  const linhasBase = [], linhasTrib = [];
  validos.forEach(x => {
    x.base.forEach(([n]) => { if (!linhasBase.includes(n)) linhasBase.push(n); });
    x.itens.forEach(([n]) => { if (!linhasTrib.includes(n)) linhasTrib.push(n); });
  });
  ordenar(linhasBase);
  const valor = (x, lista, n) => { const it = x.ok && x[lista].find(([k]) => k === n); return it ? brl(it[1]) : '<span class="nada">-</span>'; };
  const col = n => regs.map(x => `<td>${x.ok ? n(x) : '-'}</td>`).join('');
  const grupo = t => `<tr class="grupo"><td colspan="4">${t}</td></tr>`;
  document.getElementById('calc-tabela').innerHTML =
    `<thead><tr><th>Por mês</th>${regs.map(x => `<th>${x.nome.replace('Sociedade no ', 'Sociedade: ')}</th>`).join('')}</tr></thead><tbody>` +
    grupo('Receita, custos e remuneração') +
    linhasBase.map(n => `<tr><td>${n}</td>${regs.map(x => `<td>${valor(x, 'base', n)}</td>`).join('')}</tr>`).join('') +
    grupo('Tributos') +
    linhasTrib.map(n => `<tr><td>${n}</td>${regs.map(x => `<td>${valor(x, 'itens', n)}</td>`).join('')}</tr>`).join('') +
    `<tr class="total"><td>Total de tributos</td>${col(x => brl(x.tributos))}</tr>` +
    `<tr><td>Carga sobre o total recebido</td>${col(x => H > 0 ? pct(x.tributos / H) : '-')}</tr>` +
    `<tr class="total"><td>Fica no bolso por mês</td>${col(x => brl(x.liquido))}</tr>` +
    `<tr><td>Fica no bolso no ano</td>${col(x => brl(x.liquido * 12))}</tr></tbody>`;

  // Por sócio (só na sociedade com vários sócios)
  document.getElementById('bloco-socios').hidden = !r.pluri;
  if (r.pluri) {
    const nomes = r.socios.map(x => x.nome);
    document.getElementById('calc-socios').innerHTML =
      `<thead><tr><th>Por mês</th>${regs.map(x => `<th>${x.nome.replace('Sociedade no ', 'Sociedade: ')}</th>`).join('')}</tr></thead><tbody>` +
      nomes.map((nm, i) => `<tr class="grupo"><td colspan="4">${nm} (${pct(r.socios[i].part)} dos lucros)</td></tr>` +
        `<tr><td>Recebe, já descontadas as despesas</td>${col(x => brl(x.socios[i].bruto))}</tr>` +
        `<tr><td>Tributos pessoais</td>${col(x => brl(x.socios[i].tributos))}</tr>` +
        `<tr class="total"><td>Fica no bolso</td>${col(x => brl(x.socios[i].liquido))}</tr>`).join('') +
      `<tr class="total"><td>Todos os sócios</td>${col(x => brl(x.liquido))}</tr></tbody>`;
  }

  // Memória de cálculo
  document.getElementById('calc-memoria').innerHTML = regs.map(x => x.ok
    ? `<details class="memo"${x === melhor ? ' open' : ''}><summary>${x.nome}: ${brl(x.tributos)} de tributos por mês</summary>
        <table class="tabela memo-tabela"><thead><tr><th>Item</th><th>Base e alíquota</th><th>Valor</th></tr></thead><tbody>
        ${x.base.map(([a, v, m]) => `<tr><td>${a}</td><td>${m}</td><td>${brl(v)}</td></tr>`).join('')}
        ${x.itens.map(([a, v, m]) => `<tr class="trib"><td>${a}</td><td>${m}</td><td>${brl(v)}</td></tr>`).join('')}
        <tr class="total"><td>Total de tributos</td><td></td><td>${brl(x.tributos)}</td></tr>
        <tr class="total"><td>Fica no bolso</td><td>Honorários menos despesas, custos e tributos</td><td>${brl(x.liquido)}</td></tr>
        </tbody></table></details>`
    : `<details class="memo"><summary>${x.nome}</summary><p>${x.motivo}</p></details>`).join('');

  // Reforma de 2027 a 2033
  const proj = projetar(e);
  const chaves = ['autonomo', 'simples', 'presumido'];
  document.getElementById('calc-projecao').innerHTML =
    `<thead><tr><th>Ano</th><th>O que muda</th>${chaves.map(k => `<th>${r[k].curto}<br><small>tributos | fica no bolso</small></th>`).join('')}</tr></thead><tbody>` +
    proj.map(p => `<tr><td><b>${p.ano}</b></td><td class="fase">${p.fase}<br><small>CBS e IBS da advocacia: ${pct2(p.tIva)} por fora</small></td>${chaves.map(k => p[k].ok
      ? `<td class="${p.melhor === k ? 'vence' : ''}">${brl(p[k].tributos)}<br><b>${brl(p[k].liquido)}</b></td>` : '<td>-</td>').join('')}</tr>`).join('') +
    `</tbody>`;
  const venc = proj.map(p => p.melhor);
  const virada = venc.findIndex(v => v !== venc[0]);
  document.getElementById('calc-virada').innerHTML = H <= 0 ? '' : virada > 0
    ? `A melhor opção muda em <b>${proj[virada].ano}</b>: de ${r[venc[0]].nome} para ${r[venc[virada]].nome}. Planeje a mudança com antecedência; a opção pelo regime da sociedade é feita em janeiro.`
    : `<b>${r[venc[0]].nome}</b> segue como a opção que deixa mais no bolso em todos os anos da transição, com os números informados.`;
  document.getElementById('calc-grafico').innerHTML = grafico(proj, chaves);
  ultimo = { e, r, regs, proj, melhor };

  document.getElementById('calc-alertas').innerHTML = r.alertas.map(a => `<p>${a}</p>`).join('');
}

let ultimo = null;
const CORES = { autonomo: '#c9a84c', simples: '#e8e0d0', presumido: '#b5525c' };
function grafico(proj, chaves) {
  const W = 760, Hh = 270, pl = 74, pr = 26, pt = 24, pb = 30;
  const vals = proj.flatMap(p => chaves.filter(k => p[k].ok).map(k => p[k].liquido));
  if (!vals.length) return '';
  let mn = Math.min(...vals), mx = Math.max(...vals); const sp = (mx - mn) || mx || 1; mn = Math.max(0, mn - sp * .15); mx += sp * .15;
  const X = i => pl + (W - pl - pr) * i / (proj.length - 1), Y = v => pt + (Hh - pt - pb) * (1 - (v - mn) / (mx - mn));
  let s = `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Quanto fica no bolso por mês em cada opção, de 2027 a 2033"><text x="${pl}" y="10" font-size="11" fill="#c9a84c">Fica no bolso por mês</text>`;
  for (let g = 0; g <= 4; g++) { const v = mn + (mx - mn) * g / 4, y = Y(v); s += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" stroke="rgba(255,255,255,.12)"/><text x="${pl - 8}" y="${y + 4}" font-size="11" text-anchor="end" fill="#b9b0a4">${brl(v).replace(/,\d\d$/, '')}</text>`; }
  proj.forEach((p, i) => s += `<text x="${X(i)}" y="${Hh - 8}" font-size="12" text-anchor="middle" fill="#b9b0a4">${p.ano}</text>`);
  chaves.forEach(k => {
    const pts = proj.map((p, i) => p[k].ok ? [X(i), Y(p[k].liquido)] : null).filter(Boolean); if (pts.length < 2) return;
    s += `<polyline fill="none" stroke="${CORES[k]}" stroke-width="2.5" points="${pts.map(q => q.join(',')).join(' ')}"/>`;
    pts.forEach(q => s += `<circle cx="${q[0]}" cy="${q[1]}" r="3.5" fill="${CORES[k]}"/>`);
  });
  return s + '</svg>' + `<div class="legenda">${chaves.map(k => `<span><i style="background:${CORES[k]}"></i>${proj[0][k].nome}</span>`).join('')}</div>`;
}

// ---------- Exportar: planilha Excel (ExcelJS sob demanda) e PDF (impressão do navegador) ----------
let exceljsP = null;
function carregarExcelJS() {
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  if (exceljsP) return exceljsP;
  const fontes = ['https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js'];
  exceljsP = new Promise((ok, erro) => {
    const tenta = n => {
      if (n >= fontes.length) { exceljsP = null; return erro(new Error('ExcelJS')); }
      const sc = document.createElement('script'); sc.src = fontes[n];
      sc.onload = () => window.ExcelJS ? ok(window.ExcelJS) : tenta(n + 1);
      sc.onerror = () => { sc.remove(); tenta(n + 1); };
      document.head.appendChild(sc);
    };
    tenta(0);
  });
  return exceljsP;
}
const semTags = t => String(t).replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '');
const slug = t => (t || 'calculadora').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'calculadora';

export function montarPlanilha(ExcelJS, d, titular) {
  const VINHO = 'FF3C181A', DOURADO = 'FFC9A84C', CREME = 'FFF4EFE6';
  const wb = new ExcelJS.Workbook(); wb.creator = 'Instituto Felipe Lopes';
  const moeda = '"R$" #,##0.00', porc = '0.00%';
  const hoje = new Date().toLocaleDateString('pt-BR');
  const sub = `${titular || 'Simulação'} | gerado em ${hoje} | Calculadora da Advocacia, Instituto Felipe Lopes`;
  const nova = (nome, larguras) => { const ws = wb.addWorksheet(nome, { views: [{ showGridLines: false }] }); ws.columns = larguras.map(w => ({ width: w })); return ws; };
  const titulo = (ws, t, n) => {
    ws.mergeCells(1, 1, 1, n); const c = ws.getCell(1, 1); c.value = t;
    c.font = { bold: true, size: 15, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VINHO } }; ws.getRow(1).height = 28; c.alignment = { vertical: 'middle' };
    ws.mergeCells(2, 1, 2, n); const s2 = ws.getCell(2, 1); s2.value = sub; s2.font = { italic: true, size: 9, color: { argb: 'FF555555' } };
    ws.addRow([]);
  };
  const cab = (ws, valores) => { const row = ws.addRow(valores); row.eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VINHO } }; c.alignment = { wrapText: true, vertical: 'middle' }; c.border = { bottom: { style: 'thin', color: { argb: DOURADO } } }; }); return row; };
  const grupo = (ws, t, n) => { const row = ws.addRow([t]); ws.mergeCells(row.number, 1, row.number, n); row.getCell(1).font = { bold: true, color: { argb: VINHO } }; row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: CREME } }; };
  const destaque = row => row.eachCell(c => { c.font = { bold: true }; c.border = { top: { style: 'thin', color: { argb: DOURADO } } }; });
  const regs = d.regs, ok = regs.filter(x => x.ok), e = d.e;

  // 1) Resumo
  let ws = nova('Resumo', [44, 24, 24, 24]);
  titulo(ws, 'Calculadora da Advocacia: CNPJ técnico x sociedade unipessoal (2027)', 4);
  grupo(ws, 'Dados informados (valores mensais)', 4);
  [['Honorários contratuais', e.honorarios], ['Honorários de sucumbência', e.sucumbencia], ['Despesas do escritório', e.despesas], ['Despesas que geram crédito de CBS e IBS', e.despesasCredito], ['Alíquota do ISS do autônomo (%)', e.issAutonomo], ...(d.r.pluri ? [] : [['Pró-labore do titular', e.prolabore]]), ['Custo de manter a sociedade', e.custoSociedade]]
    .forEach(([a, v]) => { const r = ws.addRow([a, v]); r.getCell(2).numFmt = a.includes('(%)') ? '0.00' : moeda; });
  if (d.r.pluri) {
    ws.addRow(['Tipo de sociedade', `Com vários sócios (${d.r.socios.length})`]);
    d.r.socios.forEach(x => { const row = ws.addRow([`${x.nome}: participação nos lucros e pró-labore`, `${(x.part * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% | ${brl(x.pl)}`]); });
  } else ws.addRow(['Tipo de sociedade', 'Unipessoal (um único advogado)']);
  ws.addRow(['Regime atual da sociedade', e.regime === 'simples' ? 'Simples Nacional' : e.regime === 'presumido' ? 'Lucro Presumido' : 'Ainda sem sociedade (comparação dos dois)']);
  ws.addRow(['CBS, IBS e ISS sobre a sucumbência', e.sucIva === 'nao' ? 'Não considerados (tese da não incidência)' : 'Considerados (posição conservadora)']);
  ws.addRow(['ISS no Lucro Presumido', e.issModo === 'fixo' ? `Valor fixo de ${brl(e.issFixo)} por mês, por profissional` : `${e.issPercentual.toLocaleString('pt-BR')}% sobre os honorários`]);
  ws.addRow([]);
  cab(ws, ['Resultado por mês', ...regs.map(x => x.nome)]);
  const lin = (rot, f, fmt) => { const r = ws.addRow([rot, ...regs.map(x => x.ok ? f(x) : 'Não se aplica')]); for (let i = 2; i <= 4; i++) if (typeof r.getCell(i).value === 'number') r.getCell(i).numFmt = fmt || moeda; return r; };
  lin('Total de tributos', x => x.tributos);
  lin('Carga sobre o total recebido', x => (e.honorarios + e.sucumbencia) > 0 ? x.tributos / (e.honorarios + e.sucumbencia) : 0, porc);
  destaque(lin('Fica no bolso por mês', x => x.liquido));
  lin('Fica no bolso no ano', x => x.liquido * 12);
  ws.addRow([]);
  const v = ws.addRow([semTags(document.getElementById('calc-veredito')?.innerHTML || '')]); ws.mergeCells(v.number, 1, v.number, 4); v.getCell(1).alignment = { wrapText: true }; v.height = 36;
  const vi = ws.addRow([semTags(document.getElementById('calc-virada')?.innerHTML || '')]); ws.mergeCells(vi.number, 1, vi.number, 4); vi.getCell(1).alignment = { wrapText: true }; vi.height = 36;

  // 2) Detalhe mensal
  ws = nova('Detalhe mensal', [44, 24, 24, 24]);
  titulo(ws, 'Detalhe mês a mês (2027)', 4);
  cab(ws, ['Por mês', ...regs.map(x => x.nome)]);
  const ORDEM = ['Honorários contratuais', 'Honorários de sucumbência', 'Despesas do escritório', 'Custo de manter a sociedade', 'Rendimento tributável (livro-caixa)', 'Deduções do IR', 'Base presumida de IRPJ e CSLL', 'Pró-labore do titular', 'Lucro distribuído ao titular', 'Retenção na fonte sobre lucros (antecipação)'];
  const linhas = l => { const nomes = []; ok.forEach(x => x[l].forEach(([n]) => { if (!nomes.includes(n)) nomes.push(n); })); if (l === 'base') nomes.sort((a, b) => (ORDEM.indexOf(a) + 1 || 99) - (ORDEM.indexOf(b) + 1 || 99)); return nomes; };
  const preencher = (l, nomes) => nomes.forEach(n => { const r = ws.addRow([n, ...regs.map(x => { const it = x.ok && x[l].find(([k]) => k === n); return it ? it[1] : '-'; })]); for (let i = 2; i <= 4; i++) r.getCell(i).numFmt = moeda; });
  grupo(ws, 'Receita, custos e remuneração', 4); preencher('base', linhas('base'));
  grupo(ws, 'Tributos', 4); preencher('itens', linhas('itens'));
  destaque(lin('Total de tributos', x => x.tributos));
  lin('Carga sobre o total recebido', x => (e.honorarios + e.sucumbencia) > 0 ? x.tributos / (e.honorarios + e.sucumbencia) : 0, porc);
  destaque(lin('Fica no bolso por mês', x => x.liquido));
  lin('Fica no bolso no ano', x => x.liquido * 12);

  // 2b) Por sócio
  if (d.r.pluri) {
    ws = nova('Por sócio', [44, 24, 24, 24]);
    titulo(ws, 'Quanto fica para cada sócio, por mês (2027)', 4);
    cab(ws, ['Por mês', ...regs.map(x => x.nome)]);
    d.r.socios.forEach((sc, i) => {
      grupo(ws, `${sc.nome} (${(sc.part * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% dos lucros)`, 4);
      lin('Recebe, já descontadas as despesas', x => x.socios[i].bruto);
      lin('Tributos pessoais', x => x.socios[i].tributos);
      destaque(lin('Fica no bolso', x => x.socios[i].liquido));
    });
    destaque(lin('Todos os sócios', x => x.liquido));
  }

  // 3) Memória de cálculo
  ws = nova('Memória de cálculo', [40, 90, 18]);
  titulo(ws, 'Memória de cálculo (valores mensais de 2027)', 3);
  regs.forEach(x => {
    grupo(ws, x.nome, 3);
    if (!x.ok) { ws.addRow([x.motivo]); ws.addRow([]); return; }
    cab(ws, ['Item', 'Base e alíquota', 'Valor']);
    [...x.base, ...x.itens].forEach(([a, val, m]) => { const r = ws.addRow([a, semTags(m), val]); r.getCell(3).numFmt = moeda; r.getCell(2).alignment = { wrapText: true, vertical: 'top' }; r.getCell(1).alignment = { vertical: 'top' }; });
    const t = ws.addRow(['Total de tributos', '', x.tributos]); t.getCell(3).numFmt = moeda; destaque(t);
    const b = ws.addRow(['Fica no bolso', 'Honorários menos despesas, custos e tributos', x.liquido]); b.getCell(3).numFmt = moeda; destaque(b);
    ws.addRow([]);
  });

  // 4) Reforma 2027 a 2033
  ws = nova('Reforma 2027-2033', [8, 44, 12, 12, 12, 20, 20, 20, 20, 20, 20, 26]);
  titulo(ws, 'Evolução de 2027 a 2033, até a Reforma Tributária ser concluída', 12);
  cab(ws, ['Ano', 'O que muda', 'CBS', 'IBS', 'CBS e IBS da advocacia', ...['autonomo', 'simples', 'presumido'].flatMap(k => [`${d.r[k].curto}: tributos por mês`, `${d.r[k].curto}: fica no bolso por mês`]), 'Melhor opção']);
  d.proj.forEach(p => {
    const r = ws.addRow([p.ano, p.fase, p.cbs, p.ibs, p.tIva, ...['autonomo', 'simples', 'presumido'].flatMap(k => p[k].ok ? [p[k].tributos, p[k].liquido] : ['-', '-']), p.melhor ? p[p.melhor].nome : '-']);
    [3, 4, 5].forEach(i => r.getCell(i).numFmt = porc); for (let i = 6; i <= 11; i++) r.getCell(i).numFmt = moeda;
    r.getCell(2).alignment = { wrapText: true };
  });
  ws.addRow([]);
  const tot = ws.addRow(['', 'Soma de 2027 a 2033 (fica no bolso, 7 anos)', '', '', '', ...['autonomo', 'simples', 'presumido'].flatMap(k => ['', d.proj.reduce((t, p) => t + (p[k].ok ? p[k].liquido * 12 : 0), 0)])]);
  [7, 9, 11].forEach(i => tot.getCell(i).numFmt = moeda); destaque(tot);
  ws.addRow([]);
  const nota = ws.addRow(['', 'Valores em reais de hoje, com os mesmos honorários e despesas em todos os anos e as tabelas de IR e INSS de 2027. No Simples Nacional, o DAS fica igual (o ISS e a CBS já estão dentro dele). A cobrança da CBS começa em 1º de março de 2027; o ano mostra um mês típico.']);
  ws.mergeCells(nota.number, 2, nota.number, 12); nota.getCell(2).alignment = { wrapText: true }; nota.height = 32;

  // 5) Premissas
  ws = nova('Premissas', [120]);
  titulo(ws, 'Premissas e alertas', 1);
  [...[...document.querySelectorAll('.premissas-lista li')].map(li => li.textContent.trim()), ...d.r.alertas.map(semTags)].forEach(t => { const r = ws.addRow(['• ' + t]); r.getCell(1).alignment = { wrapText: true, vertical: 'top' }; r.height = Math.max(18, Math.ceil(t.length / 115) * 15); });
  return wb;
}

async function baixarExcel(btn) {
  if (!ultimo) return;
  const antes = btn.textContent; btn.disabled = true; btn.textContent = 'Gerando planilha...';
  try {
    const ExcelJS = await carregarExcelJS();
    const titular = document.querySelector('[name="titular"]')?.value.trim();
    const buf = await montarPlanilha(ExcelJS, ultimo, titular).xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const a = document.createElement('a'); a.href = url; a.download = `calculadora-advocacia-${slug(titular)}.xlsx`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch (err) {
    console.error(err); alert('Não foi possível gerar a planilha. Verifique a conexão com a internet e tente de novo.');
  } finally { btn.disabled = false; btn.textContent = antes; }
}

// Ponto de informação (i) em cada campo, como no simulador
const DICAS = {
  titular: 'Nome do escritório ou do advogado, que aparece no cabeçalho do relatório em PDF e na planilha. Os dados ficam só no seu navegador.',
  honorarios: 'Média do que o escritório recebe por mês dos clientes, somando honorários contratuais e de êxito, sem a sucumbência, que tem campo próprio logo abaixo. Se a receita varia, some os últimos 12 meses e divida por 12. No autônomo é o que entra no CPF; na sociedade, a receita bruta. A calculadora considera que a CBS e o IBS não são acrescentados ao preço: eles saem de dentro desse valor.',
  sucumbencia: 'Média mensal dos honorários de sucumbência, pagos pela parte vencida. Como entram de forma irregular, some o que recebeu em 12 meses e divida por 12. Pertencem ao advogado (art. 23 do Estatuto da OAB), mas o sócio pode pedir que sejam pagos à sociedade (CPC, art. 85, § 15): no autônomo entram no CPF, na sociedade entram como receita dela. Sempre incidem Imposto de Renda e INSS.',
  sucIva: 'A LC 214/2025 não diz expressamente se a sucumbência paga CBS e IBS, e o ISS também é discutido. Há bons argumentos pela não incidência: a sucumbência é paga pela parte vencida por ordem judicial, e não pelo cliente em troca do serviço. O Fisco pode entender de outra forma. "Cobrar" é a posição conservadora, que considera a cobrança; "Não cobrar" mostra o resultado com a tese da não incidência. No Simples, a receita entra inteira no DAS nos dois casos.',
  despesas: 'Gastos mensais da atividade: aluguel, condomínio, sistemas, internet, telefone, material e anuidade da OAB. No autônomo, são deduzidas no livro-caixa do carnê-leão; na sociedade, reduzem o lucro a distribuir. Não inclua tributos.',
  despesasCredito: 'Parte das despesas paga com nota fiscal a empresas do regime regular de CBS e IBS (Lucro Presumido ou Real), como aluguel de imóvel de empresa, softwares e equipamentos. Em 2027, o imposto embutido nelas vira crédito para o autônomo e para a sociedade no Lucro Presumido. Compras de pessoas físicas e de empresas do Simples geram pouco ou nenhum crédito.',
  issAutonomo: 'Percentual do ISS que o município cobra sobre os honorários do advogado autônomo. Cada município tem a sua alíquota, entre 2% e 5%: consulte o site da prefeitura ou o contador. Se a sua cidade cobra um valor fixo por ano, divida esse valor por 12 e pelos honorários do mês e multiplique por 100 para chegar ao percentual.',
  prolabore: 'Retirada mensal do titular como remuneração pelo trabalho. Paga INSS (11% do titular e 20% da sociedade) e Imposto de Renda pela tabela. Deve ser de pelo menos um salário mínimo. O restante do lucro é distribuído como lucros.',
  tipoSociedade: 'Unipessoal: um único advogado titular, sem sócios. Com vários sócios (pluripessoal): dois a cinco advogados sócios dividindo os lucros conforme o contrato social. Os honorários e as despesas informados acima são sempre do escritório inteiro.',
  regime: 'Regime em que a sociedade recolhe os tributos: Simples Nacional (guia única, o DAS) ou Lucro Presumido (IRPJ, CSLL, CBS, IBS e ISS separados). Se a sociedade já existe, escolha o atual: a calculadora marca o regime atual e mostra quanto sobraria em cada alternativa. A troca só pode ser feita em janeiro de cada ano. Se ainda não tem sociedade, compare os dois. No Simples, o ISS já está dentro do DAS, por isso os campos de ISS do Lucro Presumido somem.',
  nSocios: 'Quantos advogados são sócios do escritório. Esta calculadora aceita no máximo 5 sócios. Advogados associados ou empregados não entram aqui.',
  ...Object.fromEntries([1, 2, 3, 4, 5].flatMap(i => [
    [`socioPart${i}`, 'Percentual dos lucros que cabe a este sócio pelo contrato social. A soma de todos os sócios deve dar 100%. Se não der, a calculadora ajusta na mesma proporção. Também define a parte dos honorários usada na comparação com o autônomo.'],
    [`socioPL${i}`, 'Retirada mensal deste sócio pelo trabalho. Paga INSS (11% do sócio e 20% da sociedade) e Imposto de Renda pela tabela. Deve ser de pelo menos um salário mínimo.'],
  ])),
  custoSociedade: 'Custos do escritório inteiro que só existem com a sociedade: contador, anuidade da sociedade na OAB, taxas e certificado digital. Entram nos dois cenários de sociedade.',
  issModo: 'Duas formas de pagar ISS no Lucro Presumido. Percentual: a regra geral, a alíquota do município (2% a 5%) sobre o faturamento do mês. Valor fixo: o regime da sociedade uniprofissional (Decreto-Lei 406/1968, art. 9º, §§ 1º e 3º), em que o município cobra um valor fixo por advogado que presta serviço em nome da sociedade, qualquer que seja o faturamento; depende de enquadramento pela prefeitura. No Simples, o ISS já está no DAS.',
  issPercentual: 'Alíquota do ISS do seu município para serviços de advocacia, entre 2% e 5%.',
  issFixo: 'Valor mensal do ISS fixo cobrado da sociedade por profissional. Na sociedade com vários sócios, a calculadora multiplica pelo número de sócios. Se o escritório também tem advogados empregados ou associados, que entram na conta do município, some a parte deles neste valor. Se o município cobra por ano, divida por 12.',
};
const escAttr = t => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const iconeInfo = (texto, nome) => `<span class="info" tabindex="0" role="button" aria-label="Informação sobre ${escAttr(nome)}" data-dica="${escAttr(texto)}">i</span>`;

function iniciarDicas(form) {
  for (const [nome, texto] of Object.entries(DICAS)) {
    const campo = form.elements[nome];
    const el = campo && (campo.length && !campo.tagName ? campo[0] : campo);
    if (!el) continue;
    const alvo = el.type === 'radio' ? el.closest('fieldset')?.querySelector('legend') : el.closest('label');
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
  document.getElementById('btn-excel')?.addEventListener('click', ev => baixarExcel(ev.currentTarget));
  document.getElementById('btn-pdf')?.addEventListener('click', () => {
    document.querySelectorAll('details.memo').forEach(d => d.open = true);
    try { window.print(); } catch (err) { alert('A impressão não está disponível aqui. Baixe a planilha ou abra a calculadora em uma aba própria.'); }
  });
  const issModo = form.elements.issModo;
  const trocaIss = () => {
    document.getElementById('bloco-iss-lp').hidden = form.elements.regime.value === 'simples';
    document.querySelectorAll('.iss-opcao').forEach(p => p.classList.toggle('ativa', p.dataset.iss === issModo.value));
    document.getElementById('campo-iss-perc').hidden = issModo.value !== 'percentual';
    document.getElementById('campo-iss-fixo').hidden = issModo.value !== 'fixo';
  };
  form.addEventListener('input', () => render(form));
  form.addEventListener('change', () => { trocaIss(); render(form); });
  form.addEventListener('submit', ev => ev.preventDefault());
  form.querySelectorAll('input[inputmode="decimal"]').forEach(i => i.addEventListener('blur', () => {
    i.value = num(i.value).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }));
  const fmt = v => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const trocaTipo = () => {
    const pluri = form.elements.tipoSociedade.value === 'pluripessoal';
    document.getElementById('campo-socios').hidden = !pluri;
    document.getElementById('campo-prolabore').hidden = pluri;
    document.getElementById('aviso-pluri').hidden = !pluri;
    document.getElementById('aviso-uni').hidden = pluri;
    const n = Number(form.elements.nSocios.value);
    form.querySelectorAll('.socio-linha').forEach(d => { d.hidden = !pluri || Number(d.dataset.socio) > n; });
    somaPart();
  };
  const somaPart = () => {
    const n = Number(form.elements.nSocios.value);
    let t = 0; for (let i = 1; i <= n; i++) t += num(form.elements[`socioPart${i}`].value);
    const el = document.getElementById('socios-soma');
    el.textContent = `Soma das participações: ${fmt(t)}%` + (Math.abs(t - 100) > 0.01 ? '. O total deve ser 100%; a calculadora ajusta na mesma proporção.' : '');
    el.classList.toggle('erro', Math.abs(t - 100) > 0.01);
  };
  form.elements.nSocios.addEventListener('change', () => {
    const n = Number(form.elements.nSocios.value);
    // Ao trocar o número de sócios, divide os lucros em partes iguais
    for (let i = 1; i <= 5; i++) form.elements[`socioPart${i}`].value = fmt(i <= n ? Math.round(10000 / n) / 100 : 0);
    if (n === 3) form.elements.socioPart3.value = fmt(33.34);
  });
  form.addEventListener('change', trocaTipo);
  form.addEventListener('input', somaPart);
  trocaTipo();
  trocaIss();
  render(form);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
}
