import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createSoprapServer } from '../server/app.ts';
import { SqliteSoprapRepository } from '../server/sqliteRepo.ts';
import { formatCpf, formatPhone, generateValidCpf, isValidCpf } from '../src/domain/cpf.ts';
import {
  computeDashboardSummary,
  DomainError,
  enrichAnimais,
  filterAnimais,
  foiAdotado,
  listarCachorros,
  listarGatos,
  validateNewAnimal,
  validateNewMantimento,
  validateNewVoluntario,
} from '../src/domain/rules.ts';
import { createApucaranaSeedSnapshot } from '../src/domain/seedData.ts';
import type { Animal } from '../src/domain/types.ts';

describe('Validação e Formatação de CPF (Módulo-11)', () => {
  it('aceita todos os CPFs do seed de Apucarana e CPFs gerados dinamicamente', () => {
    const seed = createApucaranaSeedSnapshot();
    for (const v of seed.voluntarios) {
      expect(isValidCpf(v.cpf)).toBe(true);
    }
    for (let i = 0; i < 10; i++) {
      const generated = generateValidCpf();
      expect(generated).toMatch(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/);
      expect(isValidCpf(generated)).toBe(true);
    }
  });

  it('rejeita CPFs com dígitos repetidos, tamanho incorreto ou dígito verificador inválido', () => {
    expect(isValidCpf('000.000.000-00')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCpf('99999999999')).toBe(false);
    expect(isValidCpf('123.456.789-00')).toBe(false); // DV correto seria 09
    expect(isValidCpf('123.456')).toBe(false);
  });

  it('formata CPF e telefone progressivamente', () => {
    expect(formatCpf('08451236960')).toBe('084.512.369-60');
    expect(formatPhone('43999124810')).toBe('(43) 99912-4810');
  });
});

describe('Operações UML e Regras de Domínio da ONG SOPRAP', () => {
  it('executa listar_cachorros, listar_gatos e foi_adotado fielmente ao modelo UML', () => {
    const seed = createApucaranaSeedSnapshot();
    const dogs = listarCachorros(seed.animais);
    const cats = listarGatos(seed.animais);

    expect(dogs.length + cats.length).toBe(seed.animais.length);
    expect(dogs.every((d) => d.tipo === 'cachorro')).toBe(true);
    expect(cats.every((c) => c.tipo === 'gato')).toBe(true);

    const thor = seed.animais.find((a) => a.nome === 'Thor')!;
    const pacoca = seed.animais.find((a) => a.nome === 'Paçoca')!;
    expect(foiAdotado(thor)).toBe(true);
    expect(foiAdotado(pacoca)).toBe(false);
  });

  it('filtra animais por preset (disponíveis, não castrados) e termo de busca', () => {
    const seed = createApucaranaSeedSnapshot();
    const enriched = enrichAnimais(seed.animais, seed.voluntarios);

    const naoCastrados = filterAnimais(enriched, 'nao_castrados');
    expect(naoCastrados.length).toBeGreaterThan(0);
    expect(naoCastrados.every((a) => !a.castrado && !a.adotado)).toBe(true);

    const unesparSearch = filterAnimais(enriched, 'todos', 'unespar');
    expect(unesparSearch).toHaveLength(1);
    expect(unesparSearch[0].nome).toBe('Mingau');
  });

  it('impede duplicidade de CPF entre voluntários', () => {
    const seed = createApucaranaSeedSnapshot();
    expect(() =>
      validateNewVoluntario(
        {
          nome: 'Outro Voluntário',
          cpf: seed.voluntarios[0].cpf,
          telefone: '(43) 99999-1111',
          bairro: 'Centro',
          capacidade_animais: 3,
        },
        seed.voluntarios
      )
    ).toThrowError(DomainError);
  });

  it('respeita o limite de capacidade do lar temporário e libera vaga após adoção', () => {
    const vol = {
      id: 99,
      nome: 'Lar Compacto',
      cpf: generateValidCpf(),
      telefone: '(43) 98888-7777',
      bairro: 'Centro',
      capacidade_animais: 1,
      ativo: true,
      criado_em: '2025-03-01T00:00:00.000Z',
    };

    const existing: Animal[] = [
      {
        id: 1,
        nome: 'Rex',
        tipo: 'cachorro',
        raca: 'SRD',
        idade_meses: 12,
        castrado: true,
        adotado: false,
        data_adocao: null,
        local_resgate: 'Centro',
        observacoes: '',
        voluntario_id: 99,
        criado_em: '2025-03-02T00:00:00.000Z',
      },
    ];

    // Deve rejeitar pois 1/1 vaga está ocupada por animal não adotado
    expect(() =>
      validateNewAnimal(
        {
          nome: 'Luna',
          tipo: 'gato',
          raca: 'SRD',
          idade_meses: 6,
          castrado: false,
          local_resgate: 'Barra Funda',
          voluntario_id: 99,
        },
        [vol],
        existing
      )
    ).toThrow(/Capacidade máxima atingida/);

    // Quando Rex é adotado, a vaga volta a ficar disponível!
    existing[0].adotado = true;
    existing[0].data_adocao = '2025-03-10';

    const accepted = validateNewAnimal(
      {
        nome: 'Luna',
        tipo: 'gato',
        raca: 'SRD',
        idade_meses: 6,
        castrado: false,
        local_resgate: 'Barra Funda',
        voluntario_id: 99,
      },
      [vol],
      existing
    );
    expect(accepted.nome).toBe('Luna');
    expect(accepted.adotado).toBe(false);
  });

  it('calcula valor_total de mantimentos e KPIs do dashboard com precisão', () => {
    const seed = createApucaranaSeedSnapshot();
    const m = validateNewMantimento(
      {
        descricao: 'Ração Super Premium 15kg',
        categoria: 'Ração',
        quantidade: 3,
        preco_unitario: 149.95,
        data_entrega: '2025-03-15',
        voluntario_id: 1,
      },
      seed.voluntarios
    );
    expect(m.valor_total).toBe(449.85);

    const kpis = computeDashboardSummary(
      seed.voluntarios,
      seed.animais,
      seed.mantimentos
    );
    expect(kpis.total_animais).toBe(13);
    expect(kpis.animais_adotados).toBe(3);
    expect(kpis.animais_disponiveis).toBe(10);
    expect(kpis.voluntarios_ativos).toBe(6);
    expect(kpis.total_mantimentos_brl).toBeGreaterThan(1800);
  });
});

