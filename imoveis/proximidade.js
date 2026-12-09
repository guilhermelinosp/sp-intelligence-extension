// Imóvel -> estação: funções puras (sem DOM nem Google Maps). Roda na extensão e em Node (testes).
// Toda distância é em LINHA RETA entre duas coordenadas. Não existe tempo de caminhada aqui, de propósito.
(function (raiz) {
  'use strict';
  const T = (raiz.TrilhosImoveis = raiz.TrilhosImoveis || {});

  // Faixas de proximidade (m). Referência de produto, não garantia de tempo nem de acessibilidade real.
  const FAIXAS = [
    { id: 'f500', ate: 500, rotulo: 'até 500 m' },
    { id: 'f800', ate: 800, rotulo: '500 a 800 m' },
    { id: 'f1200', ate: 1200, rotulo: '800 a 1.200 m' },
    { id: 'fmais', ate: Infinity, rotulo: 'acima de 1.200 m' },
  ];
  const FAIXA_REFERENCIA_M = 800;
  // Linhas com estações nos dados mas sem entrada em lines.js (sem geometria): só o nome, para o rótulo não ficar incompleto.
  const NOME_LINHA_EXTRA = { 6: 'Laranja' };

  function distanciaM(a, b) {
    const R = 6371008.8, r = Math.PI / 180;
    const dLa = (b.la - a.la) * r, dLo = (b.lo - a.lo) * r;
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.la * r) * Math.cos(b.la * r) * Math.sin(dLo / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function faixa(d) { for (const f of FAIXAS) if (d <= f.ate) return f; return FAIXAS[FAIXAS.length - 1]; }

  const chaveNome = (n) => String(n).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[–—]/g, '-').replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ').trim();
  // "Linha 5": os dados guardam a linha como "5" ou, em estações de conexão, "10, 11, 12".
  const listaLinhas = (l) => String(l).split(',').map((x) => x.trim()).filter(Boolean);
  const tipoDeLinha = (num, m) => (num === '15' || num === '17' ? 'Monotrilho' : m === 'M' ? 'Metrô' : 'Trem');

  // Une entradas da mesma estação (mesmo nome normalizado a até 400 m): uma estação com várias linhas aparece UMA vez.
  // Mantém todas as posições dos membros; a distância usa a mais próxima.
  function agruparEstacoes(estacoes, linhas) {
    const nomeLinha = {};
    for (const l of linhas || []) nomeLinha[l.l] = l.n;
    const grupos = [];
    for (const e of estacoes) {
      let g = grupos.find((x) => x.chave === chaveNome(e.n) && x.membros.some((m) => distanciaM(m, e) <= 400));
      if (!g) { g = { chave: chaveNome(e.n), nome: e.n, membros: [], linhas: [] }; grupos.push(g); }
      g.membros.push({ la: e.la, lo: e.lo });
      for (const num of listaLinhas(e.l)) {
        if (!g.linhas.some((x) => x.num === num)) g.linhas.push({ num, nome: nomeLinha[num] || NOME_LINHA_EXTRA[num] || '', cor: e.c, tipo: tipoDeLinha(num, e.m) });
      }
    }
    for (const g of grupos) {
      g.tipos = [...new Set(g.linhas.map((x) => x.tipo))];
      g.la = g.membros.reduce((s, m) => s + m.la, 0) / g.membros.length;
      g.lo = g.membros.reduce((s, m) => s + m.lo, 0) / g.membros.length;
    }
    return grupos;
  }

  const rotuloLinha = (l) => `Linha ${l.num}${l.nome ? '-' + l.nome : ''}`;

  // N estações mais próximas do ponto (lat/lng reais do anúncio). Devolve [{estacao, distanciaM, faixa}] ordenado.
  function maisProximas(ponto, grupos, n = 3) {
    const p = { la: ponto.lat, lo: ponto.lng };
    if (!Number.isFinite(p.la) || !Number.isFinite(p.lo)) return [];
    const r = [];
    for (const g of grupos) {
      let d = Infinity;
      for (const m of g.membros) { const x = distanciaM(p, m); if (x < d) d = x; }
      r.push({ estacao: g, distanciaM: d });
    }
    r.sort((a, b) => a.distanciaM - b.distanciaM);
    return r.slice(0, n).map((x) => ({ ...x, faixa: faixa(x.distanciaM) }));
  }

  const fmtDist = (d) => (d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`);

  Object.assign(T, { FAIXAS, FAIXA_REFERENCIA_M, distanciaM, faixa, agruparEstacoes, maisProximas, rotuloLinha, fmtDist, chaveNome });
  if (typeof module !== 'undefined' && module.exports) module.exports = T;
})(globalThis);
