-- =============================================================================
-- ONG SOPRAP (Sociedade Protetora dos Animais de Apucarana/PR)
-- Arquivo: 02_seed_apucarana.sql
--
-- Carga inicial realista baseada no contexto operacional de Apucarana/PR:
-- - CPFs matematicamente válidos (Módulo-11, 9ª Região Fiscal RFB - Paraná)
-- - Bairros reais de Apucarana (Centro, Barra Funda, Jardim Apucarana,
--   Vila Feliz, Jardim Ponta Grossa, Núcleo João Paulo)
-- - Resgates de cães e gatos, castrações, adoções e entregas de mantimentos
-- =============================================================================

BEGIN;

-- 1. Voluntários (Lares Temporários)
INSERT INTO voluntario (id, nome, cpf, telefone, bairro, capacidade_animais, ativo, criado_em) VALUES
    (1, 'Mariana Aparecida Nogueira', '084.512.369-60', '(43) 99912-4810', 'Barra Funda',                5, TRUE, '2025-01-10 09:15:00-03'),
    (2, 'Carlos Eduardo Kravchenko',  '047.281.639-03', '(43) 99845-2201', 'Jardim Apucarana',           4, TRUE, '2025-01-14 14:30:00-03'),
    (3, 'Helena Batista de Souza',    '062.934.519-88', '(43) 99631-7744', 'Vila Feliz',                 6, TRUE, '2025-01-20 10:00:00-03'),
    (4, 'Rafael Henrique Zanetti',    '095.173.829-10', '(43) 99108-5590', 'Jardim Ponta Grossa',        3, TRUE, '2025-02-02 16:45:00-03'),
    (5, 'Patrícia Miyuki Takahashi',  '038.641.729-69', '(43) 99974-3182', 'Centro',                     4, TRUE, '2025-02-11 11:20:00-03'),
    (6, 'João Vitor Cavalcanti',      '123.456.789-09', '(43) 99802-6415', 'Núcleo Hab. João Paulo',     3, TRUE, '2025-02-18 08:50:00-03');

SELECT setval(pg_get_serial_sequence('voluntario', 'id'), 6, true);

