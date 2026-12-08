// Normalização de categorias: NATUREZA_APURADA / RUBRICA (SSP-SP) -> categoria interna.
// Folhas mutuamente exclusivas. Naturezas fora do escopo retornam null (contadas no relatório de qualidade).
const sem = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();

export function classificar(natureza, rubrica) {
  const n = sem(natureza), r = sem(rubrica);
  switch (n) {
    case 'ROUBO - OUTROS':
    case 'ROUBO A BANCO': return 'roubo_outros';
    case 'ROUBO DE VEICULO': return 'roubo_veiculo';
    case 'ROUBO DE CARGA': return 'roubo_carga';
    case 'FURTO - OUTROS': return 'furto_outros';
    case 'FURTO DE VEICULO': return 'furto_veiculo';
    case 'FURTO DE CARGA': return 'furto_carga';
    case 'HOMICIDIO DOLOSO':
    case 'HOMICIDIO DOLOSO POR ACIDENTE DE TRANSITO': return 'homicidio_doloso';
    case 'HOMICIDIO CULPOSO OUTROS':
    case 'HOMICIDIO CULPOSO POR ACIDENTE DE TRANSITO': return 'homicidio_culposo';
    case 'TENTATIVA DE HOMICIDIO': return 'tentativa_homicidio';
    case 'LATROCINIO': return 'latrocinio';
    case 'LESAO CORPORAL DOLOSA': return 'lesao_dolosa';
    case 'LESAO CORPORAL SEGUIDA DE MORTE': return 'lesao_seguida_morte';
    case 'ESTUPRO': return 'estupro';
    case 'ESTUPRO DE VULNERAVEL': return 'estupro_vulneravel';
    default: break;
  }
  if (r.startsWith('MORTE SUSPEITA')) return 'morte_suspeita';
  if (r.includes('INTERVENCAO POLICIAL')) return 'morte_intervencao_policial';
  return null;
}

// Definição das categorias (folhas) e grupos exibidos na interface.
export const FOLHAS = [
  ['roubo_outros', 'Roubo (exceto veículo e carga)', 'patrimonio'], ['roubo_carga', 'Roubo de carga', 'patrimonio'],
  ['roubo_veiculo', 'Roubo de veículo', 'patrimonio'], ['furto_outros', 'Furto (outros)', 'patrimonio'],
  ['furto_carga', 'Furto de carga', 'patrimonio'], ['furto_veiculo', 'Furto de veículo', 'patrimonio'],
  ['homicidio_doloso', 'Homicídio doloso', 'pessoa'], ['homicidio_culposo', 'Homicídio culposo', 'pessoa'],
  ['tentativa_homicidio', 'Tentativa de homicídio', 'pessoa'], ['latrocinio', 'Latrocínio', 'pessoa'],
  ['lesao_dolosa', 'Lesão corporal dolosa', 'pessoa'], ['lesao_seguida_morte', 'Lesão corporal seguida de morte', 'pessoa'],
  ['estupro', 'Estupro', 'pessoa'], ['estupro_vulneravel', 'Estupro de vulnerável', 'pessoa'],
  ['morte_suspeita', 'Morte suspeita', 'outras'], ['morte_intervencao_policial', 'Morte decorrente de intervenção policial', 'outras'],
];
export const GRUPOS = [
  ['roubos', 'Roubos', ['roubo_outros', 'roubo_carga']],
  ['furtos', 'Furtos', ['furto_outros', 'furto_carga']],
  ['roubo_veiculo', 'Roubo de veículos', ['roubo_veiculo']],
  ['furto_veiculo', 'Furto de veículos', ['furto_veiculo']],
  ['homicidios', 'Homicídios (dolosos)', ['homicidio_doloso']],
  ['latrocinios', 'Latrocínios', ['latrocinio']],
  ['lesao', 'Lesão corporal', ['lesao_dolosa', 'lesao_seguida_morte']],
  ['sexuais', 'Crimes sexuais', ['estupro', 'estupro_vulneravel']],
];
// Categorias cujas coordenadas são ocultadas pela fonte (nunca vão para a grade).
export const SEM_COORDENADA = new Set(['estupro', 'estupro_vulneravel']);
