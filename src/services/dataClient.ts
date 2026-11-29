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
} from '../domain/rules';
import { createApucaranaSeedSnapshot } from '../domain/seedData';
import type {
  AnimalComVoluntario,
  AnimalFilterPreset,
  CreateAnimalInput,
  CreateMantimentoInput,
  CreateVoluntarioInput,
  DashboardSummary,
  MantimentoComVoluntario,
  SoprapSnapshot,
  VoluntarioComMetricas,
} from '../domain/types';

export type RuntimeMode = 'api' | 'browser-demo';

const STORAGE_KEY = 'soprap_apucarana_demo_db_v1';

class BrowserPersistenceStore {
  private readSnapshot(): SoprapSnapshot {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SoprapSnapshot;
        if (
          Array.isArray(parsed.voluntarios) &&
          Array.isArray(parsed.animais) &&
          Array.isArray(parsed.mantimentos)
        ) {
          return parsed;
        }
      }
    } catch {
      // Fallback to fresh seed if storage is unavailable or corrupted
    }
    const seed = createApucaranaSeedSnapshot();
    this.writeSnapshot(seed);
    return seed;
  }

  private writeSnapshot(snapshot: SoprapSnapshot): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore quota errors in private browsing
    }
  }

  public reset(): void {
    this.writeSnapshot(createApucaranaSeedSnapshot());
  }

  public getDashboard(): DashboardSummary {
    const snap = this.readSnapshot();
    return computeDashboardSummary(snap.voluntarios, snap.animais, snap.mantimentos);
  }

  public listVoluntarios(): VoluntarioComMetricas[] {
    const snap = this.readSnapshot();
    const sorted = [...snap.voluntarios].sort(
      (a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome)
    );
    return computeVoluntariosComMetricas(sorted, snap.animais, snap.mantimentos);
  }

  public createVoluntario(input: CreateVoluntarioInput): VoluntarioComMetricas {
    const snap = this.readSnapshot();
    const valid = validateNewVoluntario(input, snap.voluntarios);
    const nextId = snap.voluntarios.reduce((max, v) => Math.max(max, v.id), 0) + 1;
    snap.voluntarios.push({
      id: nextId,
      ...valid,
      criado_em: new Date().toISOString(),
    });
    this.writeSnapshot(snap);
    return this.listVoluntarios().find((v) => v.id === nextId)!;
  }

  public toggleVoluntarioAtivo(id: number): VoluntarioComMetricas {
    const snap = this.readSnapshot();
    const vol = snap.voluntarios.find((v) => v.id === id);
    if (!vol) {
      throw new DomainError('VOLUNTEER_NOT_FOUND', 'Voluntário não encontrado.', 404);
    }
    if (vol.ativo) {
      const abrigados = snap.animais.filter(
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
    vol.ativo = !vol.ativo;
    this.writeSnapshot(snap);
    return this.listVoluntarios().find((v) => v.id === id)!;
  }

  public listAnimais(
    preset: AnimalFilterPreset = 'todos',
    search = '',
    voluntarioId?: number
  ): AnimalComVoluntario[] {
    const snap = this.readSnapshot();
    return filterAnimais(
      enrichAnimais(snap.animais, snap.voluntarios),
      preset,
      search,
      voluntarioId
    );
  }

  public createAnimal(input: CreateAnimalInput): AnimalComVoluntario {
    const snap = this.readSnapshot();
    const valid = validateNewAnimal(input, snap.voluntarios, snap.animais);
    const nextId = snap.animais.reduce((max, a) => Math.max(max, a.id), 0) + 1;
    snap.animais.push({
      id: nextId,
      ...valid,
      criado_em: new Date().toISOString(),
    });
    this.writeSnapshot(snap);
    return this.listAnimais().find((a) => a.id === nextId)!;
  }

  public registrarAdocao(id: number, dataAdocao?: string): AnimalComVoluntario {
    const snap = this.readSnapshot();
    const animal = snap.animais.find((a) => a.id === id);
    if (!animal) {
      throw new DomainError('ANIMAL_NOT_FOUND', 'Animal não encontrado.', 404);
    }
    if (animal.adotado) {
      throw new DomainError('ALREADY_ADOPTED', 'Este animal já consta como adotado.', 409);
    }
    animal.adotado = true;
    animal.data_adocao = (dataAdocao || todayIsoDate()).slice(0, 10);
    this.writeSnapshot(snap);
    return this.listAnimais().find((a) => a.id === id)!;
  }

  public marcarCastracao(id: number): AnimalComVoluntario {
    const snap = this.readSnapshot();
    const animal = snap.animais.find((a) => a.id === id);
    if (!animal) {
      throw new DomainError('ANIMAL_NOT_FOUND', 'Animal não encontrado.', 404);
    }
    animal.castrado = true;
    this.writeSnapshot(snap);
    return this.listAnimais().find((a) => a.id === id)!;
  }

  public deleteAnimal(id: number): void {
    const snap = this.readSnapshot();
    snap.animais = snap.animais.filter((a) => a.id !== id);
    this.writeSnapshot(snap);
  }

  public listMantimentos(voluntarioId?: number): MantimentoComVoluntario[] {
    const snap = this.readSnapshot();
    const enriched = enrichMantimentos(snap.mantimentos, snap.voluntarios);
    return voluntarioId && voluntarioId > 0
      ? enriched.filter((m) => m.voluntario_id === voluntarioId)
      : enriched;
  }

  public createMantimento(input: CreateMantimentoInput): MantimentoComVoluntario {
    const snap = this.readSnapshot();
    const valid = validateNewMantimento(input, snap.voluntarios);
    const nextId = snap.mantimentos.reduce((max, m) => Math.max(max, m.id), 0) + 1;
    snap.mantimentos.push({
      id: nextId,
      ...valid,
      criado_em: new Date().toISOString(),
    });
    this.writeSnapshot(snap);
    return this.listMantimentos().find((m) => m.id === nextId)!;
  }

  public deleteMantimento(id: number): void {
    const snap = this.readSnapshot();
    snap.mantimentos = snap.mantimentos.filter((m) => m.id !== id);
    this.writeSnapshot(snap);
  }
}

class SoprapDataClient {
  private mode: RuntimeMode | null = null;
  private readonly browserStore = new BrowserPersistenceStore();

  public async detectMode(): Promise<RuntimeMode> {
    if (this.mode) return this.mode;
    try {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 1200);
      const res = await fetch('./api/health', { signal: ctrl.signal });
      window.clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as { status?: string };
        if (json.status === 'ok') {
          this.mode = 'api';
          return this.mode;
        }
      }
    } catch {
      // Static hosting (GitHub Pages) or offline mode — fallback cleanly to localStorage DB
    }
    this.mode = 'browser-demo';
    return this.mode;
  }

  private async requestJson<T>(url: string, init?: RequestInit): Promise<T> {
    const res = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
    });
    const data = (await res.json()) as T & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || `Erro HTTP ${res.status}`);
    }
    return data;
  }

  public async getDashboard(): Promise<DashboardSummary> {
    const mode = await this.detectMode();
    if (mode === 'api') {
      return this.requestJson<DashboardSummary>('./api/dashboard');
    }
    return this.browserStore.getDashboard();
  }

  public async listVoluntarios(): Promise<VoluntarioComMetricas[]> {
    const mode = await this.detectMode();
    if (mode === 'api') {
      return this.requestJson<VoluntarioComMetricas[]>('./api/volunteers');
    }
    return this.browserStore.listVoluntarios();
  }

  public async createVoluntario(input: CreateVoluntarioInput): Promise<VoluntarioComMetricas> {
    const mode = await this.detectMode();
    if (mode === 'api') {
      return this.requestJson<VoluntarioComMetricas>('./api/volunteers', {
        method: 'POST',
        body: JSON.stringify(input),
      });
    }
    return this.browserStore.createVoluntario(input);
  }

  public async toggleVoluntarioAtivo(id: number): Promise<VoluntarioComMetricas> {
    const mode = await this.detectMode();
    if (mode === 'api') {
      return this.requestJson<VoluntarioComMetricas>(`./api/volunteers/${id}/toggle`, {
        method: 'PATCH',
      });
    }
    return this.browserStore.toggleVoluntarioAtivo(id);
  }

  public async listAnimais(
    preset: AnimalFilterPreset = 'todos',
    search = '',
    voluntarioId?: number
  ): Promise<AnimalComVoluntario[]> {
    const mode = await this.detectMode();
    if (mode === 'api') {
      const params = new URLSearchParams({ preset, search });
      if (voluntarioId) params.set('voluntario_id', String(voluntarioId));
      return this.requestJson<AnimalComVoluntario[]>(`./api/animals?${params.toString()}`);
    }
    return this.browserStore.listAnimais(preset, search, voluntarioId);
  }

  public async createAnimal(input: CreateAnimalInput): Promise<AnimalComVoluntario> {
    const mode = await this.detectMode();
    if (mode === 'api') {
      return this.requestJson<AnimalComVoluntario>('./api/animals', {
        method: 'POST',
        body: JSON.stringify(input),
      });
    }
    return this.browserStore.createAnimal(input);
  }

  public async registrarAdocao(id: number, dataAdocao?: string): Promise<AnimalComVoluntario> {
    const mode = await this.detectMode();
    if (mode === 'api') {
      return this.requestJson<AnimalComVoluntario>(`./api/animals/${id}/adopt`, {
        method: 'POST',
        body: JSON.stringify({ data_adocao: dataAdocao }),
      });
    }
    return this.browserStore.registrarAdocao(id, dataAdocao);
  }

  public async marcarCastracao(id: number): Promise<AnimalComVoluntario> {
    const mode = await this.detectMode();
    if (mode === 'api') {
      return this.requestJson<AnimalComVoluntario>(`./api/animals/${id}/neuter`, {
        method: 'POST',
      });
    }
    return this.browserStore.marcarCastracao(id);
  }

  public async deleteAnimal(id: number): Promise<void> {
    const mode = await this.detectMode();
    if (mode === 'api') {
      await this.requestJson(`./api/animals/${id}`, { method: 'DELETE' });
      return;
    }
    this.browserStore.deleteAnimal(id);
  }

  public async listMantimentos(voluntarioId?: number): Promise<MantimentoComVoluntario[]> {
    const mode = await this.detectMode();
    if (mode === 'api') {
      const qs = voluntarioId ? `?voluntario_id=${voluntarioId}` : '';
      return this.requestJson<MantimentoComVoluntario[]>(`./api/supplies${qs}`);
    }
    return this.browserStore.listMantimentos(voluntarioId);
  }

  public async createMantimento(input: CreateMantimentoInput): Promise<MantimentoComVoluntario> {
    const mode = await this.detectMode();
    if (mode === 'api') {
      return this.requestJson<MantimentoComVoluntario>('./api/supplies', {
        method: 'POST',
        body: JSON.stringify(input),
      });
    }
    return this.browserStore.createMantimento(input);
  }

  public async deleteMantimento(id: number): Promise<void> {
    const mode = await this.detectMode();
    if (mode === 'api') {
      await this.requestJson(`./api/supplies/${id}`, { method: 'DELETE' });
      return;
    }
    this.browserStore.deleteMantimento(id);
  }

  public async resetDemoData(): Promise<void> {
    const mode = await this.detectMode();
    if (mode === 'api') {
      await this.requestJson('./api/reset', { method: 'POST' });
      return;
    }
    this.browserStore.reset();
  }
}

export const soprapClient = new SoprapDataClient();
