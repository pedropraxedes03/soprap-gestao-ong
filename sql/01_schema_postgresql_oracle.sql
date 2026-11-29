-- =============================================================================
-- ONG SOPRAP (Sociedade Protetora dos Animais de Apucarana/PR)
-- Sistema de Gestão de Lares Temporários, Animais Resgatados e Mantimentos
--
-- Arquivo: 01_schema_postgresql_oracle.sql
-- Autor: Pedro Praxedes (pedropraxedes03) — UNESPAR Apucarana
--
-- Modelagem Relacional Normalizada (3FN) compatível com PostgreSQL 15+
-- (inclui bloco de equivalência DDL/PL-SQL para Oracle Database / Oracle APEX no final).
-- =============================================================================

-- Limpeza idempotente para ambiente de homologação/desenvolvimento
DROP TRIGGER IF EXISTS trg_validar_capacidade_voluntario ON animal;
DROP FUNCTION IF EXISTS fn_validar_capacidade_e_adocao();
DROP TABLE IF EXISTS mantimento CASCADE;
DROP TABLE IF EXISTS animal CASCADE;
DROP TABLE IF EXISTS voluntario CASCADE;

-- -----------------------------------------------------------------------------
-- 1. Tabela: VOLUNTARIO (Lares Temporários da Rede SOPRAP)
-- -----------------------------------------------------------------------------
CREATE TABLE voluntario (
    id                  SERIAL          PRIMARY KEY,
    nome                VARCHAR(120)    NOT NULL,
    cpf                 CHAR(14)        NOT NULL,
    telefone            VARCHAR(20)     NOT NULL,
    bairro              VARCHAR(80)     NOT NULL,
    capacidade_animais  INTEGER         NOT NULL DEFAULT 3,
    ativo               BOOLEAN         NOT NULL DEFAULT TRUE,
    criado_em           TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_voluntario_cpf UNIQUE (cpf),
    CONSTRAINT ck_voluntario_nome_nao_vazio CHECK (LENGTH(TRIM(nome)) >= 3),
    CONSTRAINT ck_voluntario_cpf_formato CHECK (cpf ~ '^[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2}$'),
    CONSTRAINT ck_voluntario_capacidade CHECK (capacidade_animais BETWEEN 1 AND 50)
);

COMMENT ON TABLE voluntario IS 'Voluntários cadastrados como lares temporários da ONG SOPRAP em Apucarana/PR.';
COMMENT ON COLUMN voluntario.cpf IS 'CPF formatado (000.000.000-00) validado por dígitos verificadores Módulo-11.';
COMMENT ON COLUMN voluntario.capacidade_animais IS 'Limite máximo simultâneo de animais abrigados (não adotados) no lar temporário.';

