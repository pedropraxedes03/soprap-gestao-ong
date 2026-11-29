export type AnimalTipo = 'cachorro' | 'gato';

export type MantimentoCategoria = 'Ração' | 'Medicamento' | 'Higiene' | 'Outros';

export type AnimalFilterPreset =
  | 'todos'
  | 'cachorros'
  | 'gatos'
  | 'disponiveis'
  | 'adotados'
  | 'nao_castrados';

export interface Voluntario {
  id: number;
  nome: string;
  cpf: string; // Formatted 000.000.000-00
  telefone: string;
  bairro: string;
  capacidade_animais: number;
  ativo: boolean;
  criado_em: string; // ISO 8601 timestamp
}

export interface VoluntarioComMetricas extends Voluntario {
  animais_abrigados: number;
  vagas_disponiveis: number;
  taxa_ocupacao_pct: number;
  historico_adotados: number;
  total_mantimentos_brl: number;
  qtd_entregas_mantimentos: number;
}

export interface Animal {
  id: number;
  nome: string;
  tipo: AnimalTipo;
  raca: string;
  idade_meses: number;
  castrado: boolean;
  adotado: boolean;
  data_adocao: string | null; // YYYY-MM-DD or null
  local_resgate: string;
  observacoes: string;
  voluntario_id: number;
  criado_em: string;
}

export interface AnimalComVoluntario extends Animal {
  voluntario_nome: string;
  voluntario_bairro: string;
  voluntario_telefone: string;
}

export interface Mantimento {
  id: number;
  descricao: string;
  categoria: MantimentoCategoria;
  quantidade: number;
  preco_unitario: number;
  valor_total: number;
  data_entrega: string; // YYYY-MM-DD
  voluntario_id: number;
  criado_em?: string;
}

export interface MantimentoComVoluntario extends Mantimento {
  voluntario_nome: string;
  voluntario_bairro: string;
}

export interface CreateVoluntarioInput {
  nome: string;
  cpf: string;
  telefone: string;
  bairro: string;
  capacidade_animais: number;
  ativo?: boolean;
}

export interface CreateAnimalInput {
  nome: string;
  tipo: AnimalTipo;
  raca: string;
  idade_meses: number;
  castrado: boolean;
  adotado?: boolean;
  data_adocao?: string | null;
  local_resgate: string;
  observacoes?: string;
  voluntario_id: number;
}

export interface CreateMantimentoInput {
  descricao: string;
  categoria: MantimentoCategoria;
  quantidade: number;
  preco_unitario: number;
  data_entrega: string;
  voluntario_id: number;
}

export interface ActivityEvent {
  id: string;
  kind: 'resgate' | 'adocao' | 'mantimento';
  date: string;
  titlePt: string;
  titleEn: string;
  subtitlePt: string;
  subtitleEn: string;
  amountBrl?: number;
}

export interface CategoryBreakdown {
  categoria: MantimentoCategoria;
  total_brl: number;
  itens: number;
  percentual: number;
}

export interface DashboardSummary {
  total_animais: number;
  animais_disponiveis: number;
  animais_adotados: number;
  total_cachorros: number;
  cachorros_disponiveis: number;
  total_gatos: number;
  gatos_disponiveis: number;
  total_castrados: number;
  fila_castracao: number;
  taxa_castracao_pct: number;
  taxa_adocao_pct: number;
  voluntarios_ativos: number;
  capacidade_total_rede: number;
  vagas_disponiveis_rede: number;
  taxa_ocupacao_rede_pct: number;
  total_mantimentos_brl: number;
  total_entregas_mantimentos: number;
  custo_medio_por_animal_ativo_brl: number;
  mantimentos_por_categoria: CategoryBreakdown[];
  ocupacao_voluntarios: VoluntarioComMetricas[];
  atividades_recentes: ActivityEvent[];
}

export interface SoprapSnapshot {
  voluntarios: Voluntario[];
  animais: Animal[];
  mantimentos: Mantimento[];
}