describe('Integração Full-Stack: API REST + Repositório Relacional node:sqlite', () => {
  let repo: SqliteSoprapRepository | null = null;

  afterEach(() => {
    repo?.close();
    repo = null;
  });

  it('serve endpoints REST completos sobre banco SQLite em memória', async () => {
    repo = new SqliteSoprapRepository(':memory:');
    const server = createSoprapServer(repo);

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}`;

    try {
      // 1. Health check
      const healthRes = await fetch(`${base}/api/health`);
      expect(healthRes.status).toBe(200);
      const health = (await healthRes.json()) as { status: string; engine: string };
      expect(health.status).toBe('ok');
      expect(health.engine).toBe('node:sqlite');

      // 2. Cadastrar novo voluntário
      const newCpf = generateValidCpf();
      const volRes = await fetch(`${base}/api/volunteers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: 'Beatriz Oliveira Prado',
          cpf: newCpf,
          telefone: '(43) 99123-4567',
          bairro: 'Vila São Carlos',
          capacidade_animais: 2,
        }),
      });
      expect(volRes.status).toBe(201);
      const createdVol = (await volRes.json()) as { id: number; cpf: string };
      expect(createdVol.cpf).toBe(newCpf);

      // 3. Registrar resgate vinculado ao novo voluntário
      const animalRes = await fetch(`${base}/api/animals`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: 'Tobias',
          tipo: 'cachorro',
          raca: 'SRD',
          idade_meses: 9,
          castrado: false,
          local_resgate: 'Parque Jaboti',
          voluntario_id: createdVol.id,
        }),
      });
      expect(animalRes.status).toBe(201);
      const tobias = (await animalRes.json()) as {
        id: number;
        castrado: boolean;
        adotado: boolean;
      };
      expect(tobias.castrado).toBe(false);
      expect(tobias.adotado).toBe(false);

      // 4. Marcar castração e registrar adoção
      const neuterRes = await fetch(`${base}/api/animals/${tobias.id}/neuter`, {
        method: 'POST',
      });
      expect(neuterRes.status).toBe(200);
      expect(((await neuterRes.json()) as { castrado: boolean }).castrado).toBe(true);

      const adoptRes = await fetch(`${base}/api/animals/${tobias.id}/adopt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data_adocao: '2025-03-20' }),
      });
      expect(adoptRes.status).toBe(200);
      const adoptedTobias = (await adoptRes.json()) as {
        adotado: boolean;
        data_adocao: string;
      };
      expect(adoptedTobias.adotado).toBe(true);
      expect(adoptedTobias.data_adocao).toBe('2025-03-20');

      // 5. Registrar entrega de mantimento e verificar dashboard
      const supRes = await fetch(`${base}/api/supplies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          descricao: 'Ração Filhotes 10kg',
          categoria: 'Ração',
          quantidade: 2,
          preco_unitario: 110.5,
          data_entrega: '2025-03-21',
          voluntario_id: createdVol.id,
        }),
      });
      expect(supRes.status).toBe(201);
      const supply = (await supRes.json()) as { valor_total: number };
      expect(supply.valor_total).toBe(221);

      const dashRes = await fetch(`${base}/api/dashboard`);
      const dash = (await dashRes.json()) as { total_animais: number; animais_adotados: number };
      expect(dash.total_animais).toBe(14);
      expect(dash.animais_adotados).toBe(4);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
