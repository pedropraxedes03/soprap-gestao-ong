import { formatCpf, formatPhone, isValidCpf, stripDigits } from './cpf.ts';
import type {
  ActivityEvent,
  Animal,
  AnimalComVoluntario,
  AnimalFilterPreset,
  CategoryBreakdown,
  CreateAnimalInput,
  CreateMantimentoInput,
  CreateVoluntarioInput,
  DashboardSummary,
  Mantimento,
  MantimentoCategoria,
  MantimentoComVoluntario,
  Voluntario,
  VoluntarioComMetricas,
} from './types.ts';

export type DomainErrorCode =
  | 'INVALID_CPF'
  | 'DUPLICATE_CPF'
  | 'INVALID_NAME'
  | 'INVALID_PHONE'
  | 'INVALID_CAPACITY'
  | 'VOLUNTEER_NOT_FOUND'
  | 'VOLUNTEER_INACTIVE'
  | 'VOLUNTEER_AT_CAPACITY'
  | 'VOLUNTEER_HAS_RECORDS'
  | 'ANIMAL_NOT_FOUND'
  | 'ALREADY_ADOPTED'
  | 'INVALID_ANIMAL_DATA'
  | 'INVALID_SUPPLY_DATA';

export class DomainError extends Error {
  public readonly code: DomainErrorCode;
  public readonly status: number;

  constructor(code: DomainErrorCode, message: string, status = 400) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.status = status;
  }
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Operações fiéis aos Diagramas UML originais da ONG SOPRAP
// ---------------------------------------------------------------------------

/** Operação UML: `listar_cachorros()` */
export function listarCachorros<T extends Pick<Animal, 'tipo'>>(animais: T[]): T[] {
  return animais.filter((a) => a.tipo === 'cachorro');
}

/** Operação UML: `listar_gatos()` */
export function listarGatos<T extends Pick<Animal, 'tipo'>>(animais: T[]): T[] {
  return animais.filter((a) => a.tipo === 'gato');
}

/** Operação UML: `foi_adotado(animal)` */
export function foiAdotado(animal: Pick<Animal, 'adotado'>): boolean {
  return Boolean(animal.adotado);
}

/** Filtragem combinada de animais para listagem e pesquisa */
export function filterAnimais<T extends AnimalComVoluntario>(
  animais: T[],
  preset: AnimalFilterPreset = 'todos',
  search = '',
  voluntarioId?: number
): T[] {
  let result = animais;

  if (preset === 'cachorros') {
    result = listarCachorros(result);
  } else if (preset === 'gatos') {
    result = listarGatos(result);
  } else if (preset === 'disponiveis') {
    result = result.filter((a) => !foiAdotado(a));
  } else if (preset === 'adotados') {
    result = result.filter((a) => foiAdotado(a));
  } else if (preset === 'nao_castrados') {
    result = result.filter((a) => !a.castrado && !a.adotado);
  }

  if (voluntarioId && voluntarioId > 0) {
    result = result.filter((a) => a.voluntario_id === voluntarioId);
  }

  const normalizedQuery = search.trim().toLowerCase();
  if (normalizedQuery) {
    result = result.filter(
      (a) =>
        a.nome.toLowerCase().includes(normalizedQuery) ||
        a.raca.toLowerCase().includes(normalizedQuery) ||
        a.local_resgate.toLowerCase().includes(normalizedQuery) ||
        a.voluntario_nome.toLowerCase().includes(normalizedQuery) ||
        a.voluntario_bairro.toLowerCase().includes(normalizedQuery)
    );
  }

  return result;
}

// ---------------------------------------------------------------------------
// Regras de Validação de Domínio
// ---------------------------------------------------------------------------

