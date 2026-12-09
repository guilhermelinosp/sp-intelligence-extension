// Leitores (puros) da localização de anúncios que cada portal JÁ entrega ao navegador. Nada é buscado em outro lugar.
// Anúncio normalizado: { id, portal, lat, lng, aprox, url, titulo, preco, negocio }
//   aprox: true  = o portal marca a localização como aproximada
//          false = o portal marca como exata
//          null  = o portal não informa a precisão (QuintoAndar, Loft)
// Sem coordenada válida o anúncio é descartado: NUNCA se usa o centro do mapa no lugar.
(function (raiz) {
  'use strict';
  const T = (raiz.TrilhosImoveis = raiz.TrilhosImoveis || {});
  // Caixa da Grande São Paulo com folga; coordenadas fora dela são descartadas como inválidas para este produto.
  const BOX = { sul: -24.2, norte: -23.0, oeste: -47.3, leste: -45.9 };
  function ponto(lat, lng) {
    lat = Number(lat); lng = Number(lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < BOX.sul || lat > BOX.norte || lng < BOX.oeste || lng > BOX.leste) return null;
    return { lat, lng };
  }
  const desescapar = (t) => String(t).replace(/\\u003e/g, '>').replace(/\\u0026/g, '&').replace(/\\"/g, '"');

  // VivaReal e ZAP (mesmo grupo): objetos {"id":"...","prices":...,"address":{...,"isApproximateLocation":b,"coordinates":{...}}}
  // dentro do fluxo RSC embutido na página (strings JS escapadas). Cada objeto é lido só até o início do próximo.
  function extrairGrupoZap(texto, portal) {
    const t = desescapar(texto), out = [], vistos = new Set();
    const ini = [...t.matchAll(/\{"id":"(\d{5,})","prices":/g)];
    for (let i = 0; i < ini.length; i++) {
      const seg = t.slice(ini[i].index, i + 1 < ini.length ? ini[i + 1].index : ini[i].index + 6000).slice(0, 6000);
      const id = ini[i][1];
      const c = /"coordinates":\{"latitude":(-?[\d.]+),"longitude":(-?[\d.]+)\}/.exec(seg);
      if (!c || vistos.has(id)) continue;
      const p = ponto(c[1], c[2]); if (!p) continue;
      const ap = /"isApproximateLocation":(true|false)/.exec(seg);
      const href = /"href":"(https:[^"]+)"/.exec(seg), tit = /"title":"([^"]*)"/.exec(seg), neg = /"business":"(\w+)"/.exec(seg);
      const preco = /"value":(\d+)/.exec(seg.slice(0, seg.indexOf('"externalId"') > 0 ? seg.indexOf('"externalId"') : 400));
      vistos.add(id);
      out.push({ id, portal, ...p, aprox: ap ? ap[1] === 'true' : null, url: href ? href[1] : null, titulo: tit ? tit[1] : null, preco: preco ? Number(preco[1]) : null, negocio: neg ? neg[1] : null });
    }
    return out;
  }

  // QuintoAndar: resposta de /v2/search/coordinates: { hits: { hits: [ { _id, _source: { id, location: { lat, lon } } } ] } }
  function extrairQuintoAndarCoordenadas(json) {
    const out = [];
    const lista = json && json.hits && (Array.isArray(json.hits) ? json.hits : json.hits.hits);
    for (const h of lista || []) {
      const s = h && h._source; if (!s || !s.location) continue;
      const p = ponto(s.location.lat, s.location.lon); if (!p) continue;
      const id = String(s.id != null ? s.id : h._id);
      out.push({ id, portal: 'quintoandar', ...p, aprox: null, url: `https://www.quintoandar.com.br/imovel/${id}`, titulo: null, preco: null, negocio: null });
    }
    return out;
  }
  // QuintoAndar: dados da lista (__NEXT_DATA__) só têm rua/bairro/preço, SEM coordenada: servem de rótulo para o id.
  function extrairQuintoAndarCasas(nextData) {
    const casas = (((nextData || {}).props || {}).pageProps || {}).initialState;
    const h = casas && casas.houses, out = {};
    for (const id of Object.keys(h || {})) {
      const c = h[id], rua = c.address && c.address.address;
      out[id] = { titulo: [rua, c.neighbourhood || c.regionName].filter(Boolean).join(', ') || null, preco: c.salePrice || c.rentPrice || null, negocio: c.forSale ? 'SALE' : c.forRent ? 'RENTAL' : null };
    }
    return out;
  }

  // Loft: objetos com id + address.lat/lng (texto) — tanto no __NEXT_DATA__ quanto em /listing/v4/search.
  function extrairLoft(raizJson) {
    const out = [], vistos = new Set();
    const anda = (o, d) => {
      if (!o || typeof o !== 'object' || d > 12) return;
      if (!Array.isArray(o) && typeof o.id === 'string' && o.address && o.address.lat != null && o.address.lng != null) {
        const p = ponto(o.address.lat, o.address.lng);
        if (p && !vistos.has(o.id)) {
          vistos.add(o.id);
          const rua = [o.address.streetName, o.address.neighborhood].filter(Boolean).join(', ');
          out.push({ id: o.id, portal: 'loft', ...p, aprox: null, url: null, titulo: rua || null, preco: Number.isFinite(o.price) ? o.price : null, negocio: o.status === 'FOR_RENT' ? 'RENTAL' : o.status === 'FOR_SALE' ? 'SALE' : null });
        }
        return;
      }
      for (const k of Object.keys(o)) anda(o[k], d + 1);
    };
    anda(raizJson, 0);
    return out;
  }

  Object.assign(T, { ponto, extrairGrupoZap, extrairQuintoAndarCoordenadas, extrairQuintoAndarCasas, extrairLoft });
  if (typeof module !== 'undefined' && module.exports) module.exports = T;
})(globalThis);
