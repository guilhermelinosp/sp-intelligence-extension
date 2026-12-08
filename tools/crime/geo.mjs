// Geometria: simplificação (Douglas-Peucker) e ponto-em-polígono.
export function dp(pts, tol) {
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let max = 0, idx = -1; const [ax, ay] = pts[a], [bx, by] = pts[b]; const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) { const [px, py] = pts[i]; let t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0; t = Math.max(0, Math.min(1, t)); const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy)); if (d > max) { max = d; idx = i; } }
    if (max > tol && idx > 0) { keep[idx] = 1; st.push([a, idx], [idx, b]); } }
  return pts.filter((_, i) => keep[i]);
}
// anel GeoJSON [lon,lat] -> anel [lat,lng] simplificado (4 casas), ou null se degenerar.
export const simplificarAnel = (ring, tol = 0.0004) => { const s = dp(ring, tol); return s.length >= 4 ? s.map(([lo, la]) => [+la.toFixed(4), +lo.toFixed(4)]) : null; };

// Ray casting em anel [[lon,lat],...] (GeoJSON).
export function pontoNoAnel(lon, lat, ring) {
  let dentro = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}
// poligono = [anelExterno, ...buracos]
export const pontoNoPoligono = (lon, lat, poly) => pontoNoAnel(lon, lat, poly[0]) && !poly.slice(1).some((h) => pontoNoAnel(lon, lat, h));
export function bbox(polys) { let a = 180, b = 90, c = -180, d = -90; for (const p of polys) for (const [x, y] of p[0]) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [a, b, c, d]; }
