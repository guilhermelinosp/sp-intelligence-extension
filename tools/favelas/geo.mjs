// Leitura de shapefile/DBF e geometria para a camada de Favelas e Comunidades Urbanas. Sem dependências.
// Só o necessário: tipo Polygon (5), UTF-8/Latin-1 do DBF, anéis -> MultiPolygon GeoJSON (RFC 7946).

export function lerDbf(buf) {
  const n = buf.readUInt32LE(4), hl = buf.readUInt16LE(8), rl = buf.readUInt16LE(10), campos = [];
  for (let o = 32; buf[o] !== 0x0d; o += 32) campos.push({ nome: buf.toString('latin1', o, o + 11).replace(/\0.*/, ''), len: buf[o + 16] });
  const linhas = [];
  for (let i = 0; i < n; i++) { let o = hl + i * rl + 1; const r = {}; for (const c of campos) { r[c.nome] = buf.toString('utf8', o, o + c.len).trim(); o += c.len; } linhas.push(r); }
  return { campos: campos.map((c) => c.nome), linhas };
}

// Devolve [{ aneis: [[[x,y],...],...] }] na ordem do arquivo (alinhado às linhas do DBF). Registro nulo => aneis [].
export function lerShp(buf) {
  if (buf.readInt32BE(0) !== 9994) throw new Error('não é um shapefile (código de arquivo 9994 ausente)');
  if (buf.readInt32LE(32) !== 5) throw new Error('tipo de forma ' + buf.readInt32LE(32) + ': só Polygon (5) é suportado');
  const out = []; let o = 100;
  while (o + 8 <= buf.length) {
    const len = buf.readInt32BE(o + 4) * 2, c = o + 8; o += 8 + len;
    if (buf.readInt32LE(c) !== 5) { out.push({ aneis: [] }); continue; }
    const np = buf.readInt32LE(c + 36), pt = buf.readInt32LE(c + 40), idx = [];
    for (let i = 0; i < np; i++) idx.push(buf.readInt32LE(c + 44 + 4 * i));
    idx.push(pt); const pb = c + 44 + 4 * np, aneis = [];
    for (let i = 0; i < np; i++) { const a = []; for (let j = idx[i]; j < idx[i + 1]; j++) a.push([buf.readDoubleLE(pb + 16 * j), buf.readDoubleLE(pb + 16 * j + 8)]); aneis.push(a); }
    out.push({ aneis });
  }
  return out;
}

// Área assinada (planar, em graus²): > 0 anti-horário. Só para orientação e comparação relativa.
export function areaAssinada(a) { let s = 0; for (let i = 0; i < a.length - 1; i++) s += a[i][0] * a[i + 1][1] - a[i + 1][0] * a[i][1]; return s / 2; }

function dentro(p, a) { // ponto em anel (ray casting)
  let d = false; for (let i = 0, j = a.length - 1; i < a.length; j = i++) { const [xi, yi] = a[i], [xj, yj] = a[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) d = !d; } return d;
}

// Anéis do shapefile (exterior horário, furo anti-horário) -> coordinates de MultiPolygon (exterior anti-horário, furo horário).
// Cada furo vai para o exterior que o contém; sem contenção, para o exterior anterior. Não altera nenhum vértice.
export function aneisParaMultiPolygon(aneis) {
  const ext = [], furos = [];
  for (const a of aneis) (areaAssinada(a) <= 0 ? ext : furos).push(a);
  const polis = ext.map((a) => [a.slice().reverse()]);
  for (const f of furos) {
    let alvo = ext.findIndex((e) => dentro(f[0], e)); if (alvo < 0) alvo = Math.max(0, polis.length - 1);
    if (!polis.length) polis.push([f.slice().reverse()]); else polis[alvo].push(f.slice().reverse());
  }
  return polis;
}

// Área aproximada em hectares (projeção equirretangular local; erro desprezível em escala de comunidade). Só para auditoria.
export function areaHectares(a) {
  const R = 6371008.8, rad = Math.PI / 180, c = Math.cos(a[0][1] * rad); let s = 0;
  for (let i = 0; i < a.length - 1; i++) s += a[i][0] * rad * c * R * (a[i + 1][1] * rad * R) - a[i + 1][0] * rad * c * R * (a[i][1] * rad * R);
  return Math.abs(s / 2) / 1e4;
}

export const arredondar = (a, casas) => { const k = 10 ** casas; return a.map(([x, y]) => [Math.round(x * k) / k, Math.round(y * k) / k]); };

// Douglas-Peucker iterativo. Mantém os extremos (anel continua fechado) e só descarta vértices: o resultado é subconjunto do original.
export function simplificar(pts, tol) {
  if (pts.length < 5) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let m = 0, mi = -1; const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, d2 = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) { const [x, y] = pts[i]; let t = d2 ? ((x - x1) * dx + (y - y1) * dy) / d2 : 0; t = Math.max(0, Math.min(1, t)); const ex = x - (x1 + t * dx), ey = y - (y1 + t * dy), d = ex * ex + ey * ey; if (d > m) { m = d; mi = i; } }
    if (m > tol * tol && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// Simplificação que preserva os vértices protegidos (ex.: os compartilhados entre comunidades vizinhas): o anel é cortado nesses vértices e cada
// trecho é simplificado separadamente. Assim a borda comum continua idêntica nos dois lados e nenhuma sobreposição nasce da simplificação.
export function simplificarProtegido(pts, tol, protegido) {
  const idx = [0]; for (let i = 1; i < pts.length - 1; i++) if (protegido(pts[i])) idx.push(i); idx.push(pts.length - 1);
  const out = [pts[0]];
  for (let k = 0; k < idx.length - 1; k++) { const s = simplificar(pts.slice(idx[k], idx[k + 1] + 1), tol); for (let j = 1; j < s.length; j++) out.push(s[j]); }
  return out.length >= 4 ? out : pts;
}

// Dígito verificador do código de município do IBGE (7 dígitos): pesos 1,2 alternados nos 6 primeiros, soma dos dígitos dos produtos.
export function dvMunicipio(cod) {
  let s = 0; [...String(cod).slice(0, 6)].forEach((d, i) => { const p = +d * (i % 2 ? 2 : 1); s += p > 9 ? p - 9 : p; });
  return (10 - (s % 10)) % 10;
}
