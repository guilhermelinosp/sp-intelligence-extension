// Distritos municipais de São Paulo (GeoSampa, Prefeitura de SP). Cache em data/distritos.json.
import fs from 'node:fs';
import { simplificarAnel } from './geo.mjs';
const url = 'https://wfs.geosampa.prefeitura.sp.gov.br/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=geoportal:distrito_municipal&outputFormat=application/json&srsName=EPSG:4326';
const g = await (await fetch(url)).json();
const feats = g.features.map((f) => {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  return { cd: String(f.properties.cd_distrito_municipal), nome: f.properties.nm_distrito_municipal, areaKm2: f.properties.qt_area_quilometro,
    brutos: polys, // GeoJSON [lon,lat], usado no ponto-em-polígono do pipeline
    poligonos: polys.map((p) => p.map((r) => simplificarAnel(r, 0.0003)).filter(Boolean)).filter((p) => p.length) };
});
fs.writeFileSync(new URL('./data/distritos.json', import.meta.url), JSON.stringify({ fetchedAt: new Date().toISOString(), fonte: url, features: feats }));
console.log('distritos', feats.length);
