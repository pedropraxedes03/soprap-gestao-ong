import React, { useCallback, useEffect, useMemo, useState } from 'react';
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

interface AnimalFormErrors {
  nome?: string;
  idade?: string;
  local?: string;
  voluntario?: string;
  form?: string;
}

interface VolunteerFormErrors {
  nome?: string;
  cpf?: string;
  telefone?: string;
  bairro?: string;
  capacidade?: string;
  form?: string;
}

interface SupplyFormErrors {
  descricao?: string;
  quantidade?: string;
  preco?: string;
  form?: string;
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

function IconOverview() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
      <path d="M2 6.5h12" />
      <path d="M7.5 6.5v7" />
    </svg>
  );
}

function IconAnimals() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="5.2" cy="5.2" r="1.3" />
      <circle cx="10.8" cy="5.2" r="1.3" />
      <circle cx="3.2" cy="8.5" r="1.15" />
      <circle cx="12.8" cy="8.5" r="1.15" />
      <path d="M8 8.2c-2 0-3.5 1.5-3.5 3.2 0 1.1.9 1.8 2 1.8.6 0 1.1-.2 1.5-.2s.9.2 1.5.2c1.1 0 2-.7 2-1.8 0-1.7-1.5-3.2-3.5-3.2Z" />
    </svg>
  );
}

function IconHomes() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.25 7.25L8 2.5l5.75 4.75" />
      <path d="M3.75 6.25v7.25h8.5V6.25" />
      <path d="M6.75 13.5V9.75h2.5v3.75" />
    </svg>
  );
}

function IconSupplies() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 1.75l5.5 3v6.5l-5.5 3-5.5-3v-6.5l5.5-3Z" />
      <path d="M2.5 4.75L8 7.75l5.5-3" />
      <path d="M8 7.75v6.5" />
    </svg>
  );
}

function IconPlus() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 3.25v9.5" />
      <path d="M3.25 8h9.5" />
    </svg>
  );
}

function IconClose() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 4l8 8" />
      <path d="M12 4l-8 8" />
    </svg>
  );
}

function IconSearch() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="7" cy="7" r="4.25" />
      <path d="M10.25 10.25L13.5 13.5" />
    </svg>
  );
}

function IconGlobe() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="8" cy="8" r="5.75" />
      <path d="M2.5 8h11" />
      <path d="M8 2.25c1.6 1.6 2.4 3.6 2.4 5.75S9.6 12.15 8 13.75c-1.6-1.6-2.4-3.6-2.4-5.75S6.4 3.85 8 2.25Z" />
    </svg>
  );
}

function IconReset() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.25 6.25V2.75h3.5" />
      <path d="M3.5 6A5.25 5.25 0 1 1 4.2 11.7" />
    </svg>
  );
}

function IconCheck() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.25 8.5l3 3 6.5-6.75" />
    </svg>
  );
}

function IconTrash() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 4.5h10" />
      <path d="M6.25 4.5V3h3.5v1.5" />
      <path d="M4.5 4.5l.55 8.5h5.9l.55-8.5" />
    </svg>
  );
}

function IconChevronRight() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3.5L10.5 8 6 12.5" />
    </svg>
  );
}