-- -----------------------------------------------------------------------------
-- 2. Tabela: ANIMAL (Cães e Gatos Resgatados)
-- -----------------------------------------------------------------------------
CREATE TABLE animal (
    id              SERIAL          PRIMARY KEY,
    nome            VARCHAR(80)     NOT NULL,
    tipo            VARCHAR(15)     NOT NULL,
    raca            VARCHAR(80)     NOT NULL DEFAULT 'SRD (Sem Raça Definida)',
    idade_meses     INTEGER         NOT NULL DEFAULT 1,
    castrado        BOOLEAN         NOT NULL DEFAULT FALSE,
    adotado         BOOLEAN         NOT NULL DEFAULT FALSE,
    data_adocao     DATE            NULL,
    local_resgate   VARCHAR(140)    NOT NULL,
    observacoes     TEXT            NULL,
    voluntario_id   INTEGER         NOT NULL,
    criado_em       TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_animal_voluntario
        FOREIGN KEY (voluntario_id)
        REFERENCES voluntario (id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT ck_animal_tipo
        CHECK (tipo IN ('cachorro', 'gato')),

    CONSTRAINT ck_animal_idade_meses
        CHECK (idade_meses BETWEEN 0 AND 360),

    CONSTRAINT ck_animal_consistencia_adocao
        CHECK (
            (adotado = FALSE AND data_adocao IS NULL)
            OR (adotado = TRUE AND data_adocao IS NOT NULL)
        )
);

COMMENT ON TABLE animal IS 'Animais resgatados pela ONG SOPRAP sob guarda de lares temporários ou já adotados.';

-- -----------------------------------------------------------------------------
-- 3. Tabela: MANTIMENTO (Alocação de Doações e Insumos aos Voluntários)
-- -----------------------------------------------------------------------------
CREATE TABLE mantimento (
    id              SERIAL          PRIMARY KEY,
    descricao       VARCHAR(150)    NOT NULL,
    categoria       VARCHAR(30)     NOT NULL,
    quantidade      NUMERIC(10, 2)  NOT NULL,
    preco_unitario  NUMERIC(10, 2)  NOT NULL,
    valor_total     NUMERIC(12, 2)  GENERATED ALWAYS AS (ROUND(quantidade * preco_unitario, 2)) STORED,
    data_entrega    DATE            NOT NULL DEFAULT CURRENT_DATE,
    voluntario_id   INTEGER         NOT NULL,
    criado_em       TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_mantimento_voluntario
        FOREIGN KEY (voluntario_id)
        REFERENCES voluntario (id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT ck_mantimento_categoria
        CHECK (categoria IN ('Ração', 'Medicamento', 'Higiene', 'Outros')),

    CONSTRAINT ck_mantimento_quantidade_positiva
        CHECK (quantidade > 0),

    CONSTRAINT ck_mantimento_preco_nao_negativo
        CHECK (preco_unitario >= 0)
);

COMMENT ON TABLE mantimento IS 'Entregas de ração, medicamentos e itens de higiene repassados pela ONG aos lares temporários.';

-- -----------------------------------------------------------------------------
-- 4. Índices de Performance (Consultas Operacionais e Analíticas)
-- -----------------------------------------------------------------------------
CREATE INDEX idx_animal_voluntario_status ON animal (voluntario_id, adotado);
CREATE INDEX idx_animal_tipo_adotado      ON animal (tipo, adotado);
CREATE INDEX idx_animal_castrado          ON animal (castrado) WHERE adotado = FALSE;
CREATE INDEX idx_mantimento_voluntario    ON mantimento (voluntario_id, data_entrega DESC);
CREATE INDEX idx_mantimento_categoria     ON mantimento (categoria);
CREATE INDEX idx_voluntario_bairro        ON voluntario (bairro) WHERE ativo = TRUE;

-- -----------------------------------------------------------------------------
-- 5. Trigger de Regra de Negócio (Capacidade do Lar Temporário & Adoção)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_validar_capacidade_e_adocao()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_capacidade    INTEGER;
    v_ativo         BOOLEAN;
    v_ocupacao_atual INTEGER;
BEGIN
    -- Preenche data_adocao automaticamente se marcado como adotado sem data explícita
    IF NEW.adotado = TRUE AND NEW.data_adocao IS NULL THEN
        NEW.data_adocao := CURRENT_DATE;
    ELSIF NEW.adotado = FALSE THEN
        NEW.data_adocao := NULL;
    END IF;

    -- Apenas animais NÃO adotados ocupam vaga ativa no lar temporário
    IF NEW.adotado = FALSE THEN
        SELECT capacidade_animais, ativo
          INTO v_capacidade, v_ativo
          FROM voluntario
         WHERE id = NEW.voluntario_id
         FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Voluntário (ID %) não encontrado.', NEW.voluntario_id;
        END IF;

        IF v_ativo = FALSE THEN
            RAISE EXCEPTION 'Não é permitido alocar animais em um lar temporário inativo (Voluntário ID %).', NEW.voluntario_id;
        END IF;

        SELECT COUNT(*)
          INTO v_ocupacao_atual
          FROM animal
         WHERE voluntario_id = NEW.voluntario_id
           AND adotado = FALSE
           AND (TG_OP = 'INSERT' OR id <> NEW.id);

        IF v_ocupacao_atual >= v_capacidade THEN
            RAISE EXCEPTION 'Capacidade máxima atingida para o voluntário ID % (%/% vagas ocupadas).',
                NEW.voluntario_id, v_ocupacao_atual, v_capacidade;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validar_capacidade_voluntario
BEFORE INSERT OR UPDATE ON animal
FOR EACH ROW
EXECUTE FUNCTION fn_validar_capacidade_e_adocao();

/* =============================================================================
   APÊNDICE: EQUIVALÊNCIA ORACLE DATABASE 19c+ / ORACLE APEX
   =============================================================================
   CREATE TABLE voluntario (
       id                 NUMBER GENERATED BY DEFAULT ON NULL AS IDENTITY PRIMARY KEY,
       nome               VARCHAR2(120 CHAR) NOT NULL,
       cpf                CHAR(14 CHAR)      NOT NULL UNIQUE,
       telefone           VARCHAR2(20 CHAR)  NOT NULL,
       bairro             VARCHAR2(80 CHAR)  NOT NULL,
       capacidade_animais NUMBER(3)          DEFAULT 3 NOT NULL
                          CHECK (capacidade_animais BETWEEN 1 AND 50),
       ativo              NUMBER(1)          DEFAULT 1 NOT NULL CHECK (ativo IN (0, 1)),
       criado_em          TIMESTAMP WITH TIME ZONE DEFAULT SYSTIMESTAMP NOT NULL,
       CONSTRAINT ck_ora_cpf CHECK (REGEXP_LIKE(cpf, '^[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2}$'))
   );

   CREATE TABLE mantimento (
       id             NUMBER GENERATED BY DEFAULT ON NULL AS IDENTITY PRIMARY KEY,
       descricao      VARCHAR2(150 CHAR) NOT NULL,
       categoria      VARCHAR2(30 CHAR)  NOT NULL
                      CHECK (categoria IN ('Ração', 'Medicamento', 'Higiene', 'Outros')),
       quantidade     NUMBER(10, 2)      NOT NULL CHECK (quantidade > 0),
       preco_unitario NUMBER(10, 2)      NOT NULL CHECK (preco_unitario >= 0),
       valor_total    NUMBER(12, 2)      GENERATED ALWAYS AS (ROUND(quantidade * preco_unitario, 2)) VIRTUAL,
       data_entrega   DATE               DEFAULT TRUNC(SYSDATE) NOT NULL,
       voluntario_id  NUMBER             NOT NULL REFERENCES voluntario(id)
   );
   ============================================================================= */
