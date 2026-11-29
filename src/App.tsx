import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Cat,
  CheckCircle2,
  Database,
  Dog,
  DollarSign,
  Globe,
  Heart,
  Home,
  LayoutDashboard,
  MapPin,
  Package,
  PawPrint,
  Phone,
  Plus,
  RotateCcw,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { formatCpf, formatPhone, generateValidCpf, isValidCpf, stripDigits } from './domain/cpf';
import { roundCurrency, todayIsoDate } from './domain/rules';
import type {
  AnimalComVoluntario,
  AnimalFilterPreset,
  AnimalTipo,
  DashboardSummary,
  MantimentoCategoria,
  MantimentoComVoluntario,
  VoluntarioComMetricas,
} from './domain/types';
import { formatCurrencyBrl, formatShortDate, translations, type Locale } from './i18n';
import { soprapClient, type RuntimeMode } from './services/dataClient';

type ActiveTab = 'dashboard' | 'animals' | 'volunteers' | 'supplies';

interface ToastState {
  kind: 'success' | 'error';
  message: string;
}

const APUCARANA_NEIGHBORHOODS = [
  'Centro',
  'Barra Funda',
  'Jardim Apucarana',
  'Vila Feliz',
  'Jardim Ponta Grossa',
  'Núcleo Hab. João Paulo',
  'Jardim Trabalhista',
  'Vila São Carlos',
];

