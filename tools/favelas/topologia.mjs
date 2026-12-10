// Validação topológica das FCUs. Aritmética EXATA em inteiros (coordenadas em 1e-6° viram inteiros), então não há falso positivo por ponto flutuante.
// Definições (documentadas no README):
//  - auto-interseção: dois segmentos NÃO adjacentes do mesmo polígono (anéis e furos juntos) que se cruzam propriamente (interior com interior).
//  - sobreposição: dois polígonos distintos cujas bordas se cruzam propriamente, ou com um vértice de um estritamente dentro do outro.
//  Encosto em vértice e arestas coincidentes (limite compartilhado entre comunidades vizinhas) NÃO contam.
const E = 1e6;
const I = (a) => a.map(([x, y]) => [Math.round(x * E), Math.round(y * E)]);
const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const sinal = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
export function cruzaProprio(p1, p2, p3, p4) {
  const o1 = sinal(orient(p1, p2, p3)), o2 = sinal(orient(p1, p2, p4)), o3 = sinal(orient(p3, p4, p1)), o4 = sinal(orient(p3, p4, p2));
  return o1 * o2 < 0 && o3 * o4 < 0;
}
function segmentos(poli, tag) {
  const out = [];
  for (const anel of poli) { const a = I(anel); for (let i = 0; i < a.length - 1; i++) out.push({ p: a[i], q: a[i + 1], x0: Math.min(a[i][0], a[i + 1][0]), x1: Math.max(a[i][0], a[i + 1][0]), y0: Math.min(a[i][1], a[i + 1][1]), y1: Math.max(a[i][1], a[i + 1][1]), tag }); }
  return out;
}
// Varredura por x: compara só segmentos com intervalos em x sobrepostos. `filtro(a,b)` decide se o par interessa.
function cruzamentos(segs, filtro, parar = true) {
  segs.sort((a, b) => a.x0 - b.x0); let n = 0;
  for (let i = 0; i < segs.length; i++) { const s = segs[i]; for (let j = i + 1; j < segs.length && segs[j].x0 <= s.x1; j++) { const t = segs[j]; if (t.y0 > s.y1 || t.y1 < s.y0 || !filtro(s, t)) continue; if (cruzaProprio(s.p, s.q, t.p, t.q)) { n++; if (parar) return n; } } }
  return n;
}
// MultiPolygon.coordinates -> cada polígono (exterior + furos) tem auto-interseção?
export function temAutoIntersecao(poli) { return cruzamentos(segmentos(poli, 0), () => true) > 0; }
export const polisAutoIntersecao = (multi) => multi.filter(temAutoIntersecao).length;

const bbox = (multi) => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const poli of multi) for (const a of poli) for (const [x, y] of a) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; };
function noSegmento(p, a, b) { return orient(a, b, p) === 0 && p[0] >= Math.min(a[0], b[0]) && p[0] <= Math.max(a[0], b[0]) && p[1] >= Math.min(a[1], b[1]) && p[1] <= Math.max(a[1], b[1]); }
function dentroEstrito(p, poli) { // exterior menos furos; ponto na borda NÃO conta
  const em = (anel) => { const a = I(anel); let d = false; for (let i = 0, j = a.length - 1; i < a.length; j = i++) { if (noSegmento(p, a[i], a[j])) return null; const [xi, yi] = a[i], [xj, yj] = a[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) d = !d; } return d; };
  const ext = em(poli[0]); if (ext !== true) return false;
  for (let k = 1; k < poli.length; k++) { const f = em(poli[k]); if (f === null || f === true) return false; }
  return true;
}
const tem = (A, B) => A.some((pa) => B.some((pb) => { const s = segmentos(pa, 0).concat(segmentos(pb, 1)); if (cruzamentos(s, (a, b) => a.tag !== b.tag) > 0) return true; return pa.some((anel) => anel.some((v) => dentroEstrito([Math.round(v[0] * E), Math.round(v[1] * E)], pb))) || pb.some((anel) => anel.some((v) => dentroEstrito([Math.round(v[0] * E), Math.round(v[1] * E)], pa))); }));
// Pares de feições que se sobrepõem. feicoes: [{ id, coords (MultiPolygon.coordinates) }]. Retorna [[idA, idB], ...] ordenado.
export function sobreposicoes(feicoes) {
  const bs = feicoes.map((f) => ({ f, b: bbox(f.coords) })).sort((a, b) => a.b[0] - b.b[0]); const pares = [];
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length && bs[j].b[0] <= bs[i].b[2]; j++) {
    const a = bs[i], b = bs[j]; if (b.b[1] > a.b[3] || b.b[3] < a.b[1]) continue;
    if (tem(a.f.coords, b.f.coords)) pares.push(a.f.id < b.f.id ? [a.f.id, b.f.id] : [b.f.id, a.f.id]);
  }
  return pares.sort((p, q) => (p[0] + p[1] < q[0] + q[1] ? -1 : 1));
}
