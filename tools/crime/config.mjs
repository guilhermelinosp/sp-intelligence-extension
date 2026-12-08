// Constantes compartilhadas pelo pipeline e (via meta.json) pela extensão.
export const INI_ANO = 2026, NM = 12; // escopo: apenas 2026 (decisão do usuário, 2026-12-08); o fim real vem dos dados
export const GRADE = { passo: 0.005, lat0: -24.05, lon0: -47.1, latMax: -23.1, lonMax: -45.8 };
export const nx = () => Math.ceil((GRADE.lonMax - GRADE.lon0) / GRADE.passo);
export const ny = () => Math.ceil((GRADE.latMax - GRADE.lat0) / GRADE.passo);