export function App() {
  const [locale, setLocale] = useState<Locale>('pt');
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [runtimeMode, setRuntimeMode] = useState<RuntimeMode>('browser-demo');

  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [voluntarios, setVoluntarios] = useState<VoluntarioComMetricas[]>([]);
  const [animais, setAnimais] = useState<AnimalComVoluntario[]>([]);
  const [mantimentos, setMantimentos] = useState<MantimentoComVoluntario[]>([]);

  // Filters
  const [animalPreset, setAnimalPreset] = useState<AnimalFilterPreset>('todos');
  const [animalSearch, setAnimalSearch] = useState('');
  const [animalVolunteerFilter, setAnimalVolunteerFilter] = useState<number>(0);
  const [supplyVolunteerFilter, setSupplyVolunteerFilter] = useState<number>(0);

  // Modals
  const [showAnimalModal, setShowAnimalModal] = useState(false);
  const [showVolunteerModal, setShowVolunteerModal] = useState(false);
  const [showSupplyModal, setShowSupplyModal] = useState(false);

  // Toast
  const [toast, setToast] = useState<ToastState | null>(null);

  // Animal Form State
  const [petName, setPetName] = useState('');
  const [petTipo, setPetTipo] = useState<AnimalTipo>('cachorro');
  const [petBreed, setPetBreed] = useState('SRD (Sem Raça Definida)');
  const [petAge, setPetAge] = useState(12);
  const [petRescueLoc, setPetRescueLoc] = useState('');
  const [petVolunteerId, setPetVolunteerId] = useState<number>(0);
  const [petNeutered, setPetNeutered] = useState(false);
  const [petNotes, setPetNotes] = useState('');

  // Volunteer Form State
  const [volName, setVolName] = useState('');
  const [volCpf, setVolCpf] = useState('');
  const [volPhone, setVolPhone] = useState('');
  const [volNeighborhood, setVolNeighborhood] = useState('Centro');
  const [volCapacity, setVolCapacity] = useState(4);

  // Supply Form State
  const [supDesc, setSupDesc] = useState('');
  const [supCat, setSupCat] = useState<MantimentoCategoria>('Ração');
  const [supQty, setSupQty] = useState(1);
  const [supPrice, setSupPrice] = useState(139.9);
  const [supDate, setSupDate] = useState(todayIsoDate());
  const [supVolunteerId, setSupVolunteerId] = useState<number>(0);

  const t = translations[locale];

  const notify = useCallback((kind: ToastState['kind'], message: string) => {
    setToast({ kind, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadAll = useCallback(async () => {
    const mode = await soprapClient.detectMode();
    setRuntimeMode(mode);
    const [dashData, volsData, petsData, supsData] = await Promise.all([
      soprapClient.getDashboard(),
      soprapClient.listVoluntarios(),
      soprapClient.listAnimais(
        animalPreset,
        animalSearch,
        animalVolunteerFilter || undefined
      ),
      soprapClient.listMantimentos(supplyVolunteerFilter || undefined),
    ]);
    setDashboard(dashData);
    setVoluntarios(volsData);
    setAnimais(petsData);
    setMantimentos(supsData);

    // Preselect first available volunteer in modals
    const firstOpen = volsData.find((v) => v.ativo && v.vagas_disponiveis > 0) || volsData[0];
    if (firstOpen) {
      setPetVolunteerId((prev) => prev || firstOpen.id);
      setSupVolunteerId((prev) => prev || firstOpen.id);
    }
  }, [animalPreset, animalSearch, animalVolunteerFilter, supplyVolunteerFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleResetDemo = async () => {
    if (!window.confirm(t.resetConfirm)) return;
    try {
      await soprapClient.resetDemoData();
      setAnimalPreset('todos');
      setAnimalSearch('');
      setAnimalVolunteerFilter(0);
      setSupplyVolunteerFilter(0);
      await loadAll();
      notify('success', t.resetDone);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error');
    }
  };

  // Animal Handlers
  const handleCreateAnimal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await soprapClient.createAnimal({
        nome: petName,
        tipo: petTipo,
        raca: petBreed,
        idade_meses: Number(petAge),
        castrado: petNeutered,
        local_resgate: petRescueLoc,
        observacoes: petNotes,
        voluntario_id: Number(petVolunteerId),
      });
      setShowAnimalModal(false);
      setPetName('');
      setPetRescueLoc('');
      setPetNotes('');
      setPetNeutered(false);
      await loadAll();
      notify('success', t.animals.createdToast(created.nome));
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao salvar animal.');
    }
  };

  const handleAdopt = async (pet: AnimalComVoluntario) => {
    try {
      await soprapClient.registrarAdocao(pet.id);
      await loadAll();
      notify('success', t.animals.adoptedToast(pet.nome));
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao registrar adoção.');
    }
  };

  const handleNeuter = async (pet: AnimalComVoluntario) => {
    try {
      await soprapClient.marcarCastracao(pet.id);
      await loadAll();
      notify('success', t.animals.neuteredToast(pet.nome));
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao marcar castração.');
    }
  };

  const handleDeleteAnimal = async (pet: AnimalComVoluntario) => {
    try {
      await soprapClient.deleteAnimal(pet.id);
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao remover registro.');
    }
  };

  // Volunteer Handlers
  const handleCreateVolunteer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await soprapClient.createVoluntario({
        nome: volName,
        cpf: volCpf,
        telefone: volPhone,
        bairro: volNeighborhood,
        capacidade_animais: Number(volCapacity),
      });
      setShowVolunteerModal(false);
      setVolName('');
      setVolCpf('');
      setVolPhone('');
      setVolCapacity(4);
      await loadAll();
      notify('success', t.volunteers.createdToast(created.nome));
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao cadastrar voluntário.');
    }
  };

  const handleToggleVolunteer = async (v: VoluntarioComMetricas) => {
    try {
      await soprapClient.toggleVoluntarioAtivo(v.id);
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao alterar status do lar.');
    }
  };

  // Supply Handlers
  const handleCreateSupply = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await soprapClient.createMantimento({
        descricao: supDesc,
        categoria: supCat,
        quantidade: Number(supQty),
        preco_unitario: Number(supPrice),
        data_entrega: supDate,
        voluntario_id: Number(supVolunteerId),
      });
      setShowSupplyModal(false);
      setSupDesc('');
      setSupQty(1);
      await loadAll();
      notify('success', t.supplies.createdToast);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao registrar mantimento.');
    }
  };

  const handleDeleteSupply = async (id: number) => {
    try {
      await soprapClient.deleteMantimento(id);
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao remover mantimento.');
    }
  };

  const cpfDigitsCount = stripDigits(volCpf).length;
  const cpfIscurrentlyValid = useMemo(() => isValidCpf(volCpf), [volCpf]);

  const jumpToVolunteerPets = (volId: number) => {
    setAnimalVolunteerFilter(volId);
    setAnimalPreset('todos');
    setActiveTab('animals');
  };

  const categoryBadgeColor = (cat: MantimentoCategoria) => {
    switch (cat) {
      case 'Ração':
        return 'amber';
      case 'Medicamento':
        return 'rose';
      case 'Higiene':
        return 'teal';
      default:
        return 'purple';
    }
  };

  return (
    <div className="app-shell">
      {/* Top Header */}
      <header className="top-header">
        <div className="header-inner">
          <div className="brand-group">
            <div className="brand-logo" aria-hidden="true">
              <PawPrint size={24} />
            </div>
            <div>
              <div className="brand-title">
                ONG SOPRAP
                <span className="brand-tag">Apucarana • PR</span>
              </div>
              <div className="brand-subtitle">{t.brandSubtitle}</div>
            </div>
          </div>

          <div className="header-controls">
            <span className="runtime-pill">
              <span className="pulse-dot" />
              <Database size={14} />
              {runtimeMode === 'api' ? t.modeApi : t.modeDemo}
            </span>

            <button
              type="button"
              className="header-btn"
              onClick={() => setLocale((prev) => (prev === 'pt' ? 'en' : 'pt'))}
              title="Alternar idioma / Switch language"
            >
              <Globe size={15} />
              {locale === 'pt' ? 'PT-BR ▾ EN' : 'EN ▾ PT-BR'}
            </button>

            <button type="button" className="header-btn" onClick={handleResetDemo}>
              <RotateCcw size={15} />
              {t.resetDemo}
            </button>
          </div>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="nav-bar" aria-label="Navegação principal">
        <div className="nav-inner">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <LayoutDashboard size={17} />
            {t.tabs.dashboard}
          </button>

          <button
            type="button"
            className={`nav-tab ${activeTab === 'animals' ? 'active' : ''}`}
            onClick={() => setActiveTab('animals')}
          >
            <PawPrint size={17} />
            {t.tabs.animals}
            {dashboard && <span className="tab-count">{dashboard.total_animais}</span>}
          </button>

          <button
            type="button"
            className={`nav-tab ${activeTab === 'volunteers' ? 'active' : ''}`}
            onClick={() => setActiveTab('volunteers')}
          >
            <Users size={17} />
            {t.tabs.volunteers}
            <span className="tab-count">{voluntarios.length}</span>
          </button>

          <button
            type="button"
            className={`nav-tab ${activeTab === 'supplies' ? 'active' : ''}`}
            onClick={() => setActiveTab('supplies')}
          >
            <Package size={17} />
            {t.tabs.supplies}
            {dashboard && (
              <span className="tab-count">{dashboard.total_entregas_mantimentos}</span>
            )}
          </button>
        </div>
      </nav>

      {/* Main Content */}
      <main className="main-container">
        {/* ==================== DASHBOARD VIEW ==================== */}
        {activeTab === 'dashboard' && dashboard && (
          <>
            <div className="kpi-grid">
              <div className="kpi-card">
                <div className="kpi-top">
                  <span className="kpi-label">{t.kpi.totalRescued}</span>
                  <span className="kpi-icon teal">
                    <PawPrint size={18} />
                  </span>
                </div>
                <div className="kpi-value">{dashboard.total_animais}</div>
                <div className="kpi-sub">
                  {t.kpi.dogsAndCats(dashboard.total_cachorros, dashboard.total_gatos)}
                </div>
              </div>

              <div className="kpi-card">
                <div className="kpi-top">
                  <span className="kpi-label">{t.kpi.inFosterCare}</span>
                  <span className="kpi-icon amber">
                    <Home size={18} />
                  </span>
                </div>
                <div className="kpi-value">{dashboard.animais_disponiveis}</div>
                <div className="kpi-sub">
                  {t.kpi.adoptedCount(dashboard.animais_adotados)}
                </div>
              </div>

              <div className="kpi-card">
                <div className="kpi-top">
                  <span className="kpi-label">{t.kpi.adoptionRate}</span>
                  <span className="kpi-icon orange">
                    <Heart size={18} />
                  </span>
                </div>
                <div className="kpi-value">{dashboard.taxa_adocao_pct}%</div>
                <div className="kpi-sub">{t.kpi.foreverHomes}</div>
              </div>

              <div className="kpi-card">
                <div className="kpi-top">
                  <span className="kpi-label">{t.kpi.castrationRate}</span>
                  <span className="kpi-icon emerald">
                    <Scissors size={18} />
                  </span>
                </div>
                <div className="kpi-value">{dashboard.taxa_castracao_pct}%</div>
                <div className="kpi-sub">{t.kpi.neuterQueue(dashboard.fila_castracao)}</div>
              </div>

              <div className="kpi-card">
                <div className="kpi-top">
                  <span className="kpi-label">{t.kpi.fosterNetwork}</span>
                  <span className="kpi-icon purple">
                    <Users size={18} />
                  </span>
                </div>
                <div className="kpi-value">{dashboard.voluntarios_ativos}</div>
                <div className="kpi-sub">
                  {t.kpi.slotsInfo(
                    dashboard.vagas_disponiveis_rede,
                    dashboard.capacidade_total_rede
                  )}
                </div>
              </div>

              <div className="kpi-card">
                <div className="kpi-top">
                  <span className="kpi-label">{t.kpi.suppliesInvested}</span>
                  <span className="kpi-icon teal">
                    <DollarSign size={18} />
                  </span>
                </div>
                <div className="kpi-value">
                  {formatCurrencyBrl(dashboard.total_mantimentos_brl, locale)}
                </div>
                <div className="kpi-sub">
                  {t.kpi.avgPerPet(
                    formatCurrencyBrl(dashboard.custo_medio_por_animal_ativo_brl, locale)
                  )}
                </div>
              </div>
            </div>

            <div className="dashboard-columns">
              {/* Foster Home Occupancy */}
              <section className="panel-card">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">{t.dashboard.occupancyTitle}</h2>
                    <p className="panel-subtitle">{t.dashboard.occupancySub}</p>
                  </div>
                  <span className="badge teal">{dashboard.taxa_ocupacao_rede_pct}%</span>
                </div>

                <div className="occupancy-list">
                  {dashboard.ocupacao_voluntarios.map((v) => {
                    const barTier =
                      v.taxa_ocupacao_pct >= 100
                        ? 'high'
                        : v.taxa_ocupacao_pct >= 70
                          ? 'medium'
                          : 'low';
                    return (
                      <div
                        key={v.id}
                        className="occupancy-row"
                        onClick={() => jumpToVolunteerPets(v.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') jumpToVolunteerPets(v.id);
                        }}
                      >
                        <div className="occ-row-top">
                          <div>
                            <span className="occ-name">{v.nome}</span>
                            <span className="occ-neighborhood">• {v.bairro}</span>
                          </div>
                          <div className="occ-meta">
                            <span>
                              {t.dashboard.slotsUsed(
                                v.animais_abrigados,
                                v.capacidade_animais
                              )}
                            </span>
                            <span
                              className={`badge ${
                                v.vagas_disponiveis === 0 ? 'rose' : 'emerald'
                              }`}
                            >
                              {v.vagas_disponiveis === 0
                                ? t.dashboard.fullBadge
                                : t.dashboard.availableBadge}
                            </span>
                          </div>
                        </div>
                        <div className="progress-track">
                          <div
                            className={`progress-fill ${barTier}`}
                            style={{ width: `${Math.min(100, v.taxa_ocupacao_pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Category Breakdown */}
              <section className="panel-card">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">{t.dashboard.categoryTitle}</h2>
                    <p className="panel-subtitle">{t.dashboard.categorySub}</p>
                  </div>
                </div>

                <div className="category-list">
                  {dashboard.mantimentos_por_categoria.map((c) => (
                    <div key={c.categoria}>
                      <div className="category-item-top">
                        <span>
                          {t.categories[c.categoria]}{' '}
                          <small style={{ color: 'var(--text-muted)' }}>
                            ({t.dashboard.deliveriesCount(c.itens)})
                          </small>
                        </span>
                        <span>
                          {formatCurrencyBrl(c.total_brl, locale)} ({c.percentual}%)
                        </span>
                      </div>
                      <div className="progress-track">
                        <div
                          className="progress-fill low"
                          style={{ width: `${Math.min(100, c.percentual)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Operational Activity Feed */}
            <section className="panel-card">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">
                    <Activity
                      size={18}
                      style={{ verticalAlign: 'text-bottom', marginRight: 6 }}
                    />
                    {t.dashboard.activityTitle}
                  </h2>
                  <p className="panel-subtitle">{t.dashboard.activitySub}</p>
                </div>
              </div>

              <div className="activity-list">
                {dashboard.atividades_recentes.map((ev) => (
                  <div key={ev.id} className="activity-item">
                    <div className={`activity-dot ${ev.kind}`}>
                      {ev.kind === 'resgate' && <PawPrint size={17} />}
                      {ev.kind === 'adocao' && <Heart size={17} />}
                      {ev.kind === 'mantimento' && <Package size={17} />}
                    </div>
                    <div className="activity-body">
                      <div className="activity-title">
                        {locale === 'pt' ? ev.titlePt : ev.titleEn}
                      </div>
                      <div className="activity-sub">
                        {locale === 'pt' ? ev.subtitlePt : ev.subtitleEn}
                        {ev.amountBrl !== undefined &&
                          ` • ${formatCurrencyBrl(ev.amountBrl, locale)}`}
                      </div>
                    </div>
                    <div className="activity-date">{formatShortDate(ev.date, locale)}</div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {/* ==================== ANIMALS VIEW ==================== */}
        {activeTab === 'animals' && (
          <>
            <div className="section-header">
              <div>
                <h1 className="section-title">{t.animals.title}</h1>
                <p className="section-subtitle">{t.animals.subtitle}</p>
              </div>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setShowAnimalModal(true)}
              >
                <Plus size={17} />
                {t.animals.newRescueBtn}
              </button>
            </div>

            <div className="toolbar-card">
              <div className="toolbar-row">
                <div className="search-box">
                  <Search size={16} className="search-icon" />
                  <input
                    type="search"
                    className="search-input"
                    placeholder={t.animals.searchPlaceholder}
                    value={animalSearch}
                    onChange={(e) => setAnimalSearch(e.target.value)}
                  />
                </div>

                <select
                  className="select-input"
                  value={animalVolunteerFilter}
                  onChange={(e) => setAnimalVolunteerFilter(Number(e.target.value))}
                >
                  <option value={0}>{t.animals.allVolunteers}</option>
                  {voluntarios.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nome} ({v.bairro})
                    </option>
                  ))}
                </select>
              </div>

              <div className="pill-group">
                {(
                  [
                    'todos',
                    'cachorros',
                    'gatos',
                    'disponiveis',
                    'adotados',
                    'nao_castrados',
                  ] as AnimalFilterPreset[]
                ).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`filter-pill ${animalPreset === preset ? 'active' : ''}`}
                    onClick={() => setAnimalPreset(preset)}
                  >
                    {t.animals.filters[preset]}
                  </button>
                ))}
              </div>
            </div>

            {animais.length === 0 ? (
              <div className="empty-state">{t.animals.empty}</div>
            ) : (
              <div className="cards-grid">
                {animais.map((pet) => (
                  <article
                    key={pet.id}
                    className={`pet-card ${pet.adotado ? 'adopted' : ''}`}
                  >
                    <div className="pet-card-top">
                      <div className="pet-identity">
                        <div className={`species-avatar ${pet.tipo}`}>
                          {pet.tipo === 'cachorro' ? <Dog size={22} /> : <Cat size={22} />}
                        </div>
                        <div>
                          <h3 className="pet-name">{pet.nome}</h3>
                          <div className="pet-sub">
                            {t.animals.species[pet.tipo]} • {pet.raca} •{' '}
                            {t.common.months(pet.idade_meses)}
                          </div>
                        </div>
                      </div>

                      {pet.adotado ? (
                        <span className="badge orange">
                          <Heart size={12} />
                          {t.animals.adoptedBadge(formatShortDate(pet.data_adocao, locale))}
                        </span>
                      ) : (
                        <span className="badge teal">{t.animals.availableBadge}</span>
                      )}
                    </div>

                    <div className="pet-badges">
                      {pet.castrado ? (
                        <span className="badge emerald">
                          <CheckCircle2 size={12} />
                          {t.animals.neutered}
                        </span>
                      ) : (
                        <span className="badge amber">
                          <Scissors size={12} />
                          {t.animals.notNeutered}
                        </span>
                      )}
                    </div>

                    <div className="pet-details">
                      <div className="detail-line">
                        <MapPin size={14} />
                        <span>
                          <strong>{t.animals.rescuedAt}</strong> {pet.local_resgate}
                        </span>
                      </div>
                      <div className="detail-line">
                        <Home size={14} />
                        <span>
                          <strong>{t.animals.fosterHome}</strong> {pet.voluntario_nome} (
                          {pet.voluntario_bairro})
                        </span>
                      </div>
                    </div>

                    {pet.observacoes && <p className="pet-notes">“{pet.observacoes}”</p>}

                    <div className="pet-actions">
                      <div className="pet-actions-left">
                        {!pet.adotado && (
                          <button
                            type="button"
                            className="btn-adopt"
                            onClick={() => handleAdopt(pet)}
                          >
                            <Heart size={14} />
                            {t.animals.adoptBtn}
                          </button>
                        )}
                        {!pet.castrado && (
                          <button
                            type="button"
                            className="btn-neuter"
                            onClick={() => handleNeuter(pet)}
                          >
                            <Scissors size={14} />
                            {t.animals.neuterBtn}
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        className="btn-icon-danger"
                        title={t.common.delete}
                        onClick={() => handleDeleteAnimal(pet)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}

        {/* ==================== VOLUNTEERS VIEW ==================== */}
        {activeTab === 'volunteers' && (
          <>
            <div className="section-header">
              <div>
                <h1 className="section-title">{t.volunteers.title}</h1>
                <p className="section-subtitle">{t.volunteers.subtitle}</p>
              </div>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setShowVolunteerModal(true)}
              >
                <Plus size={17} />
                {t.volunteers.newVolunteerBtn}
              </button>
            </div>

            <div className="cards-grid">
              {voluntarios.map((v) => {
                const barTier =
                  v.taxa_ocupacao_pct >= 100
                    ? 'high'
                    : v.taxa_ocupacao_pct >= 70
                      ? 'medium'
                      : 'low';
                return (
                  <article key={v.id} className="pet-card">
                    <div className="pet-card-top">
                      <div>
                        <h3 className="pet-name">{v.nome}</h3>
                        <div className="pet-sub">
                          CPF: {v.cpf} • {v.bairro}
                        </div>
                      </div>
                      <span className={`badge ${v.ativo ? 'emerald' : 'rose'}`}>
                        {v.ativo ? t.volunteers.activeBadge : t.volunteers.inactiveBadge}
                      </span>
                    </div>

                    <div className="detail-line" style={{ fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                      <Phone size={14} />
                      <span>{v.telefone}</span>
                    </div>

                    <div>
                      <div className="occ-row-top" style={{ marginBottom: 6 }}>
                        <span style={{ fontSize: '0.79rem', fontWeight: 600 }}>
                          {t.volunteers.shelteredNow}
                        </span>
                        <span style={{ fontSize: '0.79rem', fontWeight: 700 }}>
                          {v.animais_abrigados} / {v.capacidade_animais} ({v.taxa_ocupacao_pct}%)
                        </span>
                      </div>
                      <div className="progress-track">
                        <div
                          className={`progress-fill ${barTier}`}
                          style={{ width: `${Math.min(100, v.taxa_ocupacao_pct)}%` }}
                        />
                      </div>
                    </div>

                    <div className="volunteer-stats-grid">
                      <div>
                        <div className="v-stat-val">{v.vagas_disponiveis}</div>
                        <div className="v-stat-lbl">{t.dashboard.availableBadge}</div>
                      </div>
                      <div>
                        <div className="v-stat-val">{v.historico_adotados}</div>
                        <div className="v-stat-lbl">{t.volunteers.adoptedHistory}</div>
                      </div>
                      <div>
                        <div className="v-stat-val">
                          {formatCurrencyBrl(v.total_mantimentos_brl, locale)}
                        </div>
                        <div className="v-stat-lbl">{t.volunteers.suppliesReceived}</div>
                      </div>
                    </div>

                    <div className="pet-actions">
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => jumpToVolunteerPets(v.id)}
                      >
                        <PawPrint size={14} />
                        {t.volunteers.viewPetsBtn} ({v.animais_abrigados + v.historico_adotados})
                      </button>

                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => handleToggleVolunteer(v)}
                      >
                        {v.ativo ? t.volunteers.deactivateBtn : t.volunteers.activateBtn}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}

        {/* ==================== SUPPLIES VIEW ==================== */}
        {activeTab === 'supplies' && (
          <>
            <div className="section-header">
              <div>
                <h1 className="section-title">{t.supplies.title}</h1>
                <p className="section-subtitle">{t.supplies.subtitle}</p>
              </div>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setShowSupplyModal(true)}
              >
                <Plus size={17} />
                {t.supplies.newSupplyBtn}
              </button>
            </div>

            <h3 style={{ fontSize: '0.95rem', marginBottom: '0.65rem', color: 'var(--text-secondary)' }}>
              {t.supplies.summaryByVolunteer}
            </h3>
            <div className="supply-summary-strip">
              {voluntarios.map((v) => (
                <div key={v.id} className="mini-summary-card">
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{v.nome}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                    {v.bairro} • {t.dashboard.deliveriesCount(v.qtd_entregas_mantimentos)}
                  </div>
                  <div style={{ fontWeight: 800, fontSize: '1.15rem', color: 'var(--brand-800)' }}>
                    {formatCurrencyBrl(v.total_mantimentos_brl, locale)}
                  </div>
                </div>
              ))}
            </div>

            <div className="toolbar-card">
              <div className="toolbar-row" style={{ justifyContent: 'space-between' }}>
                <strong style={{ fontSize: '0.95rem' }}>{t.supplies.ledgerTitle}</strong>
                <select
                  className="select-input"
                  value={supplyVolunteerFilter}
                  onChange={(e) => setSupplyVolunteerFilter(Number(e.target.value))}
                >
                  <option value={0}>{t.supplies.allVolunteers}</option>
                  {voluntarios.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nome} ({v.bairro})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {mantimentos.length === 0 ? (
              <div className="empty-state">{t.supplies.empty}</div>
            ) : (
              <div className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t.supplies.colDate}</th>
                      <th>{t.supplies.colItem}</th>
                      <th>{t.supplies.colCategory}</th>
                      <th>{t.supplies.colVolunteer}</th>
                      <th>{t.supplies.colQty}</th>
                      <th>{t.supplies.colUnit}</th>
                      <th>{t.supplies.colTotal}</th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {mantimentos.map((m) => (
                      <tr key={m.id}>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                          {formatShortDate(m.data_entrega, locale)}
                        </td>
                        <td style={{ fontWeight: 600 }}>{m.descricao}</td>
                        <td>
                          <span className={`badge ${categoryBadgeColor(m.categoria)}`}>
                            {t.categories[m.categoria]}
                          </span>
                        </td>
                        <td>
                          <div>{m.voluntario_nome}</div>
                          <small style={{ color: 'var(--text-muted)' }}>
                            {m.voluntario_bairro}
                          </small>
                        </td>
                        <td>{m.quantidade}</td>
                        <td>{formatCurrencyBrl(m.preco_unitario, locale)}</td>
                        <td style={{ fontWeight: 800, color: 'var(--brand-800)' }}>
                          {formatCurrencyBrl(m.valor_total, locale)}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-icon-danger"
                            title={t.common.delete}
                            onClick={() => handleDeleteSupply(m.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>

      {/* ==================== MODAL: NEW ANIMAL RESCUE ==================== */}
      {showAnimalModal && (
        <div className="modal-backdrop" onClick={() => setShowAnimalModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{t.animals.modalTitle}</h2>
              <button
                type="button"
                className="btn-icon-danger"
                onClick={() => setShowAnimalModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateAnimal}>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">{t.animals.nameLabel}</label>
                  <input
                    required
                    className="form-input"
                    value={petName}
                    onChange={(e) => setPetName(e.target.value)}
                    placeholder="Ex.: Caramelo, Luna..."
                  />
                </div>

                <div className="form-field">
                  <label className="form-label">{t.animals.speciesLabel}</label>
                  <select
                    className="form-input"
                    value={petTipo}
                    onChange={(e) => setPetTipo(e.target.value as AnimalTipo)}
                  >
                    <option value="cachorro">{t.animals.species.cachorro}</option>
                    <option value="gato">{t.animals.species.gato}</option>
                  </select>
                </div>

                <div className="form-field">
                  <label className="form-label">{t.animals.breedLabel}</label>
                  <input
                    className="form-input"
                    value={petBreed}
                    onChange={(e) => setPetBreed(e.target.value)}
                  />
                </div>

                <div className="form-field">
                  <label className="form-label">{t.animals.ageMonthsLabel}</label>
                  <input
                    type="number"
                    min={0}
                    max={360}
                    required
                    className="form-input"
                    value={petAge}
                    onChange={(e) => setPetAge(Number(e.target.value))}
                  />
                </div>

                <div className="form-field full">
                  <label className="form-label">{t.animals.rescueLocLabel}</label>
                  <input
                    required
                    className="form-input"
                    value={petRescueLoc}
                    onChange={(e) => setPetRescueLoc(e.target.value)}
                    placeholder="Ex.: Parque Jaboti, Av. Curitiba, Campus UNESPAR..."
                  />
                </div>

                <div className="form-field full">
                  <label className="form-label">{t.animals.volunteerLabel}</label>
                  <select
                    required
                    className="form-input"
                    value={petVolunteerId}
                    onChange={(e) => setPetVolunteerId(Number(e.target.value))}
                  >
                    {voluntarios
                      .filter((v) => v.ativo)
                      .map((v) => (
                        <option
                          key={v.id}
                          value={v.id}
                          disabled={v.vagas_disponiveis <= 0}
                        >
                          {v.nome} ({v.bairro}) — {v.animais_abrigados}/{v.capacidade_animais}{' '}
                          {v.vagas_disponiveis <= 0 ? `[${t.dashboard.fullBadge}]` : ''}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="form-field full">
                  <label className="form-label">{t.animals.notesLabel}</label>
                  <textarea
                    rows={2}
                    className="form-input"
                    value={petNotes}
                    onChange={(e) => setPetNotes(e.target.value)}
                  />
                </div>

                <div className="form-field full">
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={petNeutered}
                      onChange={(e) => setPetNeutered(e.target.checked)}
                    />
                    {t.animals.alreadyNeuteredLabel}
                  </label>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowAnimalModal(false)}
                >
                  {t.common.cancel}
                </button>
                <button type="submit" className="btn-primary">
                  {t.animals.saveAnimalBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: NEW VOLUNTEER ==================== */}
      {showVolunteerModal && (
        <div className="modal-backdrop" onClick={() => setShowVolunteerModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{t.volunteers.modalTitle}</h2>
              <button
                type="button"
                className="btn-icon-danger"
                onClick={() => setShowVolunteerModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateVolunteer}>
              <div className="form-grid">
                <div className="form-field full">
                  <label className="form-label">{t.volunteers.nameLabel}</label>
                  <input
                    required
                    className="form-input"
                    value={volName}
                    onChange={(e) => setVolName(e.target.value)}
                    placeholder="Ex.: Beatriz Almeida Rocha"
                  />
                </div>

                <div className="form-field full">
                  <label className="form-label">
                    <span>{t.volunteers.cpfLabel}</span>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => setVolCpf(generateValidCpf())}
                    >
                      <Sparkles size={12} style={{ verticalAlign: 'middle', marginRight: 3 }} />
                      {t.volunteers.generateCpfBtn}
                    </button>
                  </label>
                  <input
                    required
                    className="form-input"
                    value={volCpf}
                    onChange={(e) => setVolCpf(formatCpf(e.target.value))}
                    placeholder="000.000.000-00"
                    maxLength={14}
                  />
                  {cpfDigitsCount > 0 && (
                    <span className={`cpf-hint ${cpfIscurrentlyValid ? 'valid' : 'invalid'}`}>
                      {cpfIscurrentlyValid ? (
                        <>
                          <ShieldCheck size={13} style={{ verticalAlign: 'text-bottom' }} />{' '}
                          {t.volunteers.cpfValid}
                        </>
                      ) : (
                        t.volunteers.cpfInvalid
                      )}
                    </span>
                  )}
                </div>

                <div className="form-field">
                  <label className="form-label">{t.volunteers.phoneLabel}</label>
                  <input
                    required
                    className="form-input"
                    value={volPhone}
                    onChange={(e) => setVolPhone(formatPhone(e.target.value))}
                    placeholder="(43) 99999-0000"
                  />
                </div>

                <div className="form-field">
                  <label className="form-label">{t.volunteers.capacityLabel}</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    className="form-input"
                    value={volCapacity}
                    onChange={(e) => setVolCapacity(Number(e.target.value))}
                  />
                </div>

                <div className="form-field full">
                  <label className="form-label">{t.volunteers.neighborhoodLabel}</label>
                  <input
                    required
                    list="apucarana-bairros"
                    className="form-input"
                    value={volNeighborhood}
                    onChange={(e) => setVolNeighborhood(e.target.value)}
                  />
                  <datalist id="apucarana-bairros">
                    {APUCARANA_NEIGHBORHOODS.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowVolunteerModal(false)}
                >
                  {t.common.cancel}
                </button>
                <button type="submit" className="btn-primary">
                  {t.volunteers.saveVolunteerBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: NEW SUPPLY DELIVERY ==================== */}
      {showSupplyModal && (
        <div className="modal-backdrop" onClick={() => setShowSupplyModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{t.supplies.modalTitle}</h2>
              <button
                type="button"
                className="btn-icon-danger"
                onClick={() => setShowSupplyModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateSupply}>
              <div className="form-grid">
                <div className="form-field full">
                  <label className="form-label">{t.supplies.descLabel}</label>
                  <input
                    required
                    className="form-input"
                    value={supDesc}
                    onChange={(e) => setSupDesc(e.target.value)}
                    placeholder="Ex.: Ração Golden Especial 15kg, Vacina V10..."
                  />
                </div>

                <div className="form-field">
                  <label className="form-label">{t.supplies.catLabel}</label>
                  <select
                    className="form-input"
                    value={supCat}
                    onChange={(e) => setSupCat(e.target.value as MantimentoCategoria)}
                  >
                    {(['Ração', 'Medicamento', 'Higiene', 'Outros'] as MantimentoCategoria[]).map(
                      (c) => (
                        <option key={c} value={c}>
                          {t.categories[c]}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div className="form-field">
                  <label className="form-label">{t.supplies.dateLabel}</label>
                  <input
                    type="date"
                    required
                    className="form-input"
                    value={supDate}
                    onChange={(e) => setSupDate(e.target.value)}
                  />
                </div>

                <div className="form-field">
                  <label className="form-label">{t.supplies.qtyLabel}</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    required
                    className="form-input"
                    value={supQty}
                    onChange={(e) => setSupQty(Number(e.target.value))}
                  />
                </div>

                <div className="form-field">
                  <label className="form-label">{t.supplies.unitPriceLabel}</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    className="form-input"
                    value={supPrice}
                    onChange={(e) => setSupPrice(Number(e.target.value))}
                  />
                </div>

                <div className="form-field full">
                  <label className="form-label">{t.supplies.volunteerLabel}</label>
                  <select
                    required
                    className="form-input"
                    value={supVolunteerId}
                    onChange={(e) => setSupVolunteerId(Number(e.target.value))}
                  >
                    {voluntarios.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.nome} ({v.bairro})
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  className="form-field full"
                  style={{
                    background: 'var(--brand-50)',
                    padding: '0.7rem 0.9rem',
                    borderRadius: '8px',
                    display: 'flex',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                    {t.supplies.totalPreviewLabel}:
                  </span>
                  <strong style={{ fontSize: '1.1rem', color: 'var(--brand-800)' }}>
                    {formatCurrencyBrl(roundCurrency(Number(supQty) * Number(supPrice)), locale)}
                  </strong>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowSupplyModal(false)}
                >
                  {t.common.cancel}
                </button>
                <button type="submit" className="btn-primary">
                  {t.supplies.saveSupplyBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className={`toast-banner ${toast.kind}`} role="status">
          <CheckCircle2 size={18} />
          <span>{toast.message}</span>
        </div>
      )}

      <footer className="app-footer">
        ONG SOPRAP (Apucarana/PR) • Engenharia de Software & Banco de Dados Relacional — Pedro
        Praxedes (UNESPAR)
      </footer>
    </div>
  );
}
