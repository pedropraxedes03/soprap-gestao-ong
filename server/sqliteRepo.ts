import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');
import {
  computeDashboardSummary,
  computeVoluntariosComMetricas,
  DomainError,
  enrichAnimais,
  enrichMantimentos,
  filterAnimais,
  todayIsoDate,
  validateNewAnimal,
  validateNewMantimento,
  validateNewVoluntario,
} from '../src/domain/rules.ts';
import { createApucaranaSeedSnapshot } from '../src/domain/seedData.ts';
import type {
  Animal,
  AnimalComVoluntario,
  AnimalFilterPreset,
  CreateAnimalInput,
  CreateMantimentoInput,
  CreateVoluntarioInput,
  DashboardSummary,
  Mantimento,
  MantimentoComVoluntario,
  Voluntario,
  VoluntarioComMetricas,
} from '../src/domain/types.ts';

export class SqliteSoprapRepository {
  private readonly db: DatabaseSyncType;

  constructor(dbPath = ':memory:') {
    if (dbPath !== ':memory:') {
      const dir = path.dirname(dbPath);
      fs.mkdirSync(dir, { recursive: true });
    }

    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
    this.seedIfEmpty();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS voluntario (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        nome                TEXT    NOT NULL,
        cpf                 TEXT    NOT NULL UNIQUE,
        telefone            TEXT    NOT NULL,
        bairro              TEXT    NOT NULL,
        capacidade_animais  INTEGER NOT NULL CHECK (capacidade_animais BETWEEN 1 AND 50),
        ativo               INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
        criado_em           TEXT    NOT NULL
      );

      CREATE TABLE IF NOT EXISTS animal (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        nome            TEXT    NOT NULL,
        tipo            TEXT    NOT NULL CHECK (tipo IN ('cachorro', 'gato')),
        raca            TEXT    NOT NULL,
        idade_meses     INTEGER NOT NULL CHECK (idade_meses BETWEEN 0 AND 360),
        castrado        INTEGER NOT NULL DEFAULT 0 CHECK (castrado IN (0, 1)),
        adotado         INTEGER NOT NULL DEFAULT 0 CHECK (adotado IN (0, 1)),
        data_adocao     TEXT    NULL,
        local_resgate   TEXT    NOT NULL,
        observacoes     TEXT    NOT NULL DEFAULT '',
        voluntario_id   INTEGER NOT NULL REFERENCES voluntario(id) ON DELETE RESTRICT,
        criado_em       TEXT    NOT NULL
      );

      CREATE TABLE IF NOT EXISTS mantimento (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        descricao       TEXT    NOT NULL,
        categoria       TEXT    NOT NULL CHECK (categoria IN ('Ração', 'Medicamento', 'Higiene', 'Outros')),
        quantidade      REAL    NOT NULL CHECK (quantidade > 0),
        preco_unitario  REAL    NOT NULL CHECK (preco_unitario >= 0),
        valor_total     REAL    NOT NULL,
        data_entrega    TEXT    NOT NULL,
        voluntario_id   INTEGER NOT NULL REFERENCES voluntario(id) ON DELETE RESTRICT,
        criado_em       TEXT    NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_animal_vol_status ON animal(voluntario_id, adotado);
      CREATE INDEX IF NOT EXISTS idx_animal_tipo ON animal(tipo, adotado);
      CREATE INDEX IF NOT EXISTS idx_mantimento_vol ON mantimento(voluntario_id, data_entrega);
    `);
  }

  private seedIfEmpty(): void {
    const row = this.db.prepare('SELECT COUNT(*) AS count FROM voluntario').get() as {
      count: number;
    };
    if (Number(row.count) === 0) {
      this.resetToSeed();
    }
  }

  public resetToSeed(): void {
    const seed = createApucaranaSeedSnapshot();
    this.db.exec('BEGIN TRANSACTION;');
    try {
      this.db.exec('DELETE FROM mantimento;');
      this.db.exec('DELETE FROM animal;');
      this.db.exec('DELETE FROM voluntario;');
      this.db.exec("DELETE FROM sqlite_sequence WHERE name IN ('voluntario', 'animal', 'mantimento');");

      const insVol = this.db.prepare(`
        INSERT INTO voluntario (id, nome, cpf, telefone, bairro, capacidade_animais, ativo, criado_em)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const v of seed.voluntarios) {
        insVol.run(
          v.id,
          v.nome,
          v.cpf,
          v.telefone,
          v.bairro,
          v.capacidade_animais,
          v.ativo ? 1 : 0,
          v.criado_em
        );
      }

      const insAnimal = this.db.prepare(`
        INSERT INTO animal (id, nome, tipo, raca, idade_meses, castrado, adotado, data_adocao, local_resgate, observacoes, voluntario_id, criado_em)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const a of seed.animais) {
        insAnimal.run(
          a.id,
          a.nome,
          a.tipo,
          a.raca,
          a.idade_meses,
          a.castrado ? 1 : 0,
          a.adotado ? 1 : 0,
          a.data_adocao,
          a.local_resgate,
          a.observacoes,
          a.voluntario_id,
          a.criado_em
        );
      }

      const insSupply = this.db.prepare(`
        INSERT INTO mantimento (id, descricao, categoria, quantidade, preco_unitario, valor_total, data_entrega, voluntario_id, criado_em)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const m of seed.mantimentos) {
        insSupply.run(
          m.id,
          m.descricao,
          m.categoria,
          m.quantidade,
          m.preco_unitario,
          m.valor_total,
          m.data_entrega,
          m.voluntario_id,
          `${m.data_entrega}T12:00:00.000Z`
        );
      }

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  private getRawVoluntarios(): Voluntario[] {
    const rows = this.db
      .prepare('SELECT * FROM voluntario ORDER BY ativo DESC, nome ASC')
      .all() as Record<string, unknown>[];

    return rows.map((r) => ({
      id: Number(r.id),
      nome: String(r.nome),
      cpf: String(r.cpf),
      telefone: String(r.telefone),
      bairro: String(r.bairro),
      capacidade_animais: Number(r.capacidade_animais),
      ativo: Boolean(r.ativo),
      criado_em: String(r.criado_em),
    }));
  }

  private getRawAnimais(): Animal[] {
    const rows = this.db.prepare('SELECT * FROM animal ORDER BY id DESC').all() as Record<
      string,
      unknown
    >[];

    return rows.map((r) => ({
      id: Number(r.id),
      nome: String(r.nome),
      tipo: r.tipo as Animal['tipo'],
      raca: String(r.raca),
      idade_meses: Number(r.idade_meses),
      castrado: Boolean(r.castrado),
      adotado: Boolean(r.adotado),
      data_adocao: r.data_adocao ? String(r.data_adocao) : null,
      local_resgate: String(r.local_resgate),
      observacoes: String(r.observacoes ?? ''),
      voluntario_id: Number(r.voluntario_id),
      criado_em: String(r.criado_em),
    }));
  }

  private getRawMantimentos(): Mantimento[] {
    const rows = this.db
      .prepare('SELECT * FROM mantimento ORDER BY data_entrega DESC, id DESC')
      .all() as Record<string, unknown>[];

    return rows.map((r) => ({
      id: Number(r.id),
      descricao: String(r.descricao),
      categoria: r.categoria as Mantimento['categoria'],
      quantidade: Number(r.quantidade),
      preco_unitario: Number(r.preco_unitario),
      valor_total: Number(r.valor_total),
      data_entrega: String(r.data_entrega),
      voluntario_id: Number(r.voluntario_id),
      criado_em: String(r.criado_em ?? ''),
    }));
  }

  public getDashboard(): DashboardSummary {
    return computeDashboardSummary(
      this.getRawVoluntarios(),
      this.getRawAnimais(),
      this.getRawMantimentos()
    );
  }

  public listVoluntarios(): VoluntarioComMetricas[] {
    return computeVoluntariosComMetricas(
      this.getRawVoluntarios(),
      this.getRawAnimais(),
      this.getRawMantimentos()
    );
  }

  public createVoluntario(input: CreateVoluntarioInput): VoluntarioComMetricas {
    const existing = this.getRawVoluntarios();
    const valid = validateNewVoluntario(input, existing);
    const createdAt = new Date().toISOString();

    const res = this.db
      .prepare(
        `INSERT INTO voluntario (nome, cpf, telefone, bairro, capacidade_animais, ativo, criado_em)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        valid.nome,
        valid.cpf,
        valid.telefone,
        valid.bairro,
        valid.capacidade_animais,
        valid.ativo ? 1 : 0,
        createdAt
      );

    const newId = Number(res.lastInsertRowid);
    const created = this.listVoluntarios().find((v) => v.id === newId);
    if (!created) {
      throw new Error('Falha ao recuperar voluntário recém-criado.');
    }
    return created;
  }

  public toggleVoluntarioAtivo(id: number): VoluntarioComMetricas {
    const target = this.getRawVoluntarios().find((v) => v.id === id);
    if (!target) {
      throw new DomainError('VOLUNTEER_NOT_FOUND', 'Voluntário não encontrado.', 404);
    }

    const nextActive = !target.ativo;
    if (!nextActive) {
      const abrigados = this.getRawAnimais().filter(
        (a) => a.voluntario_id === id && !a.adotado
      ).length;
      if (abrigados > 0) {
        throw new DomainError(
          'VOLUNTEER_HAS_RECORDS',
          `Não é possível inativar o lar temporário enquanto houver ${abrigados} animal(is) abrigado(s).`,
          409
        );
      }
    }

    this.db.prepare('UPDATE voluntario SET ativo = ? WHERE id = ?').run(nextActive ? 1 : 0, id);
    return this.listVoluntarios().find((v) => v.id === id)!;
  }

  public listAnimais(
    preset: AnimalFilterPreset = 'todos',
    search = '',
    voluntarioId?: number
  ): AnimalComVoluntario[] {
    const enriched = enrichAnimais(this.getRawAnimais(), this.getRawVoluntarios());
    return filterAnimais(enriched, preset, search, voluntarioId);
  }

  public createAnimal(input: CreateAnimalInput): AnimalComVoluntario {
    const voluntarios = this.getRawVoluntarios();
    const animais = this.getRawAnimais();
    const valid = validateNewAnimal(input, voluntarios, animais);
    const createdAt = new Date().toISOString();

    const res = this.db
      .prepare(
        `INSERT INTO animal (nome, tipo, raca, idade_meses, castrado, adotado, data_adocao, local_resgate, observacoes, voluntario_id, criado_em)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        valid.nome,
        valid.tipo,
        valid.raca,
        valid.idade_meses,
        valid.castrado ? 1 : 0,
        valid.adotado ? 1 : 0,
        valid.data_adocao,
        valid.local_resgate,
        valid.observacoes,
        valid.voluntario_id,
        createdAt
      );

    const newId = Number(res.lastInsertRowid);
    return this.listAnimais().find((a) => a.id === newId)!;
  }

  public registrarAdocao(id: number, dataAdocao?: string): AnimalComVoluntario {
    const animal = this.getRawAnimais().find((a) => a.id === id);
    if (!animal) {
      throw new DomainError('ANIMAL_NOT_FOUND', 'Animal não encontrado.', 404);
    }
    if (animal.adotado) {
      throw new DomainError('ALREADY_ADOPTED', 'Este animal já consta como adotado.', 409);
    }

    const effectiveDate = (dataAdocao || todayIsoDate()).slice(0, 10);
    this.db
      .prepare('UPDATE animal SET adotado = 1, data_adocao = ? WHERE id = ?')
      .run(effectiveDate, id);

    return this.listAnimais().find((a) => a.id === id)!;
  }

  public marcarCastracao(id: number): AnimalComVoluntario {
    const animal = this.getRawAnimais().find((a) => a.id === id);
    if (!animal) {
      throw new DomainError('ANIMAL_NOT_FOUND', 'Animal não encontrado.', 404);
    }

    this.db.prepare('UPDATE animal SET castrado = 1 WHERE id = ?').run(id);
    return this.listAnimais().find((a) => a.id === id)!;
  }

  public deleteAnimal(id: number): void {
    const res = this.db.prepare('DELETE FROM animal WHERE id = ?').run(id);
    if (Number(res.changes) === 0) {
      throw new DomainError('ANIMAL_NOT_FOUND', 'Animal não encontrado.', 404);
    }
  }

  public listMantimentos(voluntarioId?: number): MantimentoComVoluntario[] {
    const enriched = enrichMantimentos(this.getRawMantimentos(), this.getRawVoluntarios());
    if (voluntarioId && voluntarioId > 0) {
      return enriched.filter((m) => m.voluntario_id === voluntarioId);
    }
    return enriched;
  }

  public createMantimento(input: CreateMantimentoInput): MantimentoComVoluntario {
    const valid = validateNewMantimento(input, this.getRawVoluntarios());
    const createdAt = new Date().toISOString();

    const res = this.db
      .prepare(
        `INSERT INTO mantimento (descricao, categoria, quantidade, preco_unitario, valor_total, data_entrega, voluntario_id, criado_em)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        valid.descricao,
        valid.categoria,
        valid.quantidade,
        valid.preco_unitario,
        valid.valor_total,
        valid.data_entrega,
        valid.voluntario_id,
        createdAt
      );

    const newId = Number(res.lastInsertRowid);
    return this.listMantimentos().find((m) => m.id === newId)!;
  }

  public deleteMantimento(id: number): void {
    const res = this.db.prepare('DELETE FROM mantimento WHERE id = ?').run(id);
    if (Number(res.changes) === 0) {
      throw new DomainError('INVALID_SUPPLY_DATA', 'Registro de mantimento não encontrado.', 404);
    }
  }

  public close(): void {
    this.db.close();
  }
}