export function App() {
  const [locale, setLocale] = useState<Locale>('pt');
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [runtimeMode, setRuntimeMode] = useState<RuntimeMode>('browser-demo');
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [voluntarios, setVoluntarios] = useState<VoluntarioComMetricas[]>([]);
  const [animais, setAnimais] = useState<AnimalComVoluntario[]>([]);
  const [mantimentos, setMantimentos] = useState<MantimentoComVoluntario[]>([]);

  // Filters
  const [animalPreset, setAnimalPreset] = useState<AnimalFilterPreset>('todos');
  const [animalSearch, setAnimalSearch] = useState('');
  const [animalVolunteerFilter, setAnimalVolunteerFilter] = useState<number>(0);
  const [supplyVolunteerFilter, setSupplyVolunteerFilter] = useState<number>(0);

  // Inline intake panel toggles
  const [showAnimalIntake, setShowAnimalIntake] = useState(false);
  const [showVolunteerIntake, setShowVolunteerIntake] = useState(false);
  const [showSupplyIntake, setShowSupplyIntake] = useState(false);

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
  const [animalErrors, setAnimalErrors] = useState<AnimalFormErrors>({});

  // Volunteer Form State
  const [volName, setVolName] = useState('');
  const [volCpf, setVolCpf] = useState('');
  const [volPhone, setVolPhone] = useState('');
  const [volNeighborhood, setVolNeighborhood] = useState('Centro');
  const [volCapacity, setVolCapacity] = useState(4);
  const [volunteerErrors, setVolunteerErrors] = useState<VolunteerFormErrors>({});

  // Supply Form State
  const [supDesc, setSupDesc] = useState('');
  const [supCat, setSupCat] = useState<MantimentoCategoria>('Ração');
  const [supQty, setSupQty] = useState(1);
  const [supPrice, setSupPrice] = useState(139.9);
  const [supDate, setSupDate] = useState(todayIsoDate());
  const [supVolunteerId, setSupVolunteerId] = useState<number>(0);
  const [supplyErrors, setSupplyErrors] = useState<SupplyFormErrors>({});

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
    try {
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

      const firstOpen = volsData.find((v) => v.ativo && v.vagas_disponiveis > 0) || volsData[0];
      if (firstOpen) {
        setPetVolunteerId((prev) => {
          const currentValid = volsData.find(
            (v) => v.id === prev && v.ativo && v.vagas_disponiveis > 0
          );
          return currentValid ? prev : firstOpen.id;
        });
        setSupVolunteerId((prev) => prev || firstOpen.id);
      }
    } finally {
      setIsInitialLoading(false);
    }
  }, [animalPreset, animalSearch, animalVolunteerFilter, supplyVolunteerFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleConfirmReset = async () => {
    setIsSubmitting(true);
    try {
      await soprapClient.resetDemoData();
      setAnimalPreset('todos');
      setAnimalSearch('');
      setAnimalVolunteerFilter(0);
      setSupplyVolunteerFilter(0);
      setConfirmingReset(false);
      await loadAll();
      notify('success', t.resetDone);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao restaurar dados.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Animal Handlers
  const handleCreateAnimal = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: AnimalFormErrors = {};
    if (petName.trim().length < 2) {
      nextErrors.nome = t.animals.nameError;
    }
    if (!Number.isInteger(Number(petAge)) || Number(petAge) < 0 || Number(petAge) > 360) {
      nextErrors.idade = t.animals.ageError;
    }
    if (petRescueLoc.trim().length < 3) {
      nextErrors.local = t.animals.rescueLocError;
    }
    const chosenVol = voluntarios.find((v) => v.id === Number(petVolunteerId));
    if (!chosenVol || !chosenVol.ativo || chosenVol.vagas_disponiveis <= 0) {
      nextErrors.voluntario = t.animals.volunteerError;
    }

    if (Object.keys(nextErrors).length > 0) {
      setAnimalErrors(nextErrors);
      return;
    }

    setAnimalErrors({});
    setIsSubmitting(true);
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
      setShowAnimalIntake(false);
      setPetName('');
      setPetRescueLoc('');
      setPetNotes('');
      setPetNeutered(false);
      await loadAll();
      notify('success', t.animals.createdToast(created.nome));
    } catch (err) {
      setAnimalErrors({
        form: err instanceof Error ? err.message : 'Erro ao salvar animal.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdopt = async (pet: AnimalComVoluntario) => {
    setIsSubmitting(true);
    try {
      await soprapClient.registrarAdocao(pet.id);
      await loadAll();
      notify('success', t.animals.adoptedToast(pet.nome));
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao registrar adoção.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleNeuter = async (pet: AnimalComVoluntario) => {
    setIsSubmitting(true);
    try {
      await soprapClient.marcarCastracao(pet.id);
      await loadAll();
      notify('success', t.animals.neuteredToast(pet.nome));
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao marcar castração.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteAnimal = async (pet: AnimalComVoluntario) => {
    setIsSubmitting(true);
    try {
      await soprapClient.deleteAnimal(pet.id);
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao remover registro.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Volunteer Handlers
  const handleCreateVolunteer = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: VolunteerFormErrors = {};
    if (volName.trim().length < 3) {
      nextErrors.nome = t.volunteers.nameError;
    }
    if (!isValidCpf(volCpf)) {
      nextErrors.cpf = t.volunteers.cpfInvalid;
    }
    const phoneDigits = stripDigits(volPhone);
    if (phoneDigits.length < 10 || phoneDigits.length > 11) {
      nextErrors.telefone = t.volunteers.phoneError;
    }
    if (volNeighborhood.trim().length < 2) {
      nextErrors.bairro = t.volunteers.neighborhoodError;
    }
    if (!Number.isInteger(Number(volCapacity)) || Number(volCapacity) < 1 || Number(volCapacity) > 50) {
      nextErrors.capacidade = t.volunteers.capacityError;
    }

    if (Object.keys(nextErrors).length > 0) {
      setVolunteerErrors(nextErrors);
      return;
    }

    setVolunteerErrors({});
    setIsSubmitting(true);
    try {
      const created = await soprapClient.createVoluntario({
        nome: volName,
        cpf: volCpf,
        telefone: volPhone,
        bairro: volNeighborhood,
        capacidade_animais: Number(volCapacity),
      });
      setShowVolunteerIntake(false);
      setVolName('');
      setVolCpf('');
      setVolPhone('');
      setVolCapacity(4);
      await loadAll();
      notify('success', t.volunteers.createdToast(created.nome));
    } catch (err) {
      setVolunteerErrors({
        form: err instanceof Error ? err.message : 'Erro ao cadastrar voluntário.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleVolunteer = async (v: VoluntarioComMetricas) => {
    setIsSubmitting(true);
    try {
      await soprapClient.toggleVoluntarioAtivo(v.id);
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao alterar status do lar.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Supply Handlers
  const handleCreateSupply = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: SupplyFormErrors = {};
    if (supDesc.trim().length < 3) {
      nextErrors.descricao = t.supplies.descError;
    }
    if (!Number.isFinite(Number(supQty)) || Number(supQty) <= 0) {
      nextErrors.quantidade = t.supplies.qtyError;
    }
    if (!Number.isFinite(Number(supPrice)) || Number(supPrice) < 0) {
      nextErrors.preco = t.supplies.priceError;
    }

    if (Object.keys(nextErrors).length > 0) {
      setSupplyErrors(nextErrors);
      return;
    }

    setSupplyErrors({});
    setIsSubmitting(true);
    try {
      await soprapClient.createMantimento({
        descricao: supDesc,
        categoria: supCat,
        quantidade: Number(supQty),
        preco_unitario: Number(supPrice),
        data_entrega: supDate,
        voluntario_id: Number(supVolunteerId),
      });
      setShowSupplyIntake(false);
      setSupDesc('');
      setSupQty(1);
      await loadAll();
      notify('success', t.supplies.createdToast);
    } catch (err) {
      setSupplyErrors({
        form: err instanceof Error ? err.message : 'Erro ao registrar mantimento.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteSupply = async (id: number) => {
    setIsSubmitting(true);
    try {
      await soprapClient.deleteMantimento(id);
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao remover mantimento.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const cpfDigitsCount = stripDigits(volCpf).length;
  const cpfIsCurrentlyValid = useMemo(() => isValidCpf(volCpf), [volCpf]);

  const jumpToVolunteerPets = (volId: number) => {
    setAnimalVolunteerFilter(volId);
    setAnimalPreset('todos');
    setActiveTab('animals');
  };

  const openQuickRescue = () => {
    setActiveTab('animals');
    setShowAnimalIntake(true);
  };

  const hasActiveAnimalFilters =
    animalPreset !== 'todos' || animalSearch.trim() !== '' || animalVolunteerFilter !== 0;

  const clearAnimalFilters = () => {
    setAnimalPreset('todos');
    setAnimalSearch('');
    setAnimalVolunteerFilter(0);
  };

  const displayedSuppliesTotal = useMemo(
    () => roundCurrency(mantimentos.reduce((sum, item) => sum + Number(item.valor_total), 0)),
    [mantimentos]
  );

  const occupancyTone = (pct: number, ativo: boolean) => {
    if (!ativo) return 'muted';
    if (pct >= 100) return 'danger';
    if (pct >= 75) return 'warning';
    return 'forest';
  };

  return (
    <div className="ledger-layout">
      {/* Left Operational Sidebar */}
      <aside className="sidebar" aria-label="Soprap">
        <div className="sidebar-brand">
          <span className="brand-wordmark">{t.brandName}</span>
          <span className="brand-tagline">{t.brandSubtitle}</span>
        </div>

        <nav className="sidebar-nav" aria-label="Navegação principal">
          <button
            type="button"
            className={`nav-link ${activeTab === 'dashboard' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <span className="nav-link-label">
              <IconOverview />
              <span>{t.tabs.dashboard}</span>
            </span>
          </button>

          <button
            type="button"
            className={`nav-link ${activeTab === 'animals' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('animals')}
          >
            <span className="nav-link-label">
              <IconAnimals />
              <span>{t.tabs.animals}</span>
            </span>
            {dashboard && <span className="nav-count num">{dashboard.total_animais}</span>}
          </button>

          <button
            type="button"
            className={`nav-link ${activeTab === 'volunteers' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('volunteers')}
          >
            <span className="nav-link-label">
              <IconHomes />
              <span>{t.tabs.volunteers}</span>
            </span>
            <span className="nav-count num">{voluntarios.length}</span>
          </button>

          <button
            type="button"
            className={`nav-link ${activeTab === 'supplies' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('supplies')}
          >
            <span className="nav-link-label">
              <IconSupplies />
              <span>{t.tabs.supplies}</span>
            </span>
            {dashboard && (
              <span className="nav-count num">{dashboard.total_entregas_mantimentos}</span>
            )}
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="utility-actions">
            <button
              type="button"
              className="utility-btn"
              onClick={() => setLocale((prev) => (prev === 'pt' ? 'en' : 'pt'))}
              aria-label={t.langToggleLabel}
            >
              <IconGlobe />
              <span>{t.langCurrent} / {t.langSwitchTo}</span>
            </button>

            {!confirmingReset ? (
              <button
                type="button"
                className="utility-btn"
                onClick={() => setConfirmingReset(true)}
              >
                <IconReset />
                <span>{t.resetDemo}</span>
              </button>
            ) : (
              <div className="reset-confirm-inline" role="group" aria-label={t.resetConfirmPrompt}>
                <span className="reset-confirm-label">{t.resetConfirmPrompt}</span>
                <div className="reset-confirm-buttons">
                  <button
                    type="button"
                    className="btn-inline-danger"
                    disabled={isSubmitting}
                    onClick={handleConfirmReset}
                  >
                    {t.resetConfirmYes}
                  </button>
                  <button
                    type="button"
                    className="btn-inline-ghost"
                    disabled={isSubmitting}
                    onClick={() => setConfirmingReset(false)}
                  >
                    {t.common.cancel}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="datasource-status">
            <span className="status-pip" aria-hidden="true" />
            <span>{runtimeMode === 'api' ? t.modeApi : t.modeDemo}</span>
          </div>
        </div>
      </aside>

      {/* Main Ledger Workspace */}
      <main className="workspace" id="main-content">
        {isInitialLoading ? (
          <div className="skeleton-workspace" aria-busy="true" aria-live="polite">
            <div className="skeleton-bar skeleton-heading" />
            <div className="skeleton-bar skeleton-subtitle" />
            <div className="skeleton-strip" />
            <div className="skeleton-table" />
          </div>
        ) : (
          <>
            {/* ==================== OVERVIEW VIEW ==================== */}
            {activeTab === 'dashboard' && dashboard && (
              <div className="view-stack">
                <header className="page-header">
                  <div className="page-header-copy">
                    <h1 className="page-title">{t.overview.title}</h1>
                    <p className="page-subtitle">{t.overview.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={openQuickRescue}
                  >
                    <IconPlus />
                    <span>{t.overview.quickRescueBtn}</span>
                  </button>
                </header>

                {/* Horizontal Ledger Summary Strip */}
                <dl className="ledger-strip">
                  <div className="ledger-cell">
                    <dt className="ledger-label">{t.overview.ledger.activeAnimals}</dt>
                    <dd className="ledger-figure num">{dashboard.animais_disponiveis}</dd>
                    <dd className="ledger-detail num">
                      {t.overview.ledger.activeSub(
                        dashboard.total_cachorros,
                        dashboard.total_gatos,
                        dashboard.total_animais
                      )}
                    </dd>
                  </div>

                  <div className="ledger-cell">
                    <dt className="ledger-label">{t.overview.ledger.adoptions}</dt>
                    <dd className="ledger-figure num">{dashboard.animais_adotados}</dd>
                    <dd className="ledger-detail num">
                      {t.overview.ledger.adoptionsSub(dashboard.taxa_adocao_pct)}
                    </dd>
                  </div>

                  <div className="ledger-cell">
                    <dt className="ledger-label">{t.overview.ledger.castration}</dt>
                    <dd className="ledger-figure num">{dashboard.taxa_castracao_pct}%</dd>
                    <dd className="ledger-detail num">
                      {t.overview.ledger.castrationSub(dashboard.fila_castracao)}
                    </dd>
                  </div>

                  <div className="ledger-cell">
                    <dt className="ledger-label">{t.overview.ledger.networkSlots}</dt>
                    <dd className="ledger-figure num">{dashboard.vagas_disponiveis_rede}</dd>
                    <dd className="ledger-detail num">
                      {t.overview.ledger.networkSlotsSub(
                        dashboard.voluntarios_ativos,
                        dashboard.capacidade_total_rede
                      )}
                    </dd>
                  </div>

                  <div className="ledger-cell">
                    <dt className="ledger-label">{t.overview.ledger.suppliesTotal}</dt>
                    <dd className="ledger-figure num">
                      {formatCurrencyBrl(dashboard.total_mantimentos_brl, locale)}
                    </dd>
                    <dd className="ledger-detail num">
                      {t.overview.ledger.suppliesSub(
                        formatCurrencyBrl(dashboard.custo_medio_por_animal_ativo_brl, locale)
                      )}
                    </dd>
                  </div>
                </dl>

                {/* Two-Column Operational Split */}
                <div className="overview-split">
                  <section className="overview-primary" aria-labelledby="heading-occupancy">
                    <div className="section-heading-row">
                      <div>
                        <h2 id="heading-occupancy" className="section-heading">
                          {t.overview.occupancyTitle}
                        </h2>
                        <p className="section-caption">{t.overview.occupancySub}</p>
                      </div>
                      <span className="section-meta num">
                        {t.overview.occupancyRateLabel(dashboard.taxa_ocupacao_rede_pct)}
                      </span>
                    </div>

                    <div className="table-scroll">
                      <table className="ledger-table">
                        <thead>
                          <tr>
                            <th scope="col">{t.overview.colVolunteer}</th>
                            <th scope="col">{t.overview.colOccupancy}</th>
                            <th scope="col" className="align-right">
                              {t.overview.colAvailability}
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {dashboard.ocupacao_voluntarios.map((v) => {
                            const tone = occupancyTone(v.taxa_ocupacao_pct, v.ativo);
                            return (
                              <tr key={v.id} className="interactive-row">
                                <td>
                                  <button
                                    type="button"
                                    className="row-jump-btn"
                                    onClick={() => jumpToVolunteerPets(v.id)}
                                  >
                                    <span className="cell-primary">
                                      {v.nome}
                                      <IconChevronRight />
                                    </span>
                                    <span className="cell-secondary">{v.bairro}</span>
                                  </button>
                                </td>
                                <td>
                                  <div className="occupancy-inline">
                                    <div className="meter-track" aria-hidden="true">
                                      <div
                                        className={`meter-fill tone-${tone}`}
                                        style={{ width: `${Math.min(100, v.taxa_ocupacao_pct)}%` }}
                                      />
                                    </div>
                                    <span className="occupancy-nums num">
                                      {t.overview.slotsCount(
                                        v.animais_abrigados,
                                        v.capacidade_animais
                                      )}
                                    </span>
                                  </div>
                                </td>
                                <td className="align-right">
                                  {!v.ativo ? (
                                    <span className="status-tag tone-muted">
                                      {t.overview.pausedStatus}
                                    </span>
                                  ) : v.vagas_disponiveis === 0 ? (
                                    <span className="status-tag tone-danger num">
                                      {t.overview.fullStatus}
                                    </span>
                                  ) : (
                                    <span className="status-tag tone-forest num">
                                      {t.overview.openSlotsStatus(v.vagas_disponiveis)}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <div className="overview-secondary">
                    <section className="ledger-block" aria-labelledby="heading-categories">
                      <div className="section-heading-row">
                        <div>
                          <h2 id="heading-categories" className="section-heading">
                            {t.overview.categoryTitle}
                          </h2>
                          <p className="section-caption">{t.overview.categorySub}</p>
                        </div>
                      </div>

                      <ul className="hairline-list">
                        {dashboard.mantimentos_por_categoria.map((c) => (
                          <li key={c.categoria} className="category-row">
                            <div className="category-row-line">
                              <span className="cell-primary">
                                {t.categories[c.categoria]}
                                <span className="category-count num">
                                  {t.overview.deliveriesCount(c.itens)}
                                </span>
                              </span>
                              <span className="category-amount num">
                                {formatCurrencyBrl(c.total_brl, locale)}{' '}
                                <span className="category-pct">({c.percentual}%)</span>
                              </span>
                            </div>
                            <div className="meter-track meter-thin" aria-hidden="true">
                              <div
                                className="meter-fill tone-forest"
                                style={{ width: `${Math.min(100, c.percentual)}%` }}
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                    </section>

                    <section className="ledger-block" aria-labelledby="heading-activity">
                      <div className="section-heading-row">
                        <div>
                          <h2 id="heading-activity" className="section-heading">
                            {t.overview.activityTitle}
                          </h2>
                          <p className="section-caption">{t.overview.activitySub}</p>
                        </div>
                      </div>

                      <ul className="hairline-list">
                        {dashboard.atividades_recentes.map((ev) => (
                          <li key={ev.id} className="activity-row">
                            <div className="activity-main">
                              <div className="activity-title-line">
                                <span
                                  className={`status-tag ${
                                    ev.kind === 'adocao'
                                      ? 'tone-forest'
                                      : ev.kind === 'mantimento'
                                        ? 'tone-warning'
                                        : 'tone-muted'
                                  }`}
                                >
                                  {t.overview.kindLabels[ev.kind]}
                                </span>
                                <span className="cell-primary">
                                  {locale === 'pt' ? ev.titlePt : ev.titleEn}
                                </span>
                              </div>
                              <div className="cell-secondary">
                                {locale === 'pt' ? ev.subtitlePt : ev.subtitleEn}
                                {ev.amountBrl !== undefined && (
                                  <span className="activity-amount num">
                                    {' '}
                                    ({formatCurrencyBrl(ev.amountBrl, locale)})
                                  </span>
                                )}
                              </div>
                            </div>
                            <time className="activity-date num" dateTime={ev.date}>
                              {formatShortDate(ev.date, locale)}
                            </time>
                          </li>
                        ))}
                      </ul>
                    </section>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== ANIMALS VIEW ==================== */}
            {activeTab === 'animals' && (
              <div className="view-stack">
                <header className="page-header">
                  <div className="page-header-copy">
                    <h1 className="page-title">{t.animals.title}</h1>
                    <p className="page-subtitle">{t.animals.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    className={showAnimalIntake ? 'btn-secondary' : 'btn-primary'}
                    aria-expanded={showAnimalIntake}
                    onClick={() => {
                      setShowAnimalIntake((prev) => !prev);
                      setAnimalErrors({});
                    }}
                  >
                    {showAnimalIntake ? <IconClose /> : <IconPlus />}
                    <span>
                      {showAnimalIntake ? t.animals.closeFormBtn : t.animals.newRescueBtn}
                    </span>
                  </button>
                </header>

                {/* Inline Collapsible Rescue Intake Panel */}
                {showAnimalIntake && (
                  <section className="intake-panel" aria-labelledby="intake-animal-heading">
                    <div className="intake-header">
                      <h2 id="intake-animal-heading" className="intake-title">
                        {t.animals.intakeTitle}
                      </h2>
                    </div>

                    <form onSubmit={handleCreateAnimal} noValidate>
                      {animalErrors.form && (
                        <p className="form-banner-error" role="alert">
                          {animalErrors.form}
                        </p>
                      )}

                      <div className="intake-grid">
                        <div className="field-group">
                          <label htmlFor="pet-name" className="field-label">
                            {t.animals.nameLabel}
                          </label>
                          <input
                            id="pet-name"
                            className="field-control"
                            value={petName}
                            onChange={(e) => {
                              setPetName(e.target.value);
                              if (animalErrors.nome) {
                                setAnimalErrors((prev) => ({ ...prev, nome: undefined }));
                              }
                            }}
                            placeholder={t.animals.namePlaceholder}
                            aria-invalid={Boolean(animalErrors.nome)}
                            aria-describedby={animalErrors.nome ? 'pet-name-err' : undefined}
                          />
                          {animalErrors.nome && (
                            <span id="pet-name-err" className="field-error" role="alert">
                              {animalErrors.nome}
                            </span>
                          )}
                        </div>

                        <div className="field-group">
                          <label htmlFor="pet-species" className="field-label">
                            {t.animals.speciesLabel}
                          </label>
                          <select
                            id="pet-species"
                            className="field-control"
                            value={petTipo}
                            onChange={(e) => setPetTipo(e.target.value as AnimalTipo)}
                          >
                            <option value="cachorro">{t.animals.species.cachorro}</option>
                            <option value="gato">{t.animals.species.gato}</option>
                          </select>
                        </div>

                        <div className="field-group">
                          <label htmlFor="pet-breed" className="field-label">
                            {t.animals.breedLabel}
                          </label>
                          <input
                            id="pet-breed"
                            className="field-control"
                            value={petBreed}
                            onChange={(e) => setPetBreed(e.target.value)}
                          />
                        </div>

                        <div className="field-group">
                          <label htmlFor="pet-age" className="field-label">
                            {t.animals.ageMonthsLabel}
                          </label>
                          <input
                            id="pet-age"
                            type="number"
                            min={0}
                            max={360}
                            className="field-control num"
                            value={petAge}
                            onChange={(e) => {
                              setPetAge(Number(e.target.value));
                              if (animalErrors.idade) {
                                setAnimalErrors((prev) => ({ ...prev, idade: undefined }));
                              }
                            }}
                            aria-invalid={Boolean(animalErrors.idade)}
                            aria-describedby={animalErrors.idade ? 'pet-age-err' : undefined}
                          />
                          {animalErrors.idade && (
                            <span id="pet-age-err" className="field-error" role="alert">
                              {animalErrors.idade}
                            </span>
                          )}
                        </div>

                        <div className="field-group span-2">
                          <label htmlFor="pet-location" className="field-label">
                            {t.animals.rescueLocLabel}
                          </label>
                          <input
                            id="pet-location"
                            className="field-control"
                            value={petRescueLoc}
                            onChange={(e) => {
                              setPetRescueLoc(e.target.value);
                              if (animalErrors.local) {
                                setAnimalErrors((prev) => ({ ...prev, local: undefined }));
                              }
                            }}
                            placeholder={t.animals.rescueLocPlaceholder}
                            aria-invalid={Boolean(animalErrors.local)}
                            aria-describedby={animalErrors.local ? 'pet-loc-err' : undefined}
                          />
                          {animalErrors.local && (
                            <span id="pet-loc-err" className="field-error" role="alert">
                              {animalErrors.local}
                            </span>
                          )}
                        </div>

                        <div className="field-group span-2">
                          <label htmlFor="pet-volunteer" className="field-label">
                            {t.animals.volunteerLabel}
                          </label>
                          <select
                            id="pet-volunteer"
                            className="field-control num"
                            value={petVolunteerId}
                            onChange={(e) => {
                              setPetVolunteerId(Number(e.target.value));
                              if (animalErrors.voluntario) {
                                setAnimalErrors((prev) => ({ ...prev, voluntario: undefined }));
                              }
                            }}
                            aria-invalid={Boolean(animalErrors.voluntario)}
                            aria-describedby={animalErrors.voluntario ? 'pet-vol-err' : undefined}
                          >
                            {voluntarios
                              .filter((v) => v.ativo)
                              .map((v) => (
                                <option
                                  key={v.id}
                                  value={v.id}
                                  disabled={v.vagas_disponiveis <= 0}
                                >
                                  {v.nome} ({v.bairro}): {v.animais_abrigados}/
                                  {v.capacidade_animais}
                                  {v.vagas_disponiveis <= 0
                                    ? ` (${t.overview.fullStatus})`
                                    : ''}
                                </option>
                              ))}
                          </select>
                          {animalErrors.voluntario && (
                            <span id="pet-vol-err" className="field-error" role="alert">
                              {animalErrors.voluntario}
                            </span>
                          )}
                        </div>

                        <div className="field-group span-full">
                          <label htmlFor="pet-notes" className="field-label">
                            {t.animals.notesLabel}
                          </label>
                          <input
                            id="pet-notes"
                            className="field-control"
                            value={petNotes}
                            onChange={(e) => setPetNotes(e.target.value)}
                            placeholder={t.animals.notesPlaceholder}
                          />
                        </div>

                        <div className="field-group span-full">
                          <label className="checkbox-field" htmlFor="pet-neutered">
                            <input
                              id="pet-neutered"
                              type="checkbox"
                              checked={petNeutered}
                              onChange={(e) => setPetNeutered(e.target.checked)}
                            />
                            <span>{t.animals.alreadyNeuteredLabel}</span>
                          </label>
                        </div>
                      </div>

                      <div className="intake-actions">
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => {
                            setShowAnimalIntake(false);
                            setAnimalErrors({});
                          }}
                        >
                          {t.common.cancel}
                        </button>
                        <button type="submit" className="btn-primary" disabled={isSubmitting}>
                          {t.animals.saveAnimalBtn}
                        </button>
                      </div>
                    </form>
                  </section>
                )}

                {/* Filter Toolbar */}
                <div className="filter-bar">
                  <div className="filter-controls-row">
                    <div className="search-field">
                      <span className="search-field-icon">
                        <IconSearch />
                      </span>
                      <input
                        type="search"
                        aria-label={t.animals.searchLabel}
                        className="field-control search-control"
                        placeholder={t.animals.searchPlaceholder}
                        value={animalSearch}
                        onChange={(e) => setAnimalSearch(e.target.value)}
                      />
                    </div>

                    <select
                      aria-label={t.animals.volunteerFilterLabel}
                      className="field-control select-compact"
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

                    {hasActiveAnimalFilters && (
                      <button
                        type="button"
                        className="text-action-btn"
                        onClick={clearAnimalFilters}
                      >
                        {t.animals.clearFilters}
                      </button>
                    )}
                  </div>

                  <div className="segmented-filters" role="group" aria-label="Filtros rápidos">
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
                        className={`segment-btn ${animalPreset === preset ? 'is-active' : ''}`}
                        onClick={() => setAnimalPreset(preset)}
                      >
                        {t.animals.filters[preset]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Animals Data Table */}
                {animais.length === 0 ? (
                  <div className="empty-ledger">
                    <p className="empty-title">{t.animals.emptyTitle}</p>
                    <p className="empty-hint">{t.animals.emptyHint}</p>
                    {hasActiveAnimalFilters && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={clearAnimalFilters}
                      >
                        {t.animals.clearFilters}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="table-scroll">
                    <table className="ledger-table">
                      <thead>
                        <tr>
                          <th scope="col">{t.animals.colAnimal}</th>
                          <th scope="col">{t.animals.colProfile}</th>
                          <th scope="col">{t.animals.colOrigin}</th>
                          <th scope="col">{t.animals.colFoster}</th>
                          <th scope="col">{t.animals.colStatus}</th>
                          <th scope="col" className="align-right">
                            {t.animals.colActions}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {animais.map((pet) => (
                          <tr key={pet.id} className={pet.adotado ? 'is-muted-row' : undefined}>
                            <td>
                              <div className="cell-primary">{pet.nome}</div>
                              <div className="cell-secondary">{pet.raca}</div>
                              {pet.observacoes && (
                                <p className="cell-note">{pet.observacoes}</p>
                              )}
                            </td>
                            <td className="num">
                              <div className="cell-primary">{t.animals.species[pet.tipo]}</div>
                              <div className="cell-secondary">
                                {t.common.months(pet.idade_meses)}
                              </div>
                            </td>
                            <td>
                              <span className="cell-secondary-ink">{pet.local_resgate}</span>
                            </td>
                            <td>
                              <div className="cell-primary">{pet.voluntario_nome}</div>
                              <div className="cell-secondary">{pet.voluntario_bairro}</div>
                            </td>
                            <td>
                              <div className="status-stack">
                                {pet.adotado ? (
                                  <span className="status-tag tone-muted num">
                                    {t.animals.adoptedOn(
                                      formatShortDate(pet.data_adocao, locale)
                                    )}
                                  </span>
                                ) : (
                                  <span className="status-tag tone-forest">
                                    {t.animals.inFoster}
                                  </span>
                                )}
                                {pet.castrado ? (
                                  <span className="status-tag tone-forest">
                                    {t.animals.neutered}
                                  </span>
                                ) : (
                                  <span className="status-tag tone-warning">
                                    {t.animals.notNeutered}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="align-right">
                              <div className="row-actions">
                                {!pet.adotado && (
                                  <button
                                    type="button"
                                    className="btn-row-primary"
                                    disabled={isSubmitting}
                                    onClick={() => handleAdopt(pet)}
                                  >
                                    {t.animals.adoptBtn}
                                  </button>
                                )}
                                {!pet.castrado && (
                                  <button
                                    type="button"
                                    className="btn-row-secondary"
                                    disabled={isSubmitting}
                                    onClick={() => handleNeuter(pet)}
                                  >
                                    {t.animals.neuterBtn}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="btn-icon-delete"
                                  disabled={isSubmitting}
                                  aria-label={`${t.common.delete}: ${pet.nome}`}
                                  title={t.common.delete}
                                  onClick={() => handleDeleteAnimal(pet)}
                                >
                                  <IconTrash />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* ==================== VOLUNTEERS VIEW ==================== */}
            {activeTab === 'volunteers' && (
              <div className="view-stack">
                <header className="page-header">
                  <div className="page-header-copy">
                    <h1 className="page-title">{t.volunteers.title}</h1>
                    <p className="page-subtitle">{t.volunteers.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    className={showVolunteerIntake ? 'btn-secondary' : 'btn-primary'}
                    aria-expanded={showVolunteerIntake}
                    onClick={() => {
                      setShowVolunteerIntake((prev) => !prev);
                      setVolunteerErrors({});
                    }}
                  >
                    {showVolunteerIntake ? <IconClose /> : <IconPlus />}
                    <span>
                      {showVolunteerIntake
                        ? t.volunteers.closeFormBtn
                        : t.volunteers.newVolunteerBtn}
                    </span>
                  </button>
                </header>

                {/* Inline Collapsible Volunteer Intake Panel */}
                {showVolunteerIntake && (
                  <section className="intake-panel" aria-labelledby="intake-volunteer-heading">
                    <div className="intake-header">
                      <h2 id="intake-volunteer-heading" className="intake-title">
                        {t.volunteers.intakeTitle}
                      </h2>
                    </div>

                    <form onSubmit={handleCreateVolunteer} noValidate>
                      {volunteerErrors.form && (
                        <p className="form-banner-error" role="alert">
                          {volunteerErrors.form}
                        </p>
                      )}

                      <div className="intake-grid">
                        <div className="field-group span-2">
                          <label htmlFor="vol-name" className="field-label">
                            {t.volunteers.nameLabel}
                          </label>
                          <input
                            id="vol-name"
                            className="field-control"
                            value={volName}
                            onChange={(e) => {
                              setVolName(e.target.value);
                              if (volunteerErrors.nome) {
                                setVolunteerErrors((prev) => ({ ...prev, nome: undefined }));
                              }
                            }}
                            placeholder={t.volunteers.namePlaceholder}
                            aria-invalid={Boolean(volunteerErrors.nome)}
                            aria-describedby={volunteerErrors.nome ? 'vol-name-err' : undefined}
                          />
                          {volunteerErrors.nome && (
                            <span id="vol-name-err" className="field-error" role="alert">
                              {volunteerErrors.nome}
                            </span>
                          )}
                        </div>

                        <div className="field-group span-2">
                          <div className="field-label-split">
                            <label htmlFor="vol-cpf" className="field-label">
                              {t.volunteers.cpfLabel}
                            </label>
                            <button
                              type="button"
                              className="text-action-inline"
                              onClick={() => {
                                setVolCpf(generateValidCpf());
                                setVolunteerErrors((prev) => ({ ...prev, cpf: undefined }));
                              }}
                            >
                              {t.volunteers.generateCpfBtn}
                            </button>
                          </div>
                          <input
                            id="vol-cpf"
                            className="field-control num"
                            value={volCpf}
                            onChange={(e) => {
                              setVolCpf(formatCpf(e.target.value));
                              if (volunteerErrors.cpf) {
                                setVolunteerErrors((prev) => ({ ...prev, cpf: undefined }));
                              }
                            }}
                            placeholder="000.000.000-00"
                            maxLength={14}
                            aria-invalid={Boolean(volunteerErrors.cpf)}
                            aria-describedby="vol-cpf-status"
                          />
                          {volunteerErrors.cpf ? (
                            <span id="vol-cpf-status" className="field-error" role="alert">
                              {volunteerErrors.cpf}
                            </span>
                          ) : (
                            cpfDigitsCount > 0 && (
                              <span
                                id="vol-cpf-status"
                                className={`field-hint ${
                                  cpfIsCurrentlyValid ? 'is-valid' : 'is-invalid'
                                }`}
                              >
                                {cpfIsCurrentlyValid ? t.volunteers.cpfValid : t.volunteers.cpfInvalid}
                              </span>
                            )
                          )}
                        </div>

                        <div className="field-group">
                          <label htmlFor="vol-phone" className="field-label">
                            {t.volunteers.phoneLabel}
                          </label>
                          <input
                            id="vol-phone"
                            className="field-control num"
                            value={volPhone}
                            onChange={(e) => {
                              setVolPhone(formatPhone(e.target.value));
                              if (volunteerErrors.telefone) {
                                setVolunteerErrors((prev) => ({ ...prev, telefone: undefined }));
                              }
                            }}
                            placeholder={t.volunteers.phonePlaceholder}
                            aria-invalid={Boolean(volunteerErrors.telefone)}
                            aria-describedby={
                              volunteerErrors.telefone ? 'vol-phone-err' : undefined
                            }
                          />
                          {volunteerErrors.telefone && (
                            <span id="vol-phone-err" className="field-error" role="alert">
                              {volunteerErrors.telefone}
                            </span>
                          )}
                        </div>

                        <div className="field-group">
                          <label htmlFor="vol-neighborhood" className="field-label">
                            {t.volunteers.neighborhoodLabel}
                          </label>
                          <input
                            id="vol-neighborhood"
                            list="apucarana-bairros"
                            className="field-control"
                            value={volNeighborhood}
                            onChange={(e) => {
                              setVolNeighborhood(e.target.value);
                              if (volunteerErrors.bairro) {
                                setVolunteerErrors((prev) => ({ ...prev, bairro: undefined }));
                              }
                            }}
                            aria-invalid={Boolean(volunteerErrors.bairro)}
                            aria-describedby={
                              volunteerErrors.bairro ? 'vol-bairro-err' : undefined
                            }
                          />
                          <datalist id="apucarana-bairros">
                            {APUCARANA_NEIGHBORHOODS.map((b) => (
                              <option key={b} value={b} />
                            ))}
                          </datalist>
                          {volunteerErrors.bairro && (
                            <span id="vol-bairro-err" className="field-error" role="alert">
                              {volunteerErrors.bairro}
                            </span>
                          )}
                        </div>

                        <div className="field-group span-2">
                          <label htmlFor="vol-capacity" className="field-label">
                            {t.volunteers.capacityLabel}
                          </label>
                          <input
                            id="vol-capacity"
                            type="number"
                            min={1}
                            max={50}
                            className="field-control num"
                            value={volCapacity}
                            onChange={(e) => {
                              setVolCapacity(Number(e.target.value));
                              if (volunteerErrors.capacidade) {
                                setVolunteerErrors((prev) => ({
                                  ...prev,
                                  capacidade: undefined,
                                }));
                              }
                            }}
                            aria-invalid={Boolean(volunteerErrors.capacidade)}
                            aria-describedby={
                              volunteerErrors.capacidade ? 'vol-cap-err' : undefined
                            }
                          />
                          {volunteerErrors.capacidade && (
                            <span id="vol-cap-err" className="field-error" role="alert">
                              {volunteerErrors.capacidade}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="intake-actions">
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => {
                            setShowVolunteerIntake(false);
                            setVolunteerErrors({});
                          }}
                        >
                          {t.common.cancel}
                        </button>
                        <button type="submit" className="btn-primary" disabled={isSubmitting}>
                          {t.volunteers.saveVolunteerBtn}
                        </button>
                      </div>
                    </form>
                  </section>
                )}

                {/* Volunteers Data Table */}
                {voluntarios.length === 0 ? (
                  <div className="empty-ledger">
                    <p className="empty-title">{t.volunteers.emptyTitle}</p>
                  </div>
                ) : (
                  <div className="table-scroll">
                    <table className="ledger-table">
                      <thead>
                        <tr>
                          <th scope="col">{t.volunteers.colVolunteer}</th>
                          <th scope="col">{t.volunteers.colContact}</th>
                          <th scope="col">{t.volunteers.colOccupancy}</th>
                          <th scope="col">{t.volunteers.colHistory}</th>
                          <th scope="col">{t.volunteers.colStatus}</th>
                          <th scope="col" className="align-right">
                            {t.volunteers.colActions}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {voluntarios.map((v) => {
                          const tone = occupancyTone(v.taxa_ocupacao_pct, v.ativo);
                          return (
                            <tr key={v.id} className={!v.ativo ? 'is-muted-row' : undefined}>
                              <td>
                                <div className="cell-primary">{v.nome}</div>
                                <div className="cell-secondary num">{v.cpf}</div>
                              </td>
                              <td>
                                <div className="cell-primary">{v.bairro}</div>
                                <div className="cell-secondary num">{v.telefone}</div>
                              </td>
                              <td>
                                <div className="occupancy-inline">
                                  <div className="meter-track" aria-hidden="true">
                                    <div
                                      className={`meter-fill tone-${tone}`}
                                      style={{ width: `${Math.min(100, v.taxa_ocupacao_pct)}%` }}
                                    />
                                  </div>
                                  <span className="occupancy-nums num">
                                    {v.animais_abrigados}/{v.capacidade_animais} (
                                    {v.taxa_ocupacao_pct}%)
                                  </span>
                                </div>
                                <div className="cell-secondary num">
                                  {v.vagas_disponiveis === 0
                                    ? t.overview.fullStatus
                                    : t.overview.openSlotsStatus(v.vagas_disponiveis)}
                                </div>
                              </td>
                              <td className="num">
                                <div className="cell-primary">
                                  {t.volunteers.adoptedHistoryCount(v.historico_adotados)}
                                </div>
                                <div className="cell-secondary">
                                  {t.volunteers.suppliesReceivedSub(
                                    formatCurrencyBrl(v.total_mantimentos_brl, locale)
                                  )}
                                </div>
                              </td>
                              <td>
                                <span
                                  className={`status-tag ${
                                    v.ativo ? 'tone-forest' : 'tone-muted'
                                  }`}
                                >
                                  {v.ativo
                                    ? t.volunteers.activeBadge
                                    : t.volunteers.inactiveBadge}
                                </span>
                              </td>
                              <td className="align-right">
                                <div className="row-actions">
                                  <button
                                    type="button"
                                    className="btn-row-secondary num"
                                    onClick={() => jumpToVolunteerPets(v.id)}
                                  >
                                    {t.volunteers.viewPetsBtn} (
                                    {v.animais_abrigados + v.historico_adotados})
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-row-secondary"
                                    disabled={isSubmitting}
                                    onClick={() => handleToggleVolunteer(v)}
                                  >
                                    {v.ativo
                                      ? t.volunteers.deactivateBtn
                                      : t.volunteers.activateBtn}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* ==================== SUPPLIES VIEW ==================== */}
            {activeTab === 'supplies' && (
              <div className="view-stack">
                <header className="page-header">
                  <div className="page-header-copy">
                    <h1 className="page-title">{t.supplies.title}</h1>
                    <p className="page-subtitle">{t.supplies.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    className={showSupplyIntake ? 'btn-secondary' : 'btn-primary'}
                    aria-expanded={showSupplyIntake}
                    onClick={() => {
                      setShowSupplyIntake((prev) => !prev);
                      setSupplyErrors({});
                    }}
                  >
                    {showSupplyIntake ? <IconClose /> : <IconPlus />}
                    <span>
                      {showSupplyIntake ? t.supplies.closeFormBtn : t.supplies.newSupplyBtn}
                    </span>
                  </button>
                </header>

                {/* Inline Collapsible Supply Intake Panel */}
                {showSupplyIntake && (
                  <section className="intake-panel" aria-labelledby="intake-supply-heading">
                    <div className="intake-header">
                      <h2 id="intake-supply-heading" className="intake-title">
                        {t.supplies.intakeTitle}
                      </h2>
                    </div>

                    <form onSubmit={handleCreateSupply} noValidate>
                      {supplyErrors.form && (
                        <p className="form-banner-error" role="alert">
                          {supplyErrors.form}
                        </p>
                      )}

                      <div className="intake-grid">
                        <div className="field-group span-2">
                          <label htmlFor="sup-desc" className="field-label">
                            {t.supplies.descLabel}
                          </label>
                          <input
                            id="sup-desc"
                            className="field-control"
                            value={supDesc}
                            onChange={(e) => {
                              setSupDesc(e.target.value);
                              if (supplyErrors.descricao) {
                                setSupplyErrors((prev) => ({ ...prev, descricao: undefined }));
                              }
                            }}
                            placeholder={t.supplies.descPlaceholder}
                            aria-invalid={Boolean(supplyErrors.descricao)}
                            aria-describedby={supplyErrors.descricao ? 'sup-desc-err' : undefined}
                          />
                          {supplyErrors.descricao && (
                            <span id="sup-desc-err" className="field-error" role="alert">
                              {supplyErrors.descricao}
                            </span>
                          )}
                        </div>

                        <div className="field-group">
                          <label htmlFor="sup-cat" className="field-label">
                            {t.supplies.catLabel}
                          </label>
                          <select
                            id="sup-cat"
                            className="field-control"
                            value={supCat}
                            onChange={(e) => setSupCat(e.target.value as MantimentoCategoria)}
                          >
                            {(
                              ['Ração', 'Medicamento', 'Higiene', 'Outros'] as MantimentoCategoria[]
                            ).map((c) => (
                              <option key={c} value={c}>
                                {t.categories[c]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="field-group">
                          <label htmlFor="sup-date" className="field-label">
                            {t.supplies.dateLabel}
                          </label>
                          <input
                            id="sup-date"
                            type="date"
                            className="field-control num"
                            value={supDate}
                            onChange={(e) => setSupDate(e.target.value)}
                          />
                        </div>

                        <div className="field-group">
                          <label htmlFor="sup-qty" className="field-label">
                            {t.supplies.qtyLabel}
                          </label>
                          <input
                            id="sup-qty"
                            type="number"
                            step="0.5"
                            min="0.5"
                            className="field-control num"
                            value={supQty}
                            onChange={(e) => {
                              setSupQty(Number(e.target.value));
                              if (supplyErrors.quantidade) {
                                setSupplyErrors((prev) => ({ ...prev, quantidade: undefined }));
                              }
                            }}
                            aria-invalid={Boolean(supplyErrors.quantidade)}
                            aria-describedby={supplyErrors.quantidade ? 'sup-qty-err' : undefined}
                          />
                          {supplyErrors.quantidade && (
                            <span id="sup-qty-err" className="field-error" role="alert">
                              {supplyErrors.quantidade}
                            </span>
                          )}
                        </div>

                        <div className="field-group">
                          <label htmlFor="sup-price" className="field-label">
                            {t.supplies.unitPriceLabel}
                          </label>
                          <input
                            id="sup-price"
                            type="number"
                            step="0.01"
                            min="0"
                            className="field-control num"
                            value={supPrice}
                            onChange={(e) => {
                              setSupPrice(Number(e.target.value));
                              if (supplyErrors.preco) {
                                setSupplyErrors((prev) => ({ ...prev, preco: undefined }));
                              }
                            }}
                            aria-invalid={Boolean(supplyErrors.preco)}
                            aria-describedby={supplyErrors.preco ? 'sup-price-err' : undefined}
                          />
                          {supplyErrors.preco && (
                            <span id="sup-price-err" className="field-error" role="alert">
                              {supplyErrors.preco}
                            </span>
                          )}
                        </div>

                        <div className="field-group span-2">
                          <label htmlFor="sup-volunteer" className="field-label">
                            {t.supplies.volunteerLabel}
                          </label>
                          <select
                            id="sup-volunteer"
                            className="field-control"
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
                      </div>

                      <div className="intake-actions intake-actions-split">
                        <div className="calculated-total">
                          <span className="calculated-total-label">
                            {t.supplies.totalPreviewLabel}:
                          </span>
                          <strong className="calculated-total-value num">
                            {formatCurrencyBrl(
                              roundCurrency(Math.max(0, Number(supQty)) * Math.max(0, Number(supPrice))),
                              locale
                            )}
                          </strong>
                        </div>

                        <div className="intake-buttons-right">
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => {
                              setShowSupplyIntake(false);
                              setSupplyErrors({});
                            }}
                          >
                            {t.common.cancel}
                          </button>
                          <button type="submit" className="btn-primary" disabled={isSubmitting}>
                            {t.supplies.saveSupplyBtn}
                          </button>
                        </div>
                      </div>
                    </form>
                  </section>
                )}

                {/* Cumulative Foster Spend Ledger Strip (Filterable) */}
                <section aria-label={t.supplies.summaryByVolunteer}>
                  <h2 className="subledger-heading">{t.supplies.summaryByVolunteer}</h2>
                  <div className="volunteer-spend-strip">
                    {voluntarios.map((v) => {
                      const selected = supplyVolunteerFilter === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          className={`spend-cell ${selected ? 'is-selected' : ''}`}
                          onClick={() =>
                            setSupplyVolunteerFilter((prev) => (prev === v.id ? 0 : v.id))
                          }
                        >
                          <span className="spend-cell-name">{v.nome}</span>
                          <span className="spend-cell-meta num">
                            {v.bairro}, {t.overview.deliveriesCount(v.qtd_entregas_mantimentos)}
                          </span>
                          <span className="spend-cell-amount num">
                            {formatCurrencyBrl(v.total_mantimentos_brl, locale)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Supplies Filter Toolbar */}
                <div className="filter-bar filter-bar-inline">
                  <div className="filter-controls-row">
                    <label htmlFor="supply-vol-filter" className="inline-filter-label">
                      {t.supplies.filterByVolunteer}
                    </label>
                    <select
                      id="supply-vol-filter"
                      className="field-control select-compact"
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

                  <div className="filtered-sum">
                    <span>{t.supplies.filteredTotalLabel}:</span>
                    <strong className="num">
                      {formatCurrencyBrl(displayedSuppliesTotal, locale)}
                    </strong>
                  </div>
                </div>

                {/* Supplies Data Table */}
                {mantimentos.length === 0 ? (
                  <div className="empty-ledger">
                    <p className="empty-title">{t.supplies.emptyTitle}</p>
                    <p className="empty-hint">{t.supplies.emptyHint}</p>
                    {supplyVolunteerFilter !== 0 && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => setSupplyVolunteerFilter(0)}
                      >
                        {t.supplies.allVolunteers}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="table-scroll">
                    <table className="ledger-table">
                      <thead>
                        <tr>
                          <th scope="col">{t.supplies.colDate}</th>
                          <th scope="col">{t.supplies.colItem}</th>
                          <th scope="col">{t.supplies.colCategory}</th>
                          <th scope="col">{t.supplies.colVolunteer}</th>
                          <th scope="col" className="align-right">
                            {t.supplies.colQty}
                          </th>
                          <th scope="col" className="align-right">
                            {t.supplies.colUnit}
                          </th>
                          <th scope="col" className="align-right">
                            {t.supplies.colTotal}
                          </th>
                          <th scope="col" className="align-right">
                            {t.supplies.colActions}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {mantimentos.map((m) => (
                          <tr key={m.id}>
                            <td className="num nowrap">
                              {formatShortDate(m.data_entrega, locale)}
                            </td>
                            <td>
                              <span className="cell-primary">{m.descricao}</span>
                            </td>
                            <td>
                              <span
                                className={`status-tag ${
                                  m.categoria === 'Medicamento'
                                    ? 'tone-warning'
                                    : m.categoria === 'Ração'
                                      ? 'tone-forest'
                                      : 'tone-muted'
                                }`}
                              >
                                {t.categories[m.categoria]}
                              </span>
                            </td>
                            <td>
                              <div className="cell-primary">{m.voluntario_nome}</div>
                              <div className="cell-secondary">{m.voluntario_bairro}</div>
                            </td>
                            <td className="align-right num">{m.quantidade}</td>
                            <td className="align-right num nowrap">
                              {formatCurrencyBrl(m.preco_unitario, locale)}
                            </td>
                            <td className="align-right num nowrap cell-strong">
                              {formatCurrencyBrl(m.valor_total, locale)}
                            </td>
                            <td className="align-right">
                              <button
                                type="button"
                                className="btn-icon-delete"
                                disabled={isSubmitting}
                                aria-label={`${t.common.delete}: ${m.descricao}`}
                                title={t.common.delete}
                                onClick={() => handleDeleteSupply(m.id)}
                              >
                                <IconTrash />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Status Toast */}
      {toast && (
        <div className={`toast-notice ${toast.kind}`} role="status" aria-live="polite">
          {toast.kind === 'success' && <IconCheck />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