export function validateNewVoluntario(
  input: CreateVoluntarioInput,
  existingVoluntarios: Voluntario[]
): Omit<Voluntario, 'id' | 'criado_em'> {
  const nome = input.nome.trim();
  if (nome.length < 3) {
    throw new DomainError('INVALID_NAME', 'Informe o nome completo do voluntário (mínimo 3 caracteres).');
  }

  if (!isValidCpf(input.cpf)) {
    throw new DomainError('INVALID_CPF', 'CPF inválido pelos dígitos verificadores (Módulo-11).');
  }
  const normalizedCpf = formatCpf(input.cpf);

  const duplicate = existingVoluntarios.some(
    (v) => stripDigits(v.cpf) === stripDigits(normalizedCpf)
  );
  if (duplicate) {
    throw new DomainError('DUPLICATE_CPF', 'Já existe um voluntário cadastrado com este CPF.', 409);
  }

  const phoneDigits = stripDigits(input.telefone);
  if (phoneDigits.length < 10 || phoneDigits.length > 11) {
    throw new DomainError('INVALID_PHONE', 'Informe um telefone válido com DDD (10 ou 11 dígitos).');
  }

  const bairro = input.bairro.trim();
  if (bairro.length < 2) {
    throw new DomainError('INVALID_NAME', 'Informe o bairro do lar temporário.');
  }

  const capacidade = Number(input.capacidade_animais);
  if (!Number.isInteger(capacidade) || capacidade < 1 || capacidade > 50) {
    throw new DomainError(
      'INVALID_CAPACITY',
      'A capacidade do lar temporário deve ser um inteiro entre 1 e 50 animais.'
    );
  }

  return {
    nome,
    cpf: normalizedCpf,
    telefone: formatPhone(input.telefone),
    bairro,
    capacidade_animais: capacidade,
    ativo: input.ativo !== undefined ? Boolean(input.ativo) : true,
  };
}

export function validateNewAnimal(
  input: CreateAnimalInput,
  voluntarios: Voluntario[],
  existingAnimais: Animal[]
): Omit<Animal, 'id' | 'criado_em'> {
  const nome = input.nome.trim();
  if (nome.length < 2) {
    throw new DomainError('INVALID_ANIMAL_DATA', 'Informe o nome do animal resgatado.');
  }

  if (input.tipo !== 'cachorro' && input.tipo !== 'gato') {
    throw new DomainError('INVALID_ANIMAL_DATA', "O tipo do animal deve ser 'cachorro' ou 'gato'.");
  }

  const idadeMeses = Number(input.idade_meses);
  if (!Number.isInteger(idadeMeses) || idadeMeses < 0 || idadeMeses > 360) {
    throw new DomainError('INVALID_ANIMAL_DATA', 'Idade em meses deve estar entre 0 e 360.');
  }

  const localResgate = input.local_resgate.trim();
  if (localResgate.length < 3) {
    throw new DomainError('INVALID_ANIMAL_DATA', 'Informe o local de resgate do animal.');
  }

  const voluntario = voluntarios.find((v) => v.id === Number(input.voluntario_id));
  if (!voluntario) {
    throw new DomainError('VOLUNTEER_NOT_FOUND', 'Voluntário responsável não encontrado.', 404);
  }

  const adotado = Boolean(input.adotado);
  if (!adotado) {
    if (!voluntario.ativo) {
      throw new DomainError(
        'VOLUNTEER_INACTIVE',
        `O lar temporário de ${voluntario.nome} está inativo no momento.`
      );
    }

    const abrigadosAtuais = existingAnimais.filter(
      (a) => a.voluntario_id === voluntario.id && !a.adotado
    ).length;

    if (abrigadosAtuais >= voluntario.capacidade_animais) {
      throw new DomainError(
        'VOLUNTEER_AT_CAPACITY',
        `Capacidade máxima atingida no lar de ${voluntario.nome} (${abrigadosAtuais}/${voluntario.capacidade_animais} vagas ocupadas).`,
        409
      );
    }
  }

  const raca = input.raca.trim() || 'SRD (Sem Raça Definida)';
  const dataAdocao = adotado ? input.data_adocao || todayIsoDate() : null;

  return {
    nome,
    tipo: input.tipo,
    raca,
    idade_meses: idadeMeses,
    castrado: Boolean(input.castrado),
    adotado,
    data_adocao: dataAdocao,
    local_resgate: localResgate,
    observacoes: (input.observacoes || '').trim(),
    voluntario_id: voluntario.id,
  };
}

export function validateNewMantimento(
  input: CreateMantimentoInput,
  voluntarios: Voluntario[]
): Omit<Mantimento, 'id' | 'criado_em'> {
  const descricao = input.descricao.trim();
  if (descricao.length < 3) {
    throw new DomainError('INVALID_SUPPLY_DATA', 'Informe a descrição do mantimento entregue.');
  }

  const allowedCategories: MantimentoCategoria[] = ['Ração', 'Medicamento', 'Higiene', 'Outros'];
  if (!allowedCategories.includes(input.categoria)) {
    throw new DomainError('INVALID_SUPPLY_DATA', 'Categoria de mantimento inválida.');
  }

  const quantidade = Number(input.quantidade);
  if (!Number.isFinite(quantidade) || quantidade <= 0) {
    throw new DomainError('INVALID_SUPPLY_DATA', 'A quantidade deve ser maior que zero.');
  }

  const precoUnitario = Number(input.preco_unitario);
  if (!Number.isFinite(precoUnitario) || precoUnitario < 0) {
    throw new DomainError('INVALID_SUPPLY_DATA', 'O preço unitário não pode ser negativo.');
  }

  const voluntario = voluntarios.find((v) => v.id === Number(input.voluntario_id));
  if (!voluntario) {
    throw new DomainError('VOLUNTEER_NOT_FOUND', 'Voluntário destinatário não encontrado.', 404);
  }

  const dataEntrega = (input.data_entrega || todayIsoDate()).slice(0, 10);

  return {
    descricao,
    categoria: input.categoria,
    quantidade: roundCurrency(quantidade),
    preco_unitario: roundCurrency(precoUnitario),
    valor_total: roundCurrency(quantidade * precoUnitario),
    data_entrega: dataEntrega,
    voluntario_id: voluntario.id,
  };
}

