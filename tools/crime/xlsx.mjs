// Leitor XLSX em streaming, sem dependências (usa `unzip -p`). Suporta shared strings, números e inlineStr.
import { spawn } from 'node:child_process';

const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" };
const dec = (s) => (s.indexOf('&') < 0 ? s : s.replace(/&(amp|lt|gt|quot|apos);|&#(\d+);|&#x([0-9a-fA-F]+);/g, (m, n, d, h) => (d ? String.fromCodePoint(+d) : h ? String.fromCodePoint(parseInt(h, 16)) : ENT[m])));

// Lê uma parte do .xlsx via `unzip -p`. Falha com mensagem clara se o unzip não existir, o arquivo não for zip ou faltar a parte.
async function* stream(file, inner) {
  const p = spawn('unzip', ['-p', file, inner], { stdio: ['ignore', 'pipe', 'pipe'] });
  let err = '';
  p.stderr.on('data', (d) => { err += d; });
  const fim = new Promise((res, rej) => { p.on('error', (e) => rej(new Error('não foi possível executar o unzip: ' + e.message))); p.on('close', res); });
  fim.catch(() => {});
  p.stdout.setEncoding('utf8');
  for await (const chunk of p.stdout) yield chunk;
  const code = await fim;
  if (code !== 0) throw new Error(`unzip falhou (código ${code}) ao ler ${inner} de ${file}: ${err.trim().slice(0, 200) || 'arquivo inválido ou parte ausente'}`);
}

export async function carregarStrings(file) {
  const out = [];
  let buf = '';
  for await (const chunk of stream(file, 'xl/sharedStrings.xml')) {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('</si>')) >= 0) {
      const si = buf.slice(0, i);
      buf = buf.slice(i + 5);
      const k = si.indexOf('<si>');
      if (k < 0) continue;
      let txt = '';
      const re = /<t[^>]*>([^<]*)<\/t>/g; let m;
      while ((m = re.exec(si.slice(k)))) txt += m[1];
      out.push(dec(txt));
    }
  }
  return out;
}

const colIdx = (ref) => { let n = 0; for (let i = 0; i < ref.length; i++) { const c = ref.charCodeAt(i); if (c < 65) break; n = n * 26 + (c - 64); } return n - 1; };

// Chama cb(linhaComoArray, numeroDaLinha) para cada <row>.
export async function lerLinhas(file, sheet, strings, cb) {
  let buf = '', seq = 0;
  const cellRe = /<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>(.*?)<\/c>)/g;
  for await (const chunk of stream(file, `xl/worksheets/${sheet}.xml`)) {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('</row>')) >= 0) {
      const row = buf.slice(0, i);
      buf = buf.slice(i + 6);
      const ini = /<row[ >]/.exec(row);
      if (!ini) continue;
      const k = ini.index;
      const mr = / r="(\d+)"/.exec(row.slice(k, k + 80)); // r é opcional na especificação: sem ele, numera em sequência
      const rn = mr ? +mr[1] : ++seq;
      seq = rn;
      const arr = [];
      cellRe.lastIndex = 0; let m;
      const body = row.slice(k);
      while ((m = cellRe.exec(body))) {
        const attrs = m[2] || '', inner = m[3];
        if (inner == null) continue;
        const t = /t="(\w+)"/.exec(attrs);
        let v;
        if (t && t[1] === 'inlineStr') { const mm = /<t[^>]*>([^<]*)<\/t>/.exec(inner); v = mm ? dec(mm[1]) : ''; }
        else { const mm = /<v>([^<]*)<\/v>/.exec(inner); if (!mm) continue; v = t && t[1] === 's' ? strings[+mm[1]] : t && (t[1] === 'str') ? dec(mm[1]) : mm[1]; }
        arr[colIdx(m[1])] = v;
      }
      await cb(arr, rn);
    }
  }
  if (/<row[ >]/.test(buf)) throw new Error(`planilha ${sheet}: XML truncado ou malformado (linha sem fechamento)`);
}