-- 2. Animais Resgatados (Cachorros e Gatos — abrigados e adotados)
INSERT INTO animal (id, nome, tipo, raca, idade_meses, castrado, adotado, data_adocao, local_resgate, observacoes, voluntario_id, criado_em) VALUES
    (1,  'Paçoca',   'cachorro', 'SRD (Caramelo)',      18, TRUE,  FALSE, NULL,         'Praça Rui Barbosa - Centro',              'Dócil com crianças, vacinação V10 em dia.',                       1, '2025-01-12 11:00:00-03'),
    (2,  'Fumaça',   'gato',     'SRD (Cinza Azulado)',  8, TRUE,  FALSE, NULL,         'Parque Jaboti - Entorno do Lago',         'Resgatado com leve desidratação; já recuperado e vermifugado.',   1, '2025-01-25 17:30:00-03'),
    (3,  'Thor',     'cachorro', 'Mestiço Pastor',      36, TRUE,  TRUE,  '2025-02-20', 'BR-376 (Contorno Sul Apucarana)',         'Adotado por família com quintal amplo no Jardim Trabalhista.',    1, '2025-01-15 08:20:00-03'),
    (4,  'Amora',    'gato',     'Siamês Mestiça',      14, TRUE,  FALSE, NULL,         'Terminal Urbano de Apucarana',            'Muito carinhosa, acostumada a caixa de areia.',                   2, '2025-01-28 13:10:00-03'),
    (5,  'Bidu',     'cachorro', 'SRD (Porte Pequeno)', 10, FALSE, FALSE, NULL,         'Av. Curitiba - Barra Funda',              'Castração agendada na clínica conveniada para próxima semana.',   2, '2025-02-05 09:40:00-03'),
    (6,  'Mingau',   'gato',     'SRD (Branco)',         5, FALSE, FALSE, NULL,         'Campus UNESPAR Apucarana',                'Filhote encontrado próximo ao bloco de salas; aguarda idade mínima para castrar.', 3, '2025-02-09 18:15:00-03'),
    (7,  'Mel',      'cachorro', 'SRD (Porte Médio)',   24, TRUE,  TRUE,  '2025-03-04', 'Vila Feliz - Próximo à Escola Municipal', 'Recuperada de atropelamento leve; adotada com termo assinado.',   3, '2025-01-22 15:00:00-03'),
    (8,  'Pipoca',   'cachorro', 'Poodle Mestiça',      48, TRUE,  FALSE, NULL,         'Jardim Apucarana',                        'Idosa tranquila, convive bem com gatos.',                         3, '2025-02-14 10:30:00-03'),
    (9,  'Nala',     'gato',     'Escaminha (Tricolor)',12, TRUE,  FALSE, NULL,         'Feira do Produtor - Centro',              'Castrada pelo mutirão solidário da SOPRAP.',                      3, '2025-02-19 12:00:00-03'),
    (10, 'Zeca',     'cachorro', 'SRD (Preto e Branco)',16, TRUE,  FALSE, NULL,         'Jardim Ponta Grossa',                     'Porte médio, energético, ótimo para guarda afetiva.',             4, '2025-02-06 16:00:00-03'),
    (11, ' Cacau',   'cachorro', 'Dachshund Mestiça',   20, TRUE,  TRUE,  '2025-03-10', 'Rua Osvaldo Cruz - Centro',               'Adotada em feira de adoção da SOPRAP.',                           5, '2025-02-12 14:15:00-03'),
    (12, 'Salem',    'gato',     'SRD (Preto)',         11, TRUE,  FALSE, NULL,         'Catedral Nossa Senhora de Lourdes',       'Pelagem brilhante, testado FIV/FeLV negativo.',                   5, '2025-02-22 19:00:00-03'),
    (13, 'Bolinha',  'cachorro', 'SRD (Filhote)',        4, FALSE, FALSE, NULL,         'Núcleo Habitacional João Paulo',          'Primeira dose de vacina aplicada; aguarda reforço.',              6, '2025-03-01 10:10:00-03');

UPDATE animal SET nome = TRIM(nome);
SELECT setval(pg_get_serial_sequence('animal', 'id'), 13, true);

-- 3. Mantimentos Alocados aos Lares Temporários
INSERT INTO mantimento (id, descricao, categoria, quantidade, preco_unitario, data_entrega, voluntario_id) VALUES
    (1, 'Ração Golden Especial Cães Adultos 15kg',       'Ração',       2, 149.90, '2025-01-15', 1),
    (2, 'Ração GranPlus Gatos Castrados 10kg',           'Ração',       1, 138.50, '2025-01-26', 1),
    (3, 'Antipulgas e Carrapatos Simparic 20mg',         'Medicamento', 2,  89.00, '2025-02-02', 1),
    (4, 'Ração Premier Ambientes Internos Gatos 7.5kg',  'Ração',       1, 164.00, '2025-01-30', 2),
    (5, 'Vermífugo Chemital Plus (Caixa c/ 4 comp.)',    'Medicamento', 3,  28.50, '2025-02-06', 2),
    (6, 'Areia Higiênica Biodegradável 4kg',             'Higiene',     4,  24.90, '2025-02-10', 3),
    (7, 'Ração Pedigree Filhotes e Adultos 15kg',        'Ração',       2, 134.90, '2025-02-12', 3),
    (8, 'Kit Pós-Operatório (Colar Elizabetano + Gaze)', 'Medicamento', 2,  46.00, '2025-02-20', 3),
    (9, 'Ração Dog Chow Adultos Médios e Grandes 15kg',  'Ração',       1, 142.00, '2025-02-08', 4),
    (10,'Tapete Higiênico Lavável + Desinfetante Vet',   'Higiene',     2,  54.90, '2025-02-24', 5),
    (11,'Vacina Polivalente V10 + Aplicação Solidária',  'Medicamento', 2,  65.00, '2025-03-02', 6),
    (12,'Caminha Térmica Impermeável Tamanho M',         'Outros',      2,  79.90, '2025-03-05', 6);

SELECT setval(pg_get_serial_sequence('mantimento', 'id'), 12, true);

COMMIT;