// ---------------------------------------------------------------------------
// Projeções e Cálculo de Indicadores (KPIs & Analytics)
// ---------------------------------------------------------------------------

export function enrichAnimais(
  animais: Animal[],
  voluntarios: Voluntario[]
): AnimalComVoluntario[] {
  const volMap = new Map(voluntarios.map((v) => [v.id, v]));
  return [...animais]
    .sort((a, b) => Number(a.adotado) - Number(b.adotado) || b.id - a.id)
    .map((animal) => {
      const vol = volMap.get(animal.voluntario_id);
      return {
        ...animal,
        voluntario_nome: vol?.nome ?? 'Não atribuído',
        voluntario_bairro: vol?.bairro ?? '-',
        voluntario_telefone: vol?.telefone ?? '-',
      };
    });
}

export function enrichMantimentos(
  mantimentos: Mantimento[],
  voluntarios: Voluntario[]
): MantimentoComVoluntario[] {
  const volMap = new Map(voluntarios.map((v) => [v.id, v]));
  return [...mantimentos]
    .sort((a, b) => b.data_entrega.localeCompare(a.data_entrega) || b.id - a.id)
    .map((m) => {
      const vol = volMap.get(m.voluntario_id);
      return {
        ...m,
        voluntario_nome: vol?.nome ?? 'Não atribuído',
        voluntario_bairro: vol?.bairro ?? '-',
      };
    });
}

export function computeVoluntariosComMetricas(
  voluntarios: Voluntario[],
  animais: Animal[],
  mantimentos: Mantimento[]
): VoluntarioComMetricas[] {
  return voluntarios.map((v) => {
    const doVoluntario = animais.filter((a) => a.voluntario_id === v.id);
    const abrigados = doVoluntario.filter((a) => !a.adotado).length;
    const adotados = doVoluntario.filter((a) => a.adotado).length;
    const vagas = Math.max(0, v.capacidade_animais - abrigados);
    const ocupacaoPct =
      v.capacidade_animais > 0
        ? Math.round((abrigados / v.capacidade_animais) * 1000) / 10
        : 0;

    const entregas = mantimentos.filter((m) => m.voluntario_id === v.id);
    const totalMantimentos = roundCurrency(
      entregas.reduce((acc, item) => acc + Number(item.valor_total), 0)
    );

    return {
      ...v,
      animais_abrigados: abrigados,
      vagas_disponiveis: vagas,
      taxa_ocupacao_pct: ocupacaoPct,
      historico_adotados: adotados,
      total_mantimentos_brl: totalMantimentos,
      qtd_entregas_mantimentos: entregas.length,
    };
  });
}

