-- =============================================================================
-- ONG SOPRAP (Sociedade Protetora dos Animais de Apucarana/PR)
-- Arquivo: 03_analytics_queries.sql
--
-- Views Analíticas, CTEs e Window Functions para Gestão de Impacto e Custos
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. VIEW: Ocupação dos Lares Temporários e Saldo de Vagas
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_ocupacao_lares_temporarios AS
WITH contagem_animais AS (
    SELECT
        voluntario_id,
        COUNT(*) FILTER (WHERE adotado = FALSE)                             AS animais_abrigados,
        COUNT(*) FILTER (WHERE adotado = FALSE AND tipo = 'cachorro')       AS cachorros_abrigados,
        COUNT(*) FILTER (WHERE adotado = FALSE AND tipo = 'gato')           AS gatos_abrigados,
        COUNT(*) FILTER (WHERE adotado = TRUE)                              AS historico_adotados
    FROM animal
    GROUP BY voluntario_id
),
investimento_acumulado AS (
    SELECT
        voluntario_id,
        COALESCE(SUM(valor_total), 0.00) AS total_mantimentos_brl,
        MAX(data_entrega)                AS ultima_entrega
    FROM mantimento
    GROUP BY voluntario_id
)
SELECT
    v.id                                                        AS voluntario_id,
    v.nome                                                      AS voluntario_nome,
    v.bairro,
    v.ativo,
    v.capacidade_animais,
    COALESCE(ca.animais_abrigados, 0)                           AS animais_abrigados,
    (v.capacidade_animais - COALESCE(ca.animais_abrigados, 0))  AS vagas_disponiveis,
    ROUND(
        (COALESCE(ca.animais_abrigados, 0)::NUMERIC / NULLIF(v.capacidade_animais, 0)) * 100,
        1
    )                                                           AS taxa_ocupacao_pct,
    COALESCE(ca.cachorros_abrigados, 0)                         AS cachorros_abrigados,
    COALESCE(ca.gatos_abrigados, 0)                             AS gatos_abrigados,
    COALESCE(ca.historico_adotados, 0)                          AS historico_adotados,
    COALESCE(ia.total_mantimentos_brl, 0.00)                    AS total_mantimentos_brl,
    ia.ultima_entrega
FROM voluntario v
LEFT JOIN contagem_animais ca       ON ca.voluntario_id = v.id
LEFT JOIN investimento_acumulado ia ON ia.voluntario_id = v.id;

-- -----------------------------------------------------------------------------
-- 2. VIEW: Custo Mensal de Mantimentos por Voluntário (Window Functions)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_custo_mensal_por_voluntario AS
WITH gastos_mensais AS (
    SELECT
        DATE_TRUNC('month', m.data_entrega)::DATE AS competencia_mes,
        v.id                                      AS voluntario_id,
        v.nome                                    AS voluntario_nome,
        v.bairro,
        COUNT(m.id)                               AS qtd_entregas,
        SUM(m.valor_total)                        AS custo_mensal_brl
    FROM mantimento m
    INNER JOIN voluntario v ON v.id = m.voluntario_id
    GROUP BY DATE_TRUNC('month', m.data_entrega)::DATE, v.id, v.nome, v.bairro
)
SELECT
    competencia_mes,
    voluntario_id,
    voluntario_nome,
    bairro,
    qtd_entregas,
    custo_mensal_brl,
    SUM(custo_mensal_brl) OVER (
        PARTITION BY voluntario_id
        ORDER BY competencia_mes
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS acumulado_voluntario_brl,
    ROUND(
        (custo_mensal_brl / NULLIF(SUM(custo_mensal_brl) OVER (PARTITION BY competencia_mes), 0)) * 100,
        2
    ) AS participacao_orcamento_mes_pct,
    DENSE_RANK() OVER (
        PARTITION BY competencia_mes
        ORDER BY custo_mensal_brl DESC
    ) AS ranking_investimento_mes
FROM gastos_mensais;

-- -----------------------------------------------------------------------------
-- 3. VIEW: Indicadores de Adoção e Castração por Espécie
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_taxa_adocao_castracao AS
SELECT
    tipo                                                                        AS especie,
    COUNT(*)                                                                    AS total_resgatados,
    COUNT(*) FILTER (WHERE adotado = FALSE)                                     AS disponiveis_em_lar,
    COUNT(*) FILTER (WHERE adotado = TRUE)                                      AS total_adotados,
    COUNT(*) FILTER (WHERE castrado = TRUE)                                     AS total_castrados,
    COUNT(*) FILTER (WHERE castrado = FALSE AND adotado = FALSE)                AS fila_castracao,
    ROUND((COUNT(*) FILTER (WHERE adotado = TRUE)::NUMERIC  / NULLIF(COUNT(*), 0)) * 100, 1) AS taxa_adocao_pct,
    ROUND((COUNT(*) FILTER (WHERE castrado = TRUE)::NUMERIC / NULLIF(COUNT(*), 0)) * 100, 1) AS taxa_castracao_pct,
    ROUND(AVG(idade_meses)::NUMERIC, 1)                                         AS idade_media_meses
FROM animal
GROUP BY ROLLUP(tipo);

-- -----------------------------------------------------------------------------
-- 4. CONSULTAS EXECUTIVAS DE APOIO À DIRETORIA DA ONG SOPRAP
-- -----------------------------------------------------------------------------

-- 4.1 Priorização de Mutirão de Castração (animais >= 6 meses ainda não castrados)
SELECT
    a.id,
    a.nome                  AS animal,
    a.tipo                  AS especie,
    a.idade_meses,
    v.nome                  AS lar_temporario,
    v.bairro,
    v.telefone
FROM animal a
JOIN voluntario v ON v.id = a.voluntario_id
WHERE a.adotado = FALSE
  AND a.castrado = FALSE
  AND a.idade_meses >= 6
ORDER BY a.idade_meses DESC, a.criado_em ASC;

-- 4.2 Custo Médio de Mantimentos por Animal Ativo no Lar Temporário
SELECT
    voluntario_nome,
    bairro,
    animais_abrigados,
    total_mantimentos_brl,
    ROUND(total_mantimentos_brl / NULLIF(animais_abrigados, 0), 2) AS custo_medio_por_animal_brl
FROM vw_ocupacao_lares_temporarios
WHERE ativo = TRUE
ORDER BY custo_medio_por_animal_brl DESC NULLS LAST;
