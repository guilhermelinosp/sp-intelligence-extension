import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync('raw.json','utf8'));
const nodes = new Map(), rels = [];
for (const e of d.elements) { if (e.type==='node') nodes.set(e.id,e); else if (e.type==='relation') rels.push(e); }
const stations = new Map();
const lines = {};
for (const r of rels) {
  const t = r.tags||{};
  if (!/^(subway|train|light_rail|monorail)$/.test(t.route)) continue;
  const color = t.colour || t.color || '#555';
  const lineName = t.ref ? `${t.network||''} ${t.ref}`.trim() : (t.name||'');
  for (const m of r.members||[]) {
    if (m.type!=='node' || !/^stop|platform/.test(m.role)) continue;
    const n = nodes.get(m.ref); if (!n) continue;
    const nm = (n.tags&&n.tags.name)||''; if (!nm) continue;
    const key = nm.toLowerCase().replace(/^estação\s+/,'')+'|'+t.network;
    let s = stations.get(key);
    if (!s) { s = {n:nm.replace(/^Esta[cç][aã]o\s+/i,''), la:n.lat, lo:n.lon, net:t.network||'', c:color, l:new Set(), cnt:0}; stations.set(key,s); }
    s.la = (s.la*s.cnt+n.lat)/(s.cnt+1); s.lo=(s.lo*s.cnt+n.lon)/(s.cnt+1); s.cnt++;
    s.l.add(t.ref||t.name||'');
  }
  lines[t.network+'|'+(t.ref||t.name)] = color;
}
const out = [...stations.values()].map(s=>({n:s.n,la:+s.la.toFixed(6),lo:+s.lo.toFixed(6),net:s.net,c:s.c,l:[...s.l].filter(Boolean).join(', ')}));
console.log('relations', rels.length, 'stations', out.length);
console.log([...new Set(out.map(s=>s.net))]);
console.log(Object.entries(lines).slice(0,40));
fs.writeFileSync('stations.json', JSON.stringify(out));