export function computeDashboardSummary(
  voluntarios: Voluntario[],
  animais: Animal[],
  mantimentos: Mantimento[]
): DashboardSummary {
  const totalAnimais = animais.length;
  const adotados = animais.filter((a) => a.adotado);
  const disponiveis = animais.filter((a) => !a.adotado);
  const cachorros = listarCachorros(animais);
  const gatos = listarGatos(animais);
  const castrados = animais.filter((a) => a.castrado);
  const filaCastracao = disponiveis.filter((a) => !a.castrado);

  const taxaCastracao =
    totalAnimais > 0 ? Math.round((castrados.length / totalAnimais) * 1000) / 10 : 0;
  const taxaAdocao =
    totalAnimais > 0 ? Math.round((adotados.length / totalAnimais) * 1000) / 10 : 0;

  const ocupacaoVoluntarios = computeVoluntariosComMetricas(voluntarios, animais, mantimentos);
  const ativos = ocupacaoVoluntarios.filter((v) => v.ativo);
  const capacidadeRede = ativos.reduce((acc, v) => acc + v.capacidade_animais, 0);
  const abrigadosEmAtivos = ativos.reduce((acc, v) => acc + v.animais_abrigados, 0);
  const vagasRede = Math.max(0, capacidadeRede - abrigadosEmAtivos);
  const taxaOcupacaoRede =
    capacidadeRede > 0 ? Math.round((abrigadosEmAtivos / capacidadeRede) * 1000) / 10 : 0;

  const totalMantimentosBrl = roundCurrency(
    mantimentos.reduce((acc, m) => acc + Number(m.valor_total), 0)
  );
  const custoMedioPorAnimalAtivo =
    disponiveis.length > 0 ? roundCurrency(totalMantimentosBrl / disponiveis.length) : 0;

  const categories: MantimentoCategoria[] = ['Ração', 'Medicamento', 'Higiene', 'Outros'];
  const mantimentosPorCategoria: CategoryBreakdown[] = categories.map((cat) => {
    const items = mantimentos.filter((m) => m.categoria === cat);
    const sum = roundCurrency(items.reduce((acc, m) => acc + Number(m.valor_total), 0));
    const pct =
      totalMantimentosBrl > 0 ? Math.round((sum / totalMantimentosBrl) * 1000) / 10 : 0;
    return {
      categoria: cat,
      total_brl: sum,
      itens: items.length,
      percentual: pct,
    };
  });

  const volMap = new Map(voluntarios.map((v) => [v.id, v]));
  const events: ActivityEvent[] = [];

  for (const a of animais) {
    const vol = volMap.get(a.voluntario_id);
    const speciesPt = a.tipo === 'cachorro' ? 'Cachorro' : 'Gato';
    const speciesEn = a.tipo === 'cachorro' ? 'Dog' : 'Cat';
    events.push({
      id: `rescue-${a.id}`,
      kind: 'resgate',
      date: a.criado_em.slice(0, 10),
      titlePt: `Resgate registrado: ${a.nome} (${speciesPt})`,
      titleEn: `Rescue logged: ${a.nome} (${speciesEn})`,
      subtitlePt: `${a.local_resgate} • Lar: ${vol?.nome ?? '-'}`,
      subtitleEn: `${a.local_resgate} • Foster: ${vol?.nome ?? '-'}`,
    });

    if (a.adotado && a.data_adocao) {
      events.push({
        id: `adoption-${a.id}`,
        kind: 'adocao',
        date: a.data_adocao,
        titlePt: `${a.nome} ganhou uma família definitiva!`,
        titleEn: `${a.nome} found a forever home!`,
        subtitlePt: `Estava acolhido por ${vol?.nome ?? '-'} (${vol?.bairro ?? '-'})`,
        subtitleEn: `Previously fostered by ${vol?.nome ?? '-'} (${vol?.bairro ?? '-'})`,
      });
    }
  }

  for (const m of mantimentos) {
    const vol = volMap.get(m.voluntario_id);
    events.push({
      id: `supply-${m.id}`,
      kind: 'mantimento',
      date: m.data_entrega,
      titlePt: `Entrega: ${m.descricao}`,
      titleEn: `Supply delivered: ${m.descricao}`,
      subtitlePt: `${m.categoria} • Destino: ${vol?.nome ?? '-'} (${vol?.bairro ?? '-'})`,
      subtitleEn: `${m.categoria} • Foster: ${vol?.nome ?? '-'} (${vol?.bairro ?? '-'})`,
      amountBrl: m.valor_total,
    });
  }

  events.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

  return {
    total_animais: totalAnimais,
    animais_disponiveis: disponiveis.length,
    animais_adotados: adotados.length,
    total_cachorros: cachorros.length,
    cachorros_disponiveis: cachorros.filter((a) => !a.adotado).length,
    total_gatos: gatos.length,
    gatos_disponiveis: gatos.filter((a) => !a.adotado).length,
    total_castrados: castrados.length,
    fila_castracao: filaCastracao.length,
    taxa_castracao_pct: taxaCastracao,
    taxa_adocao_pct: taxaAdocao,
    voluntarios_ativos: ativos.length,
    capacidade_total_rede: capacidadeRede,
    vagas_disponiveis_rede: vagasRede,
    taxa_ocupacao_rede_pct: taxaOcupacaoRede,
    total_mantimentos_brl: totalMantimentosBrl,
    total_entregas_mantimentos: mantimentos.length,
    custo_medio_por_animal_ativo_brl: custoMedioPorAnimalAtivo,
    mantimentos_por_categoria: mantimentosPorCategoria,
    ocupacao_voluntarios: ocupacaoVoluntarios,
    atividades_recentes: events.slice(0, 8),
  };
}
