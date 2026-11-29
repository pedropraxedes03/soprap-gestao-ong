# 🐾 SOPRAP — Sistema de Gestão de Lares Temporários, Resgates e Mantimentos

[![CI & GitHub Pages](https://img.shields.io/badge/CI%20%26%20Pages-GitHub%20Actions-0F766E?logo=githubactions&logoColor=white)](./.github/workflows/ci-and-pages.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7%20Strict-3178C6?logo=typescript&logoColor=white)](./tsconfig.json)
[![React + Vite](https://img.shields.io/badge/React%2019-Vite%206-646CFF?logo=react&logoColor=white)](./vite.config.ts)
[![Node.js + SQLite](https://img.shields.io/badge/API%20REST-Node%2024%20%2B%20SQLite-339933?logo=nodedotjs&logoColor=white)](./server/sqliteRepo.ts)
[![SQL Showcase](https://img.shields.io/badge/Database-PostgreSQL%20%7C%20Oracle%20APEX-F80000?logo=postgresql&logoColor=white)](./sql)
[![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg)](./LICENSE)

> **🇧🇷 Português** | **[🇺🇸 Read in English below](#-english-overview)**

Sistema **Full-Stack & Banco de Dados Relacional** concebido a partir de um problema real mapeado durante a graduação em **Ciência da Computação na UNESPAR (Apucarana/PR)** para a **ONG SOPRAP (Sociedade Protetora dos Animais de Apucarana)**.

Diferente de abrigos convencionais, a SOPRAP não possui uma sede física única de canil/gatil: sua operação depende de uma **rede descentralizada de voluntários (lares temporários)** espalhados pelos bairros de Apucarana que acolhem **cães e gatos resgatados** até a castração e adoção responsável, recebendo **mantimentos (ração, medicamentos e itens de higiene)** custeados e auditados pela ONG.

---

## ✨ Destaques de Engenharia & Arquitetura Dual-Mode

Para facilitar tanto a avaliação técnica local quanto testes imediatos por recrutadores via **GitHub Pages**, a aplicação opera automaticamente em **dois modos transparentes**:

1. **Modo Full-Stack (`npm run dev` / `npm run start:api`)**:
   - Servidor REST em **Node.js + TypeScript** utilizando o motor relacional nativo `node:sqlite` (`DatabaseSync`, sem dependências binárias C++ externas) com integridade referencial (`PRAGMA foreign_keys = ON`), constraints e transações ACID.
2. **Modo Live Demo Estático (GitHub Pages)**:
   - Quando hospedado estaticamente (sem servidor `/api`), o cliente de dados (`src/services/dataClient.ts`) detecta automaticamente o ambiente e faz fallback para um **motor de persistência em navegador (`localStorage`)** pré-populado com dados realistas de Apucarana/PR, preservando **100% das regras de negócio** (validação de CPF Módulo-11, trava de capacidade por lar temporário, cálculo de KPIs e botão de *Restaurar Demo*).
3. **Interface Bilíngue (`PT-BR` / `EN`)**:
   - Alternância instantânea de idioma no cabeçalho, painel executivo de KPIs, barras de ocupação dos lares temporários, filtros rápidos (`listar_cachorros`, `listar_gatos`, `foi_adotado`, fila de castração) e ações de **um clique** para registrar adoção e castração.

---

## 📐 Modelagem de Engenharia de Software (UML & MER)

Os diagramas abaixo refletem fielmente a especificação de domínio da ONG SOPRAP:

### 1. Diagrama de Entidade-Relacionamento (MER — 3ª Forma Normal)

```mermaid
erDiagram
    VOLUNTARIO ||--o{ ANIMAL : "acolhe em lar temporario"
    VOLUNTARIO ||--o{ MANTIMENTO : "recebe insumos"

    VOLUNTARIO {
        int id PK
        varchar nome
        char cpf UK "Formato 000.000.000-00 (Modulo-11)"
        varchar telefone
        varchar bairro
        int capacidade_animais "CHECK >= 1"
        boolean ativo
        timestamptz criado_em
    }

    ANIMAL {
        int id PK
        varchar nome
        varchar tipo "cachorro | gato"
        varchar raca
        int idade_meses
        boolean castrado
        boolean adotado
        date data_adocao "NULL enquanto disponivel"
        varchar local_resgate
        text observacoes
        int voluntario_id FK
        timestamptz criado_em
    }

    MANTIMENTO {
        int id PK
        varchar descricao
        varchar categoria "Racao | Medicamento | Higiene | Outros"
        numeric quantidade "CHECK > 0"
        numeric preco_unitario "CHECK >= 0"
        numeric valor_total "GENERATED (quantidade * preco_unitario)"
        date data_entrega
        int voluntario_id FK
    }
```

### 2. Diagrama de Classes de Domínio (UML)

```mermaid
classDiagram
    class Voluntario {
        +number id
        +string nome
        +string cpf
        +string telefone
        +string bairro
        +number capacidade_animais
        +boolean ativo
        +validarCpfModulo11() boolean
        +vagasDisponiveis() number
    }

    class Animal {
        +number id
        +string nome
        +AnimalTipo tipo
        +string raca
        +number idade_meses
        +boolean castrado
        +boolean adotado
        +string data_adocao
        +string local_resgate
        +number voluntario_id
        +foi_adotado() boolean
        +registrarAdocao(data) void
        +marcarCastracao() void
    }

    class Mantimento {
        +number id
        +string descricao
        +MantimentoCategoria categoria
        +number quantidade
        +number preco_unitario
        +number valor_total
        +string data_entrega
        +number voluntario_id
        +calcularValorTotal() number
    }

    class SoprapService {
        +listar_cachorros() Animal[]
        +listar_gatos() Animal[]
        +alocarResgate(animal, voluntarioId) Animal
        +registrarEntregaMantimento(mantimento) Mantimento
        +calcularIndicadoresDashboard() DashboardSummary
    }

    Voluntario "1" --> "0..*" Animal : abriga
    Voluntario "1" --> "0..*" Mantimento : recebe
    SoprapService ..> Voluntario : gerencia
    SoprapService ..> Animal : controla
    SoprapService ..> Mantimento : audita
```

### 3. Diagrama de Sequência — Registro de Resgate com Validação de Vagas e Adoção

```mermaid
sequenceDiagram
    actor Coord as Coordenador SOPRAP
    participant UI as React Frontend
    participant API as REST API / Domain Rules
    participant DB as Banco Relacional (SQL)

    Coord->>UI: Preenche "Registrar Resgate" ( Animal + Voluntário )
    UI->>API: POST /api/animals
    API->>DB: Consulta capacidade_animais e animais ativos (adotado = false)
    alt Lar temporário com vaga disponível
        API->>DB: INSERT INTO animal (...)
        DB-->>API: Registro persistido
        API-->>UI: 201 Created (Animal vinculado ao lar)
        UI-->>Coord: Atualiza ocupação e KPIs
    else Capacidade máxima atingida
        API-->>UI: 409 Conflict (Capacidade máxima atingida)
        UI-->>Coord: Exibe alerta orientando escolha de outro lar
    end

    Coord->>UI: Clica em "Registrar Adoção"
    UI->>API: POST /api/animals/:id/adopt
    API->>DB: UPDATE animal SET adotado = true, data_adocao = CURRENT_DATE
    DB-->>API: Vaga liberada automaticamente no lar temporário
    API-->>UI: 200 OK
```

---

## 🗄️ Vitrine de Especialista em Banco de Dados (`/sql`)

A pasta [`/sql`](./sql) contém scripts SQL prontos para SGBDs corporativos (**PostgreSQL 15+** e notas de equivalência direta para **Oracle Database 19c+ / Oracle APEX**):

| Arquivo | Conteúdo Técnico |
| :--- | :--- |
| [`sql/01_schema_postgresql_oracle.sql`](./sql/01_schema_postgresql_oracle.sql) | DDL normalizado com PKs, FKs (`ON DELETE RESTRICT`), `CHECK` constraints de domínio, colunas computadas (`GENERATED ALWAYS AS`), índices parciais (`WHERE adotado = FALSE`) e **Trigger PL/pgSQL** `trg_validar_capacidade_voluntario` com lock `FOR UPDATE` prevenindo superlotação de lares temporários. |
| [`sql/02_seed_apucarana.sql`](./sql/02_seed_apucarana.sql) | Carga realista de Apucarana/PR com CPFs matematicamente válidos da 9ª Região Fiscal (Paraná), bairros autênticos e histórico de resgates, castrações, adoções e insumos. |
| [`sql/03_analytics_queries.sql`](./sql/03_analytics_queries.sql) | Views analíticas (`vw_ocupacao_lares_temporarios`, `vw_custo_mensal_por_voluntario`, `vw_taxa_adocao_castracao`) explorando **CTEs**, agregação condicional `FILTER`, `GROUP BY ROLLUP` e **Window Functions** (`SUM() OVER`, `DENSE_RANK() OVER`). |

---

## 🚀 Como Executar Localmente

### Pré-requisitos
- **Node.js 22.5+** (recomendado **Node.js 24 LTS**, que já inclui `node:sqlite` nativamente).

```bash
# 1. Instalar dependências
npm install

# 2. Rodar em modo Full-Stack (API REST na porta 3001 + Vite UI na porta 5173)
npm run dev

# 3. Executar suíte de testes automatizados (Unitários + Integração HTTP/SQLite)
npm test

# 4. Gerar bundle otimizado de produção (compatível com GitHub Pages)
npm run build
```

### Principais Endpoints REST (`/api`)

| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Status da API e motor SQLite |
| `GET` | `/api/dashboard` | KPIs consolidados, ocupação dos lares, custos por categoria e linha do tempo |
| `GET` | `/api/volunteers` | Lista voluntários com métricas calculadas de vagas e mantimentos |
| `POST` | `/api/volunteers` | Cadastra voluntário validando CPF Módulo-11 e unicidade |
| `PATCH` | `/api/volunteers/:id/toggle` | Ativa/pausa lar temporário (bloqueia inativação se houver pets acolhidos) |
| `GET` | `/api/animals` | Filtra por `preset` (`cachorros`, `gatos`, `disponiveis`, `adotados`, `nao_castrados`), `search` e `voluntario_id` |
| `POST` | `/api/animals` | Registra resgate validando capacidade disponível no lar temporário |
| `POST` | `/api/animals/:id/adopt` | Registra adoção responsável e libera vaga no lar temporário |
| `POST` | `/api/animals/:id/neuter` | Confirma castração no prontuário do animal |
| `GET` / `POST` | `/api/supplies` | Lista e registra entregas de mantimentos vinculadas a um voluntário |
| `POST` | `/api/reset` | Restaura os dados iniciais de demonstração |

---

## 🇺🇸 English Overview

**SOPRAP NGO Management System** is a Full-Stack & Relational Database application originally modeled during **Pedro Praxedes's Computer Science degree at UNESPAR (Apucarana, Paraná, Brazil)** for **ONG SOPRAP (*Sociedade Protetora dos Animais de Apucarana*)**.

Because SOPRAP operates **without a single centralized physical shelter**, the NGO relies on a distributed network of **foster volunteers (*lares temporários*)** who shelter rescued **dogs and cats** and receive **donated supplies (*mantimentos*)** tracked by the organization.

### Key Engineering Capabilities
- **Seamless Dual-Mode Execution**:
  - **Full-Stack Mode (`npm run dev`)**: Node.js 24 REST API backed by native `node:sqlite` relational storage with foreign-key enforcement.
  - **Zero-Setup Static Demo Mode (GitHub Pages)**: Automatically falls back to a pre-seeded browser persistence store (`localStorage`) sharing the exact same TypeScript domain rules—allowing recruiters to create volunteers, register rescues, mark adoptions, and log supplies right in the browser!
- **Strict Domain Rules**: Official Brazilian CPF Modulo-11 checksum validation, automatic foster-home capacity enforcement (with slot release upon adoption), spay/neuter queue tracking, and real-time financial ledger per volunteer.
- **Enterprise SQL Showcase (`/sql`)**: Normalized 3NF PostgreSQL & Oracle APEX DDL, PL/pgSQL capacity triggers, CTEs, `ROLLUP` aggregations, and window functions.

---

## 👤 Autor / Author

**Pedro Praxedes** (`pedropraxedes03`)
- Bacharelado em Ciência da Computação — **UNESPAR (Apucarana/PR)**
- Especialista em Banco de Dados & **Oracle APEX Certified Professional**
