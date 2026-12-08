// Serial de data do Excel (sistema 1900) -> índice de mês. Valida antes de usar: nunca devolve índice inválido.
// 36526 = 2000-01-01 e 73050 = 2099-12-31: fora disso o valor não é uma data de ocorrência plausível.
export const SERIAL_MIN = 36526, SERIAL_MAX = 73050;
const EPOCA = Date.UTC(1899, 11, 30);

// Retorna { ok: true, mes } (meses desde janeiro de iniAno; pode ser negativo ou >= janela) ou { ok: false, motivo }.
// motivo: 'ausente' | 'nao_numerico' | 'fora_do_intervalo'. A parte fracionária (hora) é descartada.
export function serialParaMes(valor, iniAno) {
  if (valor == null || valor === '' || valor === 'NULL') return { ok: false, motivo: 'ausente' };
  const n = typeof valor === 'number' ? valor : Number(String(valor).trim());
  if (!Number.isFinite(n)) return { ok: false, motivo: 'nao_numerico' };
  const dia = Math.floor(n);
  if (dia < SERIAL_MIN || dia > SERIAL_MAX) return { ok: false, motivo: 'fora_do_intervalo' };
  const d = new Date(EPOCA + dia * 86400000);
  return { ok: true, mes: (d.getUTCFullYear() - iniAno) * 12 + d.getUTCMonth() };
}
