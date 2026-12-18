# Scratchpad & Histórico de Sessões

## Tarefa Atual
- [x] Múltiplas Formas de Pagamento Combinadas (Misto) no Lançamento de Plano e Abatimento (17/12/2026):
  - **Fluxo de Caixa (`src/services/financial-api.ts`)**: `revenuesApi.syncPlanRevenue` agora aceita `paymentSplits` e gera 1 linha de receita por forma de pagamento com taxa/líquido individuais.
  - **UI (`components/PatientDetailView.tsx`, `components/Financial.tsx`)**: botão **`+ Dividir forma`** nos modais **Lançar Plano** e **Abater Saldo Devedor** (2 ou mais formas, auto-completar restante na 2ª linha, compatível com pagamento integral e parcial, salvando `payment_method = 'misto'`, detalhamento completo em `payment_history` e exibição `MISTO (DINHEIRO + PIX)`).
  - Aba **Pacotes Pagos no Mês** em `Financial.tsx` atualizada para incluir pagamentos `partial` (pelo `amount_paid` efetivamente recebido, com badge `Parcial / R$ total`), suportar opção `Misto` e exibir o detalhamento `Dinheiro R$ X + PIX R$ Y` na linha.
  - Limpos placeholders com exemplos verbosos em `PlanTemplateCombobox`, `ProcedureCombobox`, `PatientDetailView`, `Financial`, `AppointmentModal` e `Patients`.

- [x] Pagamento Parcial / Saldo Devedor + Abatimento em Planos e Exclusão de Série Futura de Agendamentos (16/12/2026):
  - **Banco (`mdr-vps` — `supabase/add_partial_payments_to_patient_plans.sql`)**: adicionadas colunas `amount_paid` e `payment_history` (JSONB) em `public.patient_plans` com backfill dos 703 planos existentes.
  - **Pagamento Parcial & Abatimento (`PatientDetailView.tsx`, `src/services/api.ts`, `src/services/financial-api.ts`)**:
    - Modal **Lançar Plano** agora tem status **`Pago Parcial (Saldo Devedor)`** com campo **Valor Pago Agora (Entrada) R$** e cálculo automático do **Saldo Devedor Restante** (lançando no Caixa apenas o valor recebido no dia).
    - Card do plano ativo e tabela de histórico exibem badge **Parcial**, **Pago R$ X**, **Saldo Devedor R$ Y** e botão **Abater** que abre o modal **Abater Saldo Devedor** (com histórico de parcelas, abatimento parcial ou quitação total e lançamento incremental no Caixa via `revenuesApi.addPlanPaymentRevenue`).
  - **Excluir Agendamentos Futuros (`Schedule.tsx`, `ProfessionalPortal.tsx`, `sessionsApi.deleteMany`)**:
    - Ao excluir um agendamento que possui sessões futuras do mesmo paciente/profissional, abre modal escolhendo **Somente este agendamento** ou **Este e todos os agendamentos futuros (N sessões)** (preservando sempre sessões já marcadas como `Realizada`).

- [x] Combobox Inteligente de Modelos de Plano (Busca por Valor, Nome e Especialidade) (`PlanTemplateCombobox.tsx`, 16/12/2026):
  - Criado componente reutilizável [PlanTemplateCombobox.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/PlanTemplateCombobox.tsx) com busca multi-termo por valor (`190`, `190,00`, `R$ 190`), nome/especialidade sem acento, sessões e combinações (`natacao 190`, `pilates 320`), priorizando correspondência exata de valor e mantendo agrupamento por especialidade + navegação por teclado.
  - Substituídos todos os **7 dropdowns** de modelo de plano no sistema: `PatientDetailView.tsx` (Lançar Plano + Editar Pacote), `Financial.tsx` (Editar Pacote do Paciente + Adicionar Pacote Pago + Editar Sessão na Auditoria), `AppointmentModal.tsx` (Vincular Plano) e `Patients.tsx` (Cadastro/Edição de Paciente).
  - Criado também [ProcedureCombobox.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/ProcedureCombobox.tsx) com busca instantânea (sem acento/maiúscula) e aplicado nos seletores de **Procedimento** principal e por paciente em `AppointmentModal.tsx`.

- [x] Card de Aniversariantes com Botão WhatsApp no Dashboard da Secretária (`SecretaryDashboard.tsx`, 16/12/2026):
  - Adicionado card **Aniversariantes** com abas **Hoje** e **7 dias**, idade, link para a ficha do paciente e botão verde **Parabéns** que abre o WhatsApp (`wa.me`) com mensagem pronta personalizada com o primeiro nome do paciente.
  - Removidos o banner de aniversariantes em `Schedule.tsx` e a faixa semanal de aniversariantes em `Calendar/WeekView.tsx` (concentrando exclusivamente no Dashboard).
  - Corrigida data local (`getLocalTodayIso`) em vez de UTC `toISOString()` no `SecretaryDashboard.tsx`.

- [x] Edição Sincronizada de Pacotes direto na Conferência do Financeiro (`FinancialClientGrouping.tsx`, `Financial.tsx`, 16/12/2026):
  - Coluna **Pacote & Saldo** na Planilha de Conferência (`FinancialClientGrouping.tsx`) e aba **Pacotes Pagos no Mês** (`Financial.tsx`) agora permitem abrir o modal **Editar Pacote do Paciente** direto no Financeiro.
  - Ao salvar, atualiza `public.patient_plans` (sincronizando automaticamente com a aba Financeiro da ficha de cada paciente), sincroniza o lançamento no Fluxo de Caixa (`revenuesApi.syncPlanRevenue`) e recalcula em tempo real a Planilha/Folha via `onPatientUpdated`.

- [x] Botões rápidos `+7d / +15d / +30d` também no modal Lançar Plano (`PatientDetailView.tsx`, 16/12/2026):
  - Antes os botões só apareciam no modal **Editar Pacote Contratado**; agora aparecem tanto ao **Lançar Plano** quanto ao **Editar Pacote** para todos os cadastros.

- [x] Correção de Salvamento com `0` Sessões Restantes (`PatientDetailView.tsx`, 16/12/2026):
  - Removido atributo HTML5 `required` dos inputs `Sessões Restantes` (Lançar Plano) e `Saldo Restante` (Editar Pacote), que bloqueavam com `"Preencha este campo."` quando `remainingSessions === 0` (ex.: aulas avulsas já realizadas).

- [x] Alinhamento de Unidade Padrão (`system_users.unit_id`) dos Profissionais (`supabase/sync_professionals_default_unit.sql`, 15/12/2026):
  - Corrigidos **8 profissionais** cujo `unit_id` de login estava invertido em relação às suas sessões: 7 movidos para **Araranguá | Matriz** (*Dra. Patrícia de Freitas*, *Dra. Karen Oliveira*, *Dr. Gabriel*, *Dra. Camila*, *Dra. Jeniffer*, *Dr. Giovanni*, *Dra. Danielle*) e **Gilmar Vieira** movido para **Arroio | Filial**.

- [x] Redesenho UI/UX de Serviços e Planos (Por Unidade & Agrupado por Especialidade) (15/12/2026):
  - **Banco (`mdr-vps` — `supabase/organize_plans_by_unit_and_specialty.sql`)**:
    - Adicionada coluna `unit_id` (com índice `idx_plan_templates_unit_id`) em `public.plan_templates` (`NULL` = Todas as Unidades).
    - Criadas especialidades faltantes (`Hidroginástica`, `LPF`, `Quiropraxia`); reclassificados automaticamente os 71 planos ativos em 10 especialidades reais.
    - 34 planos de piscina (`Hidroginástica`, `Hidroterapia`, `Natação`, `Raia Livre`) vinculados automaticamente à unidade **FisioStar - Araranguá | Matriz** (`has_pool = true`).
  - **Tipos & API ([src/types.ts](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/src/types.ts), [src/services/api.ts](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/src/services/api.ts))**: `PlanTemplate.unitId` e `planTemplatesApi.getAll(unitId?)`/`create`/`update` com suporte a `unit_id`.
  - **UI/UX ([PlansAndServices.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/PlansAndServices.tsx), [App.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/App.tsx), [PatientDetailView.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/PatientDetailView.tsx))**:
    - Largura 100% para o catálogo + modal dedicado **Gerenciar Especialidades**.
    - Segmented Control de unidade (`Todas as Unidades` | `Araranguá | Matriz` | `Arroio | Filial`), busca em tempo real, chips rápidos de especialidade, toggle **Cards (3 colunas) / Tabela**, **Expandir / Recolher tudo**, acordeões por especialidade com faixa de preço e botão `+ Novo em <Especialidade>`.
    - Valor por aula calculado (`R$ X/aula`), badge de unidade/combo, ação **Duplicar plano** e seletor de unidade no modal.
    - Dropdowns de **Lançar Plano** / **Editar Pacote** em `PatientDetailView` filtrados pela unidade do paciente e agrupados em `<optgroup>` por especialidade.

- [x] Cálculo Unitário de Sessões de Pacotes, Opção Boleto, Agenda Raia Livre e Cache Nginx (15/12/2026):
  - **Cálculo Unitário ([src/utils/financialCalculations.ts](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/src/utils/financialCalculations.ts), [AppointmentModal.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/AppointmentModal.tsx), [FinancialClientGrouping.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/FinancialClientGrouping.tsx))**:
    - `resolveSessionPrice` agora prioriza o valor unitário real do pacote (`totalPaid / totalSessions` ou cota combo) sempre que `!session.isOutsidePlan`, evitando que sessões carimbadas com `hourlyRate` (`R$ 80` / `R$ 75`) sobrescrevam pacotes (`R$ 1.530 ÷ 48 = R$ 31,88/aula`).
    - `AppointmentModal` não grava mais `hourlyRate` em `sessions.price` quando `isOutsidePlan === false`.
    - Coluna `Mensal (R$)` renomeada para `Pacote (R$)` na planilha, com indicação `total ÷ aulas` sob `Sessão (R$)` e remoção do texto fixo residual de avaliação.
  - **Boleto ([PatientDetailView.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/PatientDetailView.tsx), [Financial.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/Financial.tsx))**:
    - Opção **Boleto** adicionada nos modais **Lançar Plano**, **Editar Pacote** e nos seletores/fluxo de caixa do **Financeiro**.
  - **Agenda Raia Livre (`supabase/add_raia_livre_resource.sql`, [src/types.ts](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/src/types.ts), [Financial.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/Financial.tsx))**:
    - Criada especialidade e recurso `Raia Livre` (`crf = 'RAIA-LIVRE'`, `contract_type = 'resource'`, `hourly_rate = 0`) vinculado à unidade com piscina (**FisioStar - Araranguá | Matriz**), disponível na Agenda/Agendamento e excluído da Folha de Pagamento.
  - **Cache & Data ([src/utils/planCalculations.ts](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/src/utils/planCalculations.ts), `Dockerfile` em `mdr-vps`)**:
    - Nginx configurado com `Cache-Control: no-cache, no-store, must-revalidate` em `/index.html` e `immutable` em `/assets/` para eliminar bundles antigos em cache após deploy.
    - Guarda de ano válido (`>= 2000`) adicionada em `calculatePlanEndDateDetailed`.

- [x] Menu do Profissional (`Meu Portal` sem `Dashboard`), Acesso Híbrido Dr. Wlisses & Dr. Pedro Barros e Correção do Lançamento de Planos (15/12/2026):
  - **Banco (`mdr-vps` — `supabase/sync_partners_portal_access.sql`)**:
    - `Dr. Wlisses` promovido de `role = 'professional'` → `role = 'admin'` com `view_dashboard` + `access_professional_portal` (acesso pleno RLS + gestão + atendimento pessoal).
    - `Dr. Pedro Barros` mantido em `role = 'admin'` com `access_professional_portal` adicionado.
    - `ALTER TABLE public.patient_plans ALTER COLUMN expires_at DROP NOT NULL` (permite salvar planos sem validade fixa sem erro `23502`).
  - **Sidebar & Roteamento ([App.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/App.tsx))**:
    - Removido `'access_professional_portal'` de `dashboardPermissions`: profissionais comuns veem somente `Meu Portal`, `Minha Agenda`, `Minha Produção`, `Reserva de Salas` e `Chat Interno` (sem `Dashboard` duplicado).
    - Removidos hardcode de e-mail (`'pedro'/'wlisses'`) e trava `userRole === 'professional'`; perfis híbridos (`Dr. Wlisses` e `Dr. Pedro Barros`) veem `Menu Principal` (gestão) + bloco separado `Meu Atendimento` (`Meu Portal`, `Minha Agenda`, `Minha Produção`).
    - Corrigido destaque duplo na sidebar com `end` no `NavLink` de `/` e `/meu-portal`.
  - **Validade & Lançamento de Planos ([src/utils/planCalculations.ts](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/src/utils/planCalculations.ts), [PatientDetailView.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/PatientDetailView.tsx))**:
    - Regex de frequência expandida para reconhecer `PILATES 1X/2X/3X SEMANA` sem `"na "` (`12 aulas 3x/sem` de `15/12/2026` → `09/01/2027`).
    - Toast de erro ao salvar plano agora exibe `error.message` real.
  - **Validação & Deploy**: `npx tsc --noEmit` (0 erros), `npm run build` OK, asserções `inferWeeklyFrequency` 100% verdes, `fisiostar-frontend` publicado em `mdr-vps` (`HTTP/2 200`).

- [x] Revisão Completa da Conferência de Folha, Remoção de Hardcodes, Validade de Planos, Regra de Reposição/Atestado e Módulo de Atestados & Anexos (15/12/2026):
  - **Banco (`mdr-vps`)**:
    - Aplicado `supabase/add_patient_documents.sql`: criada tabela `public.patient_documents` com índice `(patient_id, document_date DESC)` e 4 policies RLS (`is_active_system_user()`, zero acesso `anon`).
    - Aplicado `supabase/cleanup_payroll_and_dummy_plans.sql`: removidos **63** registros vazios `Particular / Avulso` (`R$ 0,00`, `pending`) em `patient_plans` e **24** fechamentos `pending` duplicados/históricos de dez/2026 gerados pelo antigo botão "Gerar Pagamentos" em `Professionals.tsx`.
  - **Motor Unificado & Zero Hardcodes ([src/utils/financialCalculations.ts](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/src/utils/financialCalculations.ts), [Financial.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/Financial.tsx), [FinancialClientGrouping.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/FinancialClientGrouping.tsx), [Professionals.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/Professionals.tsx), [ProfessionalPortal.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/ProfessionalPortal.tsx))**:
    - Removidos todos os hardcodes/arrays estáticos (`PACKAGE_TEMPLATES`, bônus `400` por nome `'patr'`, comissões chutadas `65/60/55/50/45/25%`, `hourlyRate` usado como %, preços inventados `R$ 85/100/60/35/1800`, taxas SumUp fixas `1,45%/3,51%`, botões fixos de comissão em massa, array estático de modalidades/combo, fallbacks de frequência/validade `+180d`, `localStorage` em `audit_logs`).
    - Aba `Pacotes Pagos no Mês` filtrada por profissional (`Responsável` / `Atendido no mês`), pagamento real (`paid`, `> 0`, sem `Particular / Avulso`), data normalizada (`.split('T')[0]`), toggle para pacotes sem vínculo com botão `Vincular`, e `handleSaveNewPackage` vinculando profissional + caixa.
    - Corrigido fechamento líquido: **Sócio** soma pró-labore + pacotes + avulsos − coberturas − vales; **PJ/CLT** soma fixo + comissões das sessões auditadas − taxa clínica − coberturas − vales (sem somar 100% de pacotes). Corrigido `onSavePayroll` da aba Planilha, input de % bloqueado em `50`, dedução dupla de vales `deducted`, atualização via `paymentsApi.update` sem duplicar, botão "Reabrir Fechamento" e correção de `Professionals.tsx`.
  - **Validade Automática, Reposição & Atestados ([src/utils/planCalculations.ts](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/src/utils/planCalculations.ts), [PatientDetailView.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/PatientDetailView.tsx), [PatientDocumentsSection.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/PatientDocumentsSection.tsx), [Dashboard.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/Dashboard.tsx), [SecretaryDashboard.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/SecretaryDashboard.tsx))**:
    - Corrigido cálculo de validade para planos de `N` meses (`48 aulas / 6 meses` de `09/07/2026` → `09/01/2027`) e planos em andamento com início retroativo (`16 restantes` a partir de hoje → `05/02/2027`), mais correção do zero à esquerda (`032`) e botões rápidos `+7d/+15d/+30d`.
    - Regra unificada `getPlanRenewalStatus`: saldo manda na cobrança/renovação; planos com saldo e data vencida exibem `"Com saldo (X sessões) • Reposição"` em vez de `"Expirado"`.
    - Novo módulo **Documentos & Atestados** (upload PDF/foto no bucket `documents`, categorias de aptidão hidroginástica/doença/pós-cirurgia/exame, prorrogação automática do plano pelos dias de afastamento e integração automática na **Linha do Tempo** com filtro `Atestados & Anexos`).
  - **Validação & Deploy**: `npx tsc --noEmit` (0 erros), `npm run build` OK, asserções automatizadas de cálculo financeiro e validade 100% verdes, `fisiostar-frontend` publicado em `mdr-vps` (`HTTP/2 200`).

- [x] Limpeza de Agendamentos Duplicados/Triplicados & Trava Definitiva contra Duplicidade (15/12/2026):
  - **Banco (`mdr-vps` — `supabase/deduplicate_and_lock_sessions.sql`)**: removidos **936** registros duplicados/triplicados preservando sempre `Realizada` > `Confirmada` > `signed`/observações > mais antigo; criado índice único parcial `uq_sessions_patient_prof_date_time_active` em `public.sessions (patient_id, professional_id, date, time) WHERE status <> 'Cancelada' AND professional_id IS NOT NULL`.
  - **API ([src/services/api.ts](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/src/services/api.ts))**: `sessionsApi.create()` bloqueia duplicata com mensagem clara; `sessionsApi.createMany()` deduplica no lote e pula automaticamente horários já existentes no banco ao usar Repetir.
  - **UI ([Schedule.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/Schedule.tsx), [ProfessionalPortal.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/ProfessionalPortal.tsx))**: toast informa quantos agendamentos foram criados e quantos já existentes foram ignorados.
  - **Validação & Deploy**: `DELETE 936` + `CREATE INDEX` OK, `npx tsc --noEmit` (0 erros), `npm run build` OK, `fisiostar-frontend` publicado em `mdr-vps` (`HTTP/2 200`).

- [x] Portal do Profissional, Fluxo Clínico (Avaliação/Evolução/Histórico) & Atualização de Equipe (15/12/2026):
  - **Proteção de Rotas (`App.tsx`)**: `role === 'professional'` redireciona automaticamente de `/` para `/meu-portal` (eliminando vazamento do Dashboard geral); rota `/agenda` protegida por `hasPermission('view_schedule')`.
  - **Portal do Profissional (`ProfessionalPortal.tsx`, `SessionQuickModal.tsx`, `EvolutionModal.tsx`, `EvaluationModal.tsx`)**:
    - Carregamento leve e escopado (`sessionsApi.getAll({ professionalId })` + `patientsApi.getLightList()`), respeito consistente a `currentUnit`, datas locais sem bug UTC-3, exclusão de `Cancelada`/`Falta` dos ativos/projetados.
    - Cliques funcionais em todas as views da Agenda e nos cards do Overview abrindo `SessionQuickModal` + edição via `AppointmentModal` (com `createMany` e profissional travado).
    - Fluxo clínico integrado: botões **`+ Evolução`** (marca sessão como `Realizada` automaticamente ao salvar), **`+ Avaliação`** e modal **Histórico Clínico** (avaliações e evoluções anteriores em modo leitura, sem expor financeiro).
    - **Financeiro (Opção A)**: alinhado 100% à Folha (`Financial.tsx` — `resolveSessionPrice` + `calculateSessionCommission` + `isLateCancellation`), com badges corretos na tabela, CSV e PDF.
  - **Equipe (`mdr-vps` + `CREDENCIAIS_ACESSO_FISIOSTAR.md`)**: removidos `Dr. Matheus Teixeira` e `Dra. Maria Laura` (114 sessões históricas preservadas via `ON DELETE SET NULL`); cadastrados `Cristiane`, `Lyncon` e `Alice` (`Fisioterapia`, ambas as unidades, login ativo em `auth.users` + `system_users` + `professionals`).
  - **Validação & Deploy**: `npx tsc --noEmit` (0 erros), `npm run build` OK, `fisiostar-frontend` publicado em `mdr-vps` (`HTTP/2 200`).

- [x] Auditoria e Correção Geral de Responsividade — 26 componentes (15/12/2026):
  - **P0 (Shell, Filtros, Popovers & Tabelas)**: `CalendarHeader.tsx` (barra de filtros com `flex-wrap` + dropdown de Profissional responsivo), `Patients.tsx` (filtros + modal), `App.tsx`, `NotificationBell.tsx`, `NotificationsPopover.tsx`, `AuditLogsTab.tsx` (diff table `overflow-x-auto`).
  - **P1 (Financeiro, Prontuário & Agenda Modais)**: `Financial.tsx` (tabela de conferência `overflow-x-auto` + 11 modais com `max-h-[90vh] overflow-y-auto` + grids responsivos), `PatientDetailView.tsx` (título, seção responsável e linhas de cota Combo responsivas), `SessionQuickModal.tsx`, `QuickPatientModal.tsx`, `Schedule.tsx`.
  - **P2 (Cadastros, Salas, Chat & Clínico)**: `PlansAndServices.tsx`, `Professionals.tsx`, `Settings.tsx`, `RoomsSettingsTab.tsx`, `RoomBookingView.tsx`, `AnnouncementsView.tsx`, `DocumentGeneratorModal.tsx`, `CheckInPresenceModal.tsx`, `InternalChat.tsx`, `UserProfileModal.tsx`, `SignatureModal.tsx`, `FacialScanModal.tsx`, `Dashboard.tsx`, `ConfirmModal.tsx`.
  - **P3 (Polimento)**: `BodyPainMap.tsx`, `MonthView.tsx` (wrapper `overflow-x-auto min-w-[600px]`), `SecretaryDashboard.tsx`.
  - **Validação & Deploy**: Auditoria estática zerada (`0` tabelas sem scroll, `0` grids fixos, `0` popovers cortando), `npx tsc --noEmit` (0 erros), `npm run build` OK, `fisiostar-frontend` publicado em `mdr-vps` (`HTTP/2 200`).

- [x] Cálculo Automático de Validade, "Já Realizadas" Sincronizado e Ajuste de Pacotes (14/12/2026):
  - **Utilitário ([src/utils/planCalculations.ts](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/src/utils/planCalculations.ts))**: `inferWeeklyFrequency()` e `calculatePlanEndDate()` calculam a validade real pela frequência semanal (`Avulsa/1 dia`, `1x..5x/sem`) e saldo restante/total (ex.: 4 aulas `1x/sem` a partir de `14/12/2026` → `04/01/2027`).
  - **Modais ([PatientDetailView.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/PatientDetailView.tsx), [AppointmentModal.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/AppointmentModal.tsx))**:
    - Adicionado campo **Já Realizadas** sincronizado bidirecionalmente com **Sessões Restantes** em Lançar e Editar Pacote.
    - Adicionados **Frequência Semanal** + **Início / Referência** com cálculo automático da **Data de Validade** (editável manualmente quando quiser).
  - **Banco (`mdr-vps`)**: Ajustado `expires_at` dos 4 pacotes de `14/12/2026` (Melina → `2027-01-04`, Murilo → `2027-01-18`, Angela → `2026-12-21`, Izabel → `2027-01-08`).
  - **Validação & Deploy**: `npx tsc --noEmit` (0 erros), `npm run build` OK, `fisiostar-frontend` publicado em `mdr-vps` (`HTTP/2 200`).

- [x] Planos Combo / Multi-Modalidade & Lançar Novo Plano limpo (14/12/2026):
  - **Banco de Dados (`mdr-vps`)**: Aplicado `supabase/add_plan_modality_quotas.sql` (`modality_quotas JSONB DEFAULT NULL` em `patient_plans` e `plan_templates`, 100% retrocompatível).
  - **Tipagem e API (`src/types.ts`, `src/services/api.ts`)**: Adicionado `PlanModalityQuota`, `normalizeModalityName`, `findMatchingModalityQuotaIndex`, `patientPlansApi.deductSessionByModality` e baixa/estorno automático por modalidade em `sessionsApi.update` ao marcar/desmarcar sessão como `Realizada`.
  - **UI (`PatientDetailView.tsx`, `PlansAndServices.tsx`, `SessionQuickModal.tsx`, `AppointmentModal.tsx`)**:
    - Modal **Lançar Novo Plano** sempre abre em branco (sem copiar pacote anterior).
    - Toggle **Plano Combo (múltiplas modalidades)** nos modais de Lançar/Editar Plano e em `Serviços e Planos`, com modalidade, total, restantes e valor alocado opcional (soma automática).
    - Exibição de saldo, barra de progresso e botões `-` / `+` independentes por modalidade no card do paciente, sidebar, histórico e `SessionQuickModal`.
  - **Financeiro (`Financial.tsx`)**: `resolveSessionPrice` usa `allocatedValue / totalSessions` da modalidade quando configurado em planos combo (senão mantém valor proporcional).
  - **Validação & Deploy**: `npx tsc --noEmit` (0 erros), `npm run build` OK, rebuild de `fisiostar-frontend` em `mdr-vps`, `https://fisiostarclinica.com.br/` retornando `HTTP/2 200`.

- [x] Evolução da Agenda, Modal de Agendamento & Performance (`Schedule.tsx`, `AppointmentModal.tsx`, `WeekView.tsx`, `api.ts`, PostgreSQL):
  - Profissional fixado automaticamente ao criar agendamento quando 1 profissional está selecionado no filtro da Agenda.
  - Bug do campo "Repetir (sessões)" corrigido (digitação livre com string controlada + atalhos `4x/8x/10x/12x`).
  - Cadastro rápido inline com campo opcional de Telefone/WhatsApp mascarado.
  - Multiseleção de pacientes em chips no mesmo horário com opção de **dias/sessões de repetição individuais por cliente** + botões `"Salvar e Próximo"` e `"Salvar e Ir para Agenda"`.
  - Performance: `patientsApi.getLightList()`, `sessionsApi.getAll` com janela ±45 dias + `unitId`, `sessionsApi.createMany()` (1 INSERT em lote), reutilização dos dados pré-carregados no modal, state local otimista (sem full reload após salvar), `Map` O(1), e índices compostos aplicados em `supabase-db-fisiostar` (`supabase/performance_indexes_schedule.sql`).
  - Extras: faixa de aniversariantes da semana na `WeekView` e atalho `Ctrl+K` / `N` na Agenda.

- [x] Resposta a Incidente de Segurança (Defacement `jaogov x trollsquad`), Restauração Integral e Auditoria `cloudflare/security-audit-skill` (13/12/2026):
  - **Incidente**: Em 09–10/12/2026, atacante criou `probe.fisio@protonmail.com` via signup público aberto com autoconfirm e sobrescreveu 11 tabelas (+ `chat_channels`) explorando RLS desabilitada em 24 tabelas e policies `USING (true)`.
  - **Contenção & Hardening executados em `mdr-vps`**:
    - Backup pré-recuperação gerado em `/root/fisiostar-clinica/backups/backup_pre_recovery_20261213.dump` (2.5M).
    - Conta invasora removida de `auth.users`, `auth.identities`, `auth.sessions`, `auth.refresh_tokens`.
    - `GOTRUE_DISABLE_SIGNUP: 'true'` aplicado em `supabase-auth-fisiostar`.
    - Portas `8020` (Kong) e `8021` (Supabase Studio, antes exposta com `SERVICE_ROLE_KEY` e UFW inativo) restritas a `127.0.0.1`.
    - Migração `supabase/security_hardening_rls.sql` aplicada em produção: `REVOKE ALL FROM anon`, `RLS ENABLED` em 34/34 tabelas, policies vinculadas a `public.system_users` + proteção contra escalação de privilégio + imutabilidade de `audit_logs`.
  - **Restauração**: 100% dos registros das 11 tabelas (`patients`: 5.134, `sessions`: 1.734, `patient_plans`: 676, `system_users`: 24, `professionals`: 21, `revenues`: 10, `plan_templates`: 9, `expenses`: 8, `payments`: 6, `clinical_templates`: 3, `units`: 2) restaurados via `audit_logs.old_data` + 3 canais em `chat_channels`. Varredura final: `0` resíduos.
  - **Validação ao vivo**: `GET /rest/v1/patients` com `anon` -> `HTTP 401 (42501 permission denied)`; `POST /auth/v1/signup` -> `HTTP 422 (signup_disabled)`.
  - **Auditoria `cloudflare/security-audit-skill`**: 12 achados source-first catalogados (4 Críticos, 4 Altos, 3 Médios, 1 Baixo) no relatório de auditoria para correção no código e rotação de segredos.

- [x] Alinhamento e Revisão Completa dos Cálculos Financeiros (`Financial.tsx`, `AppointmentModal.tsx`, `FinancialClientGrouping.tsx`):
  - **Problema Relatado**: Os cálculos no financeiro não estavam alinhados com valores de serviços e agendamentos. Na tela, 37 sessões de Dr. Pedro Barros em Novembro de 2026 apareciam no comparativo da agenda com "Total na Agenda: 37 sessões | R$ 0,00", e na tabela de folha com "Bruto: R$ 0,00", "Atend: 0 real. (37 agend.)", "Comissão: R$ 0,00".
  - **Causas Raiz Identificadas**:
    1. **Zerar Valores na Comparação da Agenda**: Em `agendaComparisonStats`, a soma do faturamento utilizava `Number(s.price) || 0`. Como os agendamentos normais criados na agenda salvam `price = undefined` (campo só exigido para sessões avulsas), toda a agenda do mês resultava em R$ 0,00, sem considerar o valor do procedimento, plano ou hora do profissional.
    2. **Desconexão de Comissões e Serviços**: `calculateSessionCommission` tentava ler `session.price > 0 ? session.price : (prof.hourlyRate || 100)`, mas se o profissional não tivesse serviços explicitamente mapeados no array `prof.services`, caía em `commissionType = 'fixed'` e `commissionValue = prof.hourlyRate`. Isso fazia a comissão igualar a 100% do valor da sessão (margem clínica zero), confundindo o valor da hora com o valor da comissão.
    3. **Omissão de Plan Templates no Carregamento**: `Financial.tsx` não carregava os modelos de planos cadastrados (`planTemplatesApi`), impedindo a precificação proporcional por sessão de pacotes do paciente.
    4. **Invisibilidade da Projeção da Agenda quando em Base 'Realizadas'**: Com o filtro padrão `payrollBaseFilter === 'realized'`, para meses correntes ou futuros em que os atendimentos ainda são 'Agendada', a produção bruta ficava em R$ 0,00 sem que o gestor pudesse visualizar a projeção da agenda completa.
    5. **Persistência de Preço no Agendamento (`AppointmentModal.tsx`)**: Sessões salvas sem o checkbox de sessão avulsa descartavam o valor de referência do profissional.
  - **Soluções Implementadas**:
    1. **Resolução Unificada de Valor de Sessão (`resolveSessionPrice`)**:
       - Cascata inteligente: 1º Preço explícito salvo (`session.price`); 2º Preço unitário do plano do paciente (`totalPaid / totalSessions` ou template compatível); 3º Template de plano vinculado ao tipo da sessão / especialidade (`price / sessions`); 4º Valor hora clínica do profissional (`prof.hourlyRate`); 5º Baseline padrão (R$ 85,00).
    2. **Cálculo da Comparação da Agenda Alinhado**: `agendaComparisonStats` agora calcula `totalGross`, `realizedGross`, `confirmedGross`, `scheduledGross` e `canceledGross` utilizando `resolveSessionPrice`. As 37 sessões de Dr. Pedro Barros agora somam R$ 3.145,00 em vez de R$ 0,00.
    3. **Cálculo Duplo de Folha (Base Ativa + Projeção de Toda a Agenda)**: `teamPayrollStats` calcula a produção real da base selecionada e simultaneamente calcula `projectedGross`, `projectedCommission`, `projectedClinicMargin` e `projectedNetAmount`.
    4. **Visualização Dupla na Tabela**: As colunas Bruto, Comissão, Margem e Líquido agora exibem o valor ativo da base e, caso haja atendimentos agendados, uma linha sutil `Proj: R$ ...` informando a projeção da agenda completa.
    5. **Botões de Base Folha com Valores em R$**: O seletor no topo agora exibe quantidade e valor monetário real: `Realizadas (0) · R$ 0,00`, `Confirmadas (0) · R$ 0,00`, `Toda a Agenda (37) · R$ 3.145,00`.
    6. **Ajuste no Modal de Agendamento (`AppointmentModal.tsx`)**: Ao selecionar o profissional, o valor da hora é sugerido e preservado na sessão para que fique registrado no banco.
  - **Validação**:
    - `npx tsc --noEmit` aprovado com 0 erros.
    - `npm run build` gerou o bundle de produção em 6.33s perfeitamente.
- [x] Reorganização Completa das Abas e Harmonização Visual do Módulo Financeiro (`Financial.tsx`):
  - **Problema**: A tela estava com sobrecarga de informação e poluição visual ("cara de IA"): gradiente escuro de gamer no card comparativo da agenda, vazamento de tabelas de fluxo de caixa (receitas/despesas/vales) dentro da aba de conferência de folha, cabeçalho abarrotado de botões redundantes, 20+ linhas zeradas com falsos badges laranjas "Pendente", e falta de busca/filtro por profissional.
  - **Solução Implementada em [components/Financial.tsx](file:///components/Financial.tsx)**:
    1. **Isolamento Rígido por Abas**:
       - `payroll` (Conferência de Folha & Sessões): Contém estritamente os KPIs de Folha (Folha da Equipe, Comissões Produzidas, Salários Fixos/Pró-labore e Vales Descontados), o Card de Conciliação da Agenda em tema clean e a tabela de conferência de folha. As tabelas de fluxo de caixa (receitas/despesas) não mais vazam para esta tela.
       - `cashflow` (Fluxo de Caixa & Lançamentos): Contém os 5 KPIs de Caixa (Faturamento, Despesas, Vales, Folha liquidada e Saldo Operacional Líquido), gráficos analíticos (toggle) e seletor de visualização rápida (`Todas as Movimentações`, `Receitas`, `Despesas`, `Vales & Adiantamentos`) com botões contextuais de lançamento (`+ Nova Receita`, `+ Nova Despesa`, `+ Novo Vale`).
       - `team` (Equipe, Contratos & Comissões): Preservado em aba dedicada com layout limpo.
    2. **Harmonização Visual & Acabamento Humano / Sem Cara de IA**:
       - Substituído o card comparativo escuro por um card clean com fundo branco, borda `border-slate-200/80` e acentos suaves integrados à identidade visual da clínica.
       - Tratamento numérico contábil: valores nulos formatados como `R$ 0,00` em cinza neutro (`text-slate-400 font-mono`), eliminando falsos estímulos verdes em linhas zeradas.
       - Status inteligente: se o profissional tiver `R$ 0,00` a receber e sem atendimentos, exibe `-` sutil em cinza; o badge colorido `Pendente` é reservado apenas para quem tem saldo real a receber.
       - Avatares institucionais sóbrios com inicial e borda sutil, sem arco-íris de cores saturadas.
    3. **Ergonomia e Filtros na Folha**:
       - Campo de busca instantânea por nome/especialidade do colaborador (`profSearch`).
       - Toggle "Com Movimento" / "Todos" (`onlyActive`) para ocultar colaboradores sem produção no mês.
       - Cabeçalho limpo com ações contextuais pertinentes a cada aba.
  - **Validação & Deploy**:
    - `npx tsc --noEmit` aprovado com 0 erros.
    - `npm run build` gerou o bundle de produção em 8.13s com 0 erros.
    - Executado `deploy-fisiostar.ps1` com sucesso: upload SCP para `mdr-vps`, rebuild do container Docker `fisiostar-frontend` e deploy ativo em produção em `https://fisiostarclinica.com.br`.
- [x] Conferência e Otimização da Busca e Listagem de Pacientes (`AppointmentModal.tsx`):
  - **Problema relatado**: O usuário informou que não estavam aparecendo todos os pacientes na lista suspensa e que, ao digitar CPF ou telefone, os pacientes não apareciam.
  - **Causa raiz diagnosticada no banco de dados (5.133 pacientes cadastrados)**:
    1. **Corte arbitrário e ordem ASCII**: A busca inicial fazia `patients.slice(0, 30)`. Como a ordenação padrão do Supabase era por ASCII (`order('name')`), caracteres especiais (`-`) e números (`0-9`) vinham antes das letras (`A-Z`). As primeiras 19 linhas da base eram registros legados importados de planilha (como linhas de traço `------------------`, datas `04/set.`, ou linhas onde o CPF foi digitado na coluna `name`, como `004.850.339-84 (pai)`). Assim, ao abrir o modal, o usuário só via esses 19 registros estranhos e 11 nomes com a letra A, ocultando os outros 5.100+ pacientes reais.
    2. **Busca por Dígitos / CPF no campo Nome**: Nos registros com CPF na coluna `name`, as colunas `cpf` e `phone` eram `null`. Ao digitar o CPF sem pontuação (`00485033984`), a comparação textual simples falhava contra a string formatada no nome.
    3. **Normalização de Acentos**: Faltava remoção de diacríticos (`normalize('NFD')`), fazendo com que buscas sem acento (ex: `joao`, `claudia`) não encontrassem nomes com acento (`João`, `Cláudia`).
    4. **Ausência de Paginação Infinita/Progressiva**: Não havia rolagem dinâmica para carregar mais do que os primeiros 30 ou 50 resultados.
  - **Solução implementada em [components/AppointmentModal.tsx](file:///components/AppointmentModal.tsx)**:
    1. **Higienização e Ordenação Prioritária (`cleanPatients`)**:
       - Exclusão de linhas puras de separador (`/^[-_=\s\.\/]{3,}$/`).
       - Ordenação com prioridade absoluta para nomes reais com letras de A-Z (`localeCompare('pt-BR')`), jogando notas e datas numéricas para o final da lista.
    2. **Busca Robusta Multicritério**:
       - Função `normalizeText` para busca insensível a acentuação e caixa.
       - Busca profunda por dígitos (quando `>= 2 dígitos`): pesquisa em `cpf`, `phone`, `landlinePhone`, `guardianPhone`, `guardianCpf` e também em dígitos presentes na coluna `name`.
       - Busca textual direta em CPFs e telefones formatados.
    3. **Rolagem Infinita / Progressiva (`displayedPatients` & `patientDisplayLimit`)**:
       - Carrega inicialmente 50 registros e incrementa de 50 em 50 conforme o usuário rola o dropdown (`onScroll`).
       - Indicador visual no rodapé informando a quantidade exibida vs total e aviso para rolar para ver mais.
    4. **Badges Claras de Identificação**:
       - Cada item do dropdown agora exibe explicitamente `CPF: ...` (ou `Sem CPF`) e `Tel: ...` (ou `Sem telefone`), além do plano do paciente.
       - Placeholder explicativo: `Pesquise entre 5132 pacientes por nome, CPF ou celular...`.
  - **Validação & Deploy**:
    - `npx tsc --noEmit` aprovado com 0 erros.
    - `npm run build` gerou o bundle de produção perfeitamente.
    - Executado `deploy-fisiostar.ps1` com rebuild de container Docker na VPS e aplicação publicada em `https://fisiostarclinica.com.br`.

- [x] Correção de Pré-Preenchimento Indevido de Profissional, Combobox com Busca de Pacientes e Isolamento de Estados entre Horários (`AppointmentModal.tsx`, `Schedule.tsx`, `ProfessionalPortal.tsx`):
  - **Problema identificado**:
    1. O nome do profissional vinha automaticamente pré-preenchido como "Douglas" ao abrir um novo agendamento.
    2. O campo de paciente era um `<select>` nativo com centenas de opções, inviável e lento para clínicas com muitos pacientes.
    3. Ao clicar em um horário e depois clicar em outro horário na agenda, o formulário persistia e preenchia os dados do agendamento/horário anterior (paciente, profissional, observações, telefone, convênio, etc.).
  - **Causa raiz**:
    1. `AppointmentModal.tsx` forçava fallback para o primeiro profissional retornado do banco (`availablePros[0].id`).
    2. Não existia componente de busca textual / combobox com filtro por digitação de nome, CPF ou telefone para pacientes.
    3. `Schedule.tsx` mantinha `<AppointmentModal>` permanentemente montado na DOM e o `useEffect` de reset de `AppointmentModal.tsx` não limpava `selectedPatientId`, `patientPhone`, `notes`, `price`, `agreementId`, `selectedProfessionalId`, etc.
  - **Solução implementada**:
    1. `components/AppointmentModal.tsx`:
       - Profissional sempre em branco para novo agendamento: removido fallback para `availablePros[0].id`; agora inicializa estritamente vazio (`''`) com placeholder `"Selecione o profissional..."`.
       - Combobox de Paciente Pesquisável: implementado campo de busca com ícone de lupa, filtro instantâneo por nome, CPF e telefone, listagem suspensa flutuante com destaque visual, suporte a atalho para cadastrar novo caso não encontre, e card com botão de troca rápida `[Trocar]` quando selecionado.
       - Limpeza integral de estados: o bloco `else` do `useEffect` de sincronização agora zera 100% dos campos do formulário (paciente, profissional, telefone, convênio, autorização, observações, preço, status, encaixe, repetição).
    2. `components/Schedule.tsx`:
       - Renderização condicional `{isAppointmentModalOpen && <AppointmentModal ... />}` com `key` dinâmica única baseada na sessão/data/horário, garantindo ciclo de vida limpo e destruição de instâncias anteriores a cada clique em horário diferente.
       - Remoção de seleção forçada ao clicar em slots ou botão novo agendamento (`modalInitialProf = undefined`).
    3. `components/ProfessionalPortal.tsx`:
       - Renderização condicional do modal ao ser aberto/fechado.
  - **Validação**: `npx tsc --noEmit` aprovado com 0 erros e `npm run build` gerou o bundle de produção perfeitamente (`built in 12.95s`).
- [x] Configuração Real dos Horários da Unidade e Vinculação Dinâmica com a Agenda:
  - **Problema identificado**:
    1. No modal "Editar Unidade" (`components/Units.tsx`), a caixa de horários de funcionamento aparecia vazia devido a unidades sem registros prévios em `unit_operating_hours`, impedindo o usuário de configurar os horários da unidade.
    2. Na visualização de agenda (`WeekView.tsx` e `DayView.tsx`), a grade de horários possuía fallbacks engessados e clamp de horários, ocultando ou empurrando para fora da tela sessões agendadas fora da faixa padrão.
    3. Na aba "Configurações" -> "Agenda" (`ScheduleSettingsTab.tsx`), havia um array mockado estático (`DEFAULT_DAYS`) que salvava apenas no `localStorage`, gerando divergência com a tabela real `unit_operating_hours`.
  - **Solução implementada**:
    1. `src/services/api.ts`:
       - `unitsApi.getAll`: Formata `start_time` e `end_time` de `unit_operating_hours` para `HH:MM` (evitando formato `HH:MM:SS` do Postgres que conflita com inputs `<input type="time">`).
       - `unitsApi.create` e `unitsApi.update`: Exclui e insere os registros atualizados na tabela `unit_operating_hours`, com tratamento seguro para updates parciais de campos e propagação de erros de banco.
    2. `components/Units.tsx`:
       - Normalização obrigatória dos 7 dias da semana (Segunda a Domingo) no modal de edição/criação de unidades, garantindo que mesmo unidades recém-criadas carreguem todos os dias para configuração sem caixa vazia.
       - Inputs `<input type="time">` e toggles de aberto/fechado por dia, gravando diretamente no PostgreSQL via `unitsApi.update`.
       - Badge de resumo de horários reais adicionado aos cards das unidades na listagem.
    3. `components/Settings/ScheduleSettingsTab.tsx`:
       - Removido array mockado estático `DEFAULT_DAYS` e removido `days: DEFAULT_DAYS` do `DEFAULT_SCHEDULE_CONFIG`.
       - Integrado diretamente ao `unitsApi`: adicionado seletor de unidade real e tabela dos 7 dias para configurar `isOpen`, `start` e `end`, persistindo diretamente no PostgreSQL em `unit_operating_hours`.
    4. `components/Calendar/WeekView.tsx` e `DayView.tsx`:
       - Vinculados dinamicamente aos horários reais da unidade selecionada (`unit.operatingHours`).
       - Expansão dinâmica da grade: ajusta automaticamente `startHour` e `endHour` para acomodar qualquer atendimento real já agendado na semana ou dia (ex: encaixes às 06h ou 20h/21h), eliminando cartões cortados ou renderizados com offset negativo.
       - Dias fechados com marca d'água não interativa (`pointer-events-none`), permitindo visualizar e interagir com sessões existentes mesmo em dias não operacionais.
    5. `components/Calendar/ProfessionalHoursModal.tsx`:
       - Removida função mockada `getDaySchedule`. Conectado diretamente a `unitsApi.getAll()` com seletor de unidade real.
  - **Validação**: `npx tsc --noEmit` executado com 0 erros e `npm run build` gerou o bundle de produção perfeitamente (`built in 12.77s`).


- [x] Remoção de Especialidades e Procedimentos Padrão/Hardcoded (`AppointmentModal.tsx`, `Professionals.tsx`, `CalendarColorModal.tsx`, `CalendarHeader.tsx`, `Financial.tsx`):
  - Problema identificado: O seletor de procedimentos no agendamento e modais continha opções fixas/fictícias que não existiam no cadastro de especialidades da clínica (`Fisioterapia Geral`, `Studio Pilates`, `RPG`, `Osteopatia`, `Avaliação Fisioterapêutica`), além de iniciar com valor padrão pré-selecionado (`Fisioterapia`).
  - Causa raiz: Existiam arrays fixos de fallback (`defaultProcedures`, `COMMON_MODALITIES`, datalists estáticos) inseridos diretamente no código React.
  - Solução implementada:
    1. `components/AppointmentModal.tsx`:
       - Removido `defaultProcedures` de `procedureOptions`. O dropdown agora consome estritamente as especialidades cadastradas no banco (`specialtiesApi.getAll()` / `unit.specialties`), mantendo apenas a compatibilidade retroativa com o tipo de uma sessão pré-existente caso esteja em edição.
       - Removido o default `type = 'Fisioterapia'`; agora inicializa limpo (`''`), forçando a seleção pelo usuário ou preservando o agendamento em edição.
    2. `components/Professionals.tsx`:
       - Removidas as `<option>` estáticas do `<datalist id="specialties-datalist">`. Agora preenchido exclusivamente com `specialties.map(...)`.
    3. `components/Calendar/CalendarColorModal.tsx` & `CalendarHeader.tsx`:
       - Removido array estático fallback `['Pilates', 'Fisioterapia', 'RPG', 'Hidroterapia']`. Agora carrega dinamicamente via prop ou consulta `specialtiesApi.getAll()`.
    4. `components/Financial.tsx`:
       - Removido `COMMON_MODALITIES` do modal de edição de sessões da auditoria. As tags e opções agora são alimentadas dinamicamente via `specialtiesApi`.
  - Validação: `npx tsc --noEmit` aprovado com 0 erros, `npm run build` gerou bundle limpo, e deploy em produção na VPS (`https://fisiostarclinica.com.br`).

- [x] Edição, Exclusão de Pacotes e Confirmação de Pagamento Integrado ao Financeiro e Profissional (`PatientDetailView.tsx`, `financial-api.ts`, `api.ts`, `types.ts`, banco de dados):
  - Problema identificado: Na aba "Financeiro" do paciente, não era possível editar dados do pacote (nome, sessões contratadas, saldo de sessões, valor, datas), não era possível excluir pacotes incorretos/antigos, e não havia opção para confirmar ou alternar o pagamento integrando a receita diretamente ao caixa da clínica e associando ao profissional responsável.
  - Causa raiz:
    1. A tabela `patient_plans` no PostgreSQL não possuía a coluna `professional_id`.
    2. A tabela `revenues` não possuía `patient_plan_id` nem `professional_id` com foreign keys para vincular o faturamento do pacote diretamente ao profissional e ao plano contratado.
    3. `PatientDetailView.tsx` não possuía interface nem botões para editar ou excluir pacotes, nem método para alternar o status de pagamento refletindo em `revenues`.
  - Solução implementada:
    1. Banco de Dados PostgreSQL (VPS `mdr-vps`):
       - `ALTER TABLE patient_plans ADD COLUMN professional_id UUID REFERENCES professionals(id) ON DELETE SET NULL;`
       - `ALTER TABLE revenues ADD COLUMN patient_plan_id UUID REFERENCES patient_plans(id) ON DELETE CASCADE;`
       - `ALTER TABLE revenues ADD COLUMN professional_id UUID REFERENCES professionals(id) ON DELETE SET NULL;`
       - `NOTIFY pgrst, 'reload schema';` executado para recarregar o schema no PostgREST.
    2. Modelos TypeScript & Serviços de API:
       - `src/types.ts` e `src/types/financial.ts`: Campos `id`, `professionalId` adicionados em `Plan`, `Revenue` e `CreateRevenue`.
       - `src/services/api.ts`: `patientPlansApi.getAll()`, `getByPatientId()`, `create()`, `update()` e `delete()` atualizados para carregar dados do profissional associado (`professionals(id, name, specialty)`) e sincronizar a exclusão de receitas órfãs.
       - `src/services/financial-api.ts`: Implementados `syncPlanRevenue` (cria/atualiza receita no caixa da clínica com o profissional quando pago, ou remove quando marcado como pendente) e `deleteByPlanId`.
    3. Componente `PatientDetailView.tsx`:
       - Tabela "Histórico de Planos & Pacotes Contratados":
         - Nova coluna **Profissional**: Exibe o profissional responsável vinculado ao plano.
         - Coluna **Pagamento**: Badge interativo com status ("Pago" / "Pendente") com um clique para alternar o pagamento.
         - Nova coluna **Ações**: Botões de ação rápida para **Confirmar Pagamento** (ícone verde), **Editar Pacote** (ícone azul de lápis) e **Excluir Pacote** (ícone vermelho de lixeira com confirmação modal).
       - Card Superior "Plano de Tratamento & Saldo":
         - Adicionados botões de atalho **[Editar Pacote]** e **[Excluir]** ao lado de **[+ Lançar Novo Plano]**.
         - Botão direto "Confirmar Pagamento" no card de Valor & Pagamento caso o plano atual esteja pendente.
       - Barra Lateral do Prontuário:
         - Botão **[Editar]** inserido junto de **[Lançar]** no card de Plano da sidebar.
       - Modal de Lançar Plano (`isPlanModalOpen`):
         - Inserido campo de seleção de **Profissional Responsável** e **Data de Pagamento** (quando pago).
       - Novo Modal de Edição de Pacote (`isEditPlanModalOpen`):
         - Formulário completo para editar: Nome do Pacote, Profissional Responsável, Total de Sessões, Saldo Restante, Valor R$, Forma de Pagamento, Status de Pagamento (Pago / Pendente), Data de Validade e Data de Pagamento.
         - Sincronização automática com `patient.plan` caso o pacote editado seja o plano ativo do paciente.
         - Integração automática com o módulo Financeiro (gerando ou removendo o lançamento em `revenues`).
  - Validação: `npx tsc --noEmit` aprovado com 0 erros, `npm run build` gerou o bundle limpo, e deploy executado na VPS (`https://fisiostarclinica.com.br`) com HTTP 200 OK.

- [x] Edição de Nome/Cadastro e Exclusão Segura de Pacientes (`PatientDetailView.tsx`, `Patients.tsx`, `api.ts`):
  - Problema identificado: O usuário não conseguia alterar o nome do paciente nem excluí-lo no prontuário nem na listagem geral.
  - Causa raiz:
    1. `PatientDetailViewProps` declarava `onEdit?: (patient: Patient) => void;`, porém a prop não era desestruturada no componente nem havia botões para acioná-la.
    2. `onDelete` era recebido em `PatientDetailView`, porém nunca invocado; não existiam botões de exclusão na visualização do prontuário.
    3. Os estados de formulário de dados pessoais em `PatientDetailView` não eram sincronizados quando `initialPatient` mudava.
    4. Nos cards e tabela da listagem (`Patients.tsx`), só havia o clique para abrir o prontuário, sem atalhos diretos de edição ou exclusão.
    5. No backend (`patientsApi.delete`), registros dependentes (sessões, planos, avaliações, evoluções, receitas) poderiam violar restrições de chave estrangeira (FK) caso o cascade não estivesse configurado no banco.
  - Solução implementada:
    1. `src/services/api.ts`:
       - Em `patientsApi.delete`, adicionada remoção preventiva segura e em paralelo (`Promise.allSettled`) de registros filhos (`patient_plans`, `sessions`, `evaluations`, `evolutions`, `contracts`, `checkins`, `revenues`, `financial_transactions`) antes de deletar o paciente, blindando contra erros de foreign key.
    2. `components/PatientDetailView.tsx`:
       - Desestruturado `onEdit`.
       - Adicionado `handleDeleteClick` com modal de confirmação e alerta de remoção permanente.
       - Adicionado botão destacado `[✏️ Editar Cadastro]` e `[🗑️ Excluir]` no topo do cabeçalho do prontuário.
       - Adicionado `break-all` e limite de largura no nome do paciente para evitar que sequências longas (como traços `---`) quebrem o layout.
       - Adicionados botões de ação rápida `[✏️ Editar]` e `[🗑️ Excluir]` na barra lateral esquerda abaixo do nome do paciente.
       - Adicionado Card "Zona de Perigo • Exclusão do Paciente" na aba "Dados Pessoais" (Tab 7) para exclusão definitiva.
       - Adicionado `useEffect` mantendo todos os estados do formulário (`editName`, etc.) sempre sincronizados com `initialPatient`.
    3. `components/Patients.tsx`:
       - Adicionados botões rápidos de `[✏️ Editar]` e `[🗑️ Excluir]` em cada card de paciente na visualização em Grade (com `e.stopPropagation()`).
       - Adicionados botões de `[✏️ Editar]` e `[🗑️ Excluir]` na coluna "Ação" da visualização em Tabela/Lista.
       - Corrigido `onDelete` para disparar a exclusão sem fechar preventivamente o prontuário antes da confirmação do modal.
  - Validação: `npx tsc --noEmit` aprovado com 0 erros, `npm run build` gerou o bundle com sucesso. Deploy em produção executado com sucesso.
- [x] Lançamento e Gestão de Planos de Tratamento no Paciente (`PatientDetailView.tsx` & `api.ts`):
  - Problema identificado: O prontuário do paciente (tanto no card lateral quanto na aba "Financeiro") apenas exibia texto estático "Particular / Avulso (Esgotado)", sem botões ou modais para vincular, lançar, renovar ou estornar planos e sessões.
  - Causa raiz: Os estados de modal de plano (`isPlanModalOpen`, `selectedPlanTemplateId`, `planTotalSessions`, etc.) estavam órfãos no código e não havia interface renderizada nem botões de acionamento.
  - Solução implementada:
    1. `src/services/api.ts`:
       - Adicionado `patientPlansApi.getByPatientId(patientId: string)` com ordenação temporal decrescente.
       - Atualizados `patientPlansApi.create` e `patientPlansApi.update` para suportar `remainingSessions`, `expiresAt`, `paymentStatus`.
       - Atualizado `mapPatientFromDb` para ordenar os planos do paciente decrescentemente por data, garantindo que o plano ativo/recente sempre prevaleça em `patient.plan`.
    2. `components/PatientDetailView.tsx`:
       - Adicionado botão interativo `[+ Lançar / Trocar Plano]` no card de Plano da barra lateral esquerda.
       - Reformulada a aba 6 ("Financeiro") com cabeçalho contendo botão primário `[+ Lançar Novo Plano]`.
       - Adicionado Card Resumo em 4 pilares: Plano Contratado (com badge Ativo/Esgotado), Sessões Restantes com botões de ajuste rápido (+ / -) e barra de progresso visual, Valor & Pagamento, e Validade.
       - Adicionada Tabela de Histórico Completo de Planos Contratados (`patient_plans`) com status de pagamento, sessões totais vs restantes, valores e datas.
       - Implementado Modal responsivo completo `isPlanModalOpen` com catálogo de planos pré-cadastrados, modo avulso/customizado, total de sessões, valor contratado, status/método de pagamento e cálculo automático de validade.
  - Validação: `npx tsc --noEmit` aprovado com 0 erros, `npm run build` gerou o bundle de produção perfeitamente. Deploy em andamento para a VPS (`https://fisiostarclinica.com.br`).
- [x] Correção de Erro de Logout (`AuthSessionMissingError` / 403 em `/auth/v1/logout`):
  - Causa raiz: `supabase.auth.signOut()` padrão dispara `scope: 'global'`, falhando com 403 quando o token está expirado ou a sessão já foi revogada no GoTrue, travando o state da aplicação sem limpar o `user` e `systemUser`.
  - Solução: Implementado signOut resiliente com `scope: 'local'`, envolto em `try...finally` com limpeza explícita de estado no React e purga de tokens de sessão no `localStorage` e `sessionStorage`.
  - Adicionado botão de logout no menu dropdown do Perfil no Top Header além do menu lateral.
  - Compilação validada com `npx tsc --noEmit` e `npm run build` e deploy concluído com sucesso em produção (`https://fisiostarclinica.com.br`).
- [x] Refatoração do módulo Financeiro em 1 página unificada com folha de pagamento, conferência de sessões, comissões por serviço e vales.
- [x] Inclusão de dados reais de Setembro/2026 (Semana 21-25 e mês 01 a 30) a partir das planilhas reais de Pedro (Sócio), Douglas, Maria Laura, Gabriel, Jeniffer, Danielle, Camila, Maíli, Giovanni e Wlisses.
- [x] Regime especial de Sócio com pró-labore + comissão (`socio`) para Dr. Pedro.
- [x] Remoção de "Equipe" da Sidebar e incorporação na aba interna "Equipe, Contratos & Comissões" dentro do Financeiro Integrado.
- [x] Regra clínica de desmarcação em cima da hora com cobrança integral ("dar com aula realizada"), com identificação visual destacada (`⚠️ Avisou em Cima da Hora - Aula Cobrada`) e botão de ação direta.
- [x] Contador de sessões de pacote (`📦 Sessão X de Y`) integrado às sessões e relatórios.
- [x] Produção Bruta vs. Comissão vs. Margem Retida da Clínica computadas e visíveis.
- [x] Modal de Exportação com filtros avançados (Profissional, Status da Folha, Tipo de Atendimento Normal vs Em Cima da Hora, Unidade e Período) e 3 formatos de saída (Impressão/PDF, WhatsApp e CSV Excel).
- [x] Correção de erro na exportação de todos os relatórios (fallbacks de `clinicRetained` e proteção contra dados nulos) e adição do filtro atemporal (`♾️ Atemporal (Todo o Histórico)`).
- [x] Modal de Auditoria de Sessões (`SessionAuditModal`):
  - Coluna explícita com a porcentagem e valor retido da Clínica por atendimento (`Clínica (%) / Retido`).
  - Total geral bruto por aula, comissões e repasses discriminados.
  - Correção do layout da listagem com seletor compacto em linha para eliminar sobreposição e corte da terceira linha.
  - Linha totalizadora `<tfoot>` sticky na base da tabela e rodapé consolidado dos 5 pilares em tempo real.
- [x] Filtro de múltiplos profissionais na Agenda com Checkboxes:
  - Substituição do `<select>` nativo único por um componente Popover Multiselect moderno com Checkboxes.
  - Correção de sobreposição/corte visual: remoção do `overflow-hidden` do container do header e ajuste de `overflow-visible` na barra de filtros com `z-index: 50` para sobrepor perfeitamente a grade do calendário sem ser ceifado.
  - Correção de erro `TypeError: Cannot read properties of undefined (reading 'hex')`: blindagem da função `getProfColor` para tratar índices negativos (`findIndex` retornando `-1` quando a lista de profissionais ainda não carregou do backend), garantindo fallback seguro para `#3B82F6`.
  - Tratamento de conexão WebSocket Realtime no `AuthContext`: detecção do status `CHANNEL_ERROR` para remover canal graciosa e imediatamente sem loops de reconexão.
  - Correção da causa-raiz do estado fantasma `'multiple'`: remoção da chamada de sobrescrita concorrente em `CalendarHeader.tsx` e sanitização estrita dos IDs para que a seleção funcione perfeitamente em todas as 5 visualizações (`Mês`, `Dia`, `Semana`, `Lista do dia`, `Lista da semana`).
  - Conversão dos itens do dropdown em `<label>` acessíveis sem hacks de `stopPropagation()`, permitindo clique fluido e confiável tanto no checkbox quanto no nome do profissional.
  - Resolução de nomes do gatilho a partir do catálogo global de profissionais, garantindo exibição de nomes corretos mesmo ao alternar filtros de unidade.
- [x] Desbloqueio de Acesso Integral às Configurações para Super Admin:
  - Correção de tipagem em `Settings.tsx` e `ScheduleSettingsTab.tsx`: alinhamento de `currentRole === 'superadmin'` para `currentRole === 'super_admin' || currentRole === 'superadmin' || authUser?.role === 'super_admin'`.
  - Liberação imediata de todos os 6 painéis de ajustes para Super Admin: "Configurações da Agenda", "Usuários e Permissões", "Filiais e Unidades", "Salas de Atendimento", "Convênios & Parcerias" e "Logs de Auditoria & Sistema".
- [x] Auditoria Forense Completa em Todas as Tabelas de Negócio (Triggers PostgreSQL):
  - Criação da migração `supabase/audit_triggers_all_tables.sql` e execução remota via `psql` no Postgres da VPS (`mdr-vps`).
  - 22 triggers de banco de dados ativos capturando `INSERT`, `UPDATE` e `DELETE` em `patients`, `sessions`, `system_users`, `units`, `agreements`, `rooms`, `expenses`, `revenues`, `payments`, etc.
  - Captura granular em JSONB dos campos alterados (`changed_fields` com `{ old: ..., new: ... }`), ignorando ruído de timestamps internos e omitindo campos sensíveis/senhas.
  - Atualização de `AuditLogsTab.tsx` com novo modal interativo "Antes vs Depois" permitindo inspecionar campo a campo exatamente o que cada usuário alterou.
  - Exportação CSV enriquecida com Tabela, ID de Registro e Lista de Campos Alterados.
- [x] Sincronização e Auditoria Completa de Usuários e Equipe:
  - 24 colaboradores identificados nas planilhas e cadastrados em `auth.users` e `system_users`.
  - Renomeado Dr. Pedro Barros (corrigindo Pedro Santos).
- [x] Ingestão e Seed dos Dados Reais de Setembro/2026 de Todas as 11 Planilhas no PostgreSQL:
  - Criação e execução de `scripts/seed_september_clean.cjs`.
  - Inserção de 100% dos pacotes, sessões, vales e contratos reais dos 11 profissionais (Bianca, Camila, Douglas, Dr. Gabriel, Dr. Giovanni, Graziele, Dra. Jeniffer, Dra. Karen, Luan, Dra. Maria Laura, Dra. Patrícia).
- [x] Arquitetura e Visão Agrupada por Clientes & Pacotes (`FinancialClientGrouping.tsx`):
  - Agrupamento inteligente por modalidade de atendimento (Pilates, Fisioterapia, RPG, Drenagem, Hidroterapia, etc.).
  - Linhas de clientes com chips de presença com data real da sessão (`[02/set]`, `[09/set]`, etc.).
  - Indicador de pacote completo com cálculo de sessões restantes (`📦 Pacote 8S • Restam 2 atendimentos`).
  - Inputs em linha para alteração pontual da mensalidade ou valor da sessão.
  - Seletores de alíquota de comissão por modalidade em tempo real (40%, 45%, 50%, 55%, 60%, 65%).
  - Seção de Avaliações Clínicas com divisão de comissão (R$ 60 / 50% = R$ 30).
  - Gestão de Vales e Adiantamentos com adição e exclusão direta.
  - Espelho de Fechamento consolidado idêntico à planilha com aprovação e persistência de folha.
- [x] Integração Completa no `Financial.tsx` e `SessionAuditModal`:
  - Nova sub-aba "Visão por Clientes & Pacotes (Planilha)" definida como padrão.
  - Preservação da visão de pacotes do mês e lista detalhada sessão por sessão com coberturas.
  - Build de produção testado e aprovado com sucesso via `npx tsc --noEmit` e `npm run build`.

## Log de Modificações Recentes
- **Banco de Dados**:
  - `sessions`: adicionadas colunas `is_late_cancellation`, `package_session_number`, `package_total_sessions`.
  - `revenues`: adicionadas colunas `fee_percentage`, `net_amount`.
  - `seed_real_clinical_data.sql`: executado com dados reais de Setembro/2026 (semana 21 a 25/09/2026 e mês 01 a 30/09/2026), vales reais de Douglas (R$ 1.385,00) e Maria Laura (R$ 432,18).
  - Migrações e dados aplicados com sucesso na VPS (`mdr-vps`).
- **Tipagem & API**:
  - [src/types.ts](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/src/types.ts) e [src/types/financial.ts](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/src/types/financial.ts) atualizados com `clinicRetained` e `clinicPercentage`.
  - [src/services/api.ts](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/src/services/api.ts) e [src/services/financial-api.ts](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/src/services/financial-api.ts) mapeando os novos campos.
- **Interface & Componentes**:
  - [App.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/App.tsx): Item "Equipe" removido da Sidebar; rota `/profissionais` redirecionada para `/financeiro`.
  - [components/Professionals.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/Professionals.tsx): Adicionado regime `👑 Sócio` com pró-labore e badge visual.
  - [components/Financial.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/Financial.tsx):
    - Sub-abas: `Conferência de Folha & Sessões` | `Equipe, Contratos & Comissões` | `Fluxo de Caixa & Lançamentos`.
    - Componente `<Professionals />` embutido na aba de equipe.
    - Colunas de Produção Bruta e Margem Retida da Clínica no painel da equipe.
    - `SessionAuditModal`: coluna `Clínica (%) / Retido`, layout compacto de linha, eliminação de sobreposição e rodapé de métricas dos 5 pilares.
    - `ExportReportModal`: correção da geração de CSV para todos os profissionais e inclusão do botão `♾️ Atemporal (Todo o Histórico)` sem limitação de datas.
- **Deploy em Produção**:
  - Script `deploy-fisiostar.ps1` executado com sucesso.
- **Refatoração Impeccable & Auditoria de Agenda no Financeiro**:
  - [x] Correção do badge de período contábil (`formatDateBR`) exibindo o mês completo `01/09/2026 à 30/09/2026` sem distorção UTC.
  - [x] Painel Comparativo: Agenda FisioStar vs Financeiro cruzando em tempo real Realizadas, Confirmadas e Agendadas com seletor de base de folha (Realizadas, Confirmadas, Toda a Agenda).
  - [x] Ação rápida "Tornar Realizada" no `SessionAuditModal` com persistência direta e reatividade imediata no estado local e banco Supabase.
  - [x] Aplicação integral da Skill Impeccable em [components/Financial.tsx](file:///c:/Users/Henrique%20-%20PC/Desktop/Projetos%20Dev/fisiostar-clinica/components/Financial.tsx):
    - Remoção de 100% dos emojis e eliminação de sinais duplicados.
    - Extrato de WhatsApp reformulado com formatação sóbria e profissional.
- **Configurações & Gestão de Unidade de Usuários (`Settings.tsx`)**:
  - [x] Seletor direto de Unidade no card de cada colaborador e no `UserModal` de cadastro/edição.
  - [x] Persistência reativa em `systemUsersApi.update` salvando `unitId` no PostgreSQL.
  - [x] Input de busca instantânea por nome, e-mail ou cargo.
  - [x] Design clean e refinado, sem nenhum emoji, com tipografia clínica e badges discretos de unidade e cargo.
- **Auditoria Financeira & Fechamento Impecável (`SessionAuditModal` & Planilha Pedro)**:
  - [x] Edição inline completa de cada atendimento (Preço bruto da aula, Forma de Pagamento, Taxa da Maquininha, Comissão %/R$).
  - [x] Coluna Forma de Pagamento com opções `Dinheiro (0%)`, `PIX (0%)`, `Débito (1,45%)`, `Crédito (3,51%)`, `SumUp (0%)` e aplicação em lote.
  - [x] Coluna Taxa Maquininha e cálculo automático do desconto em R$ e Líquido Pós-Cartão conforme a planilha real do Pedro.
  - [x] Toggle "Taxa da Clínica":
    - Padrão **desligado (0% retido, 100% de repasse líquido)** para Sócios como o Dr. Pedro Barros.
    - Padrão ativado com margem configurável para os demais profissionais.
    - Alternância em tempo real com recálculo instantâneo de toda a folha.
  - [x] Coluna "Atendente" com seletor de profissional:
    - Se o atendimento foi realizado por outro profissional, permite transferir ou marcar cobertura por colega.
    - Ao transferir, executa `sessionsApi.update(sessionId, { professionalId: targetProfId })` e transfere a sessão para a **conferência individual** do substituto.
    - A sessão sai da folha do titular e passa a ser creditada na folha do substituto.
  - [x] Rodapé consolidado com os 6 totalizadores fiéis à planilha real: Total Bruto, Taxas Maquininha, Repasse Profissional, Margem da Clínica, Vales Deduzidos e Líquido a Pagar.
- **Edição e Criação Integrada de Sessões, Pacientes e Pacotes na Auditoria (`SessionAuditModal`)**:
  - [x] Filtro estrito de secretárias/recepção nos seletores clínicos (`isSecretaryProfessional` / `isClinicalProfessional`) em todos os componentes (`Financial`, `AppointmentModal`, `Patients`, `EvaluationModal`, `EvolutionModal`, `DocumentGeneratorModal`, `Schedule`, `RoomBookingView`, `Professionals`).
  - [x] Transferência flexível de sessões/atendimentos:
    - Seletor com optgroups: "Transferir Atendimento (100% Repasse)" e "Cobertura de Atendimento (50% Repasse)".
    - Link rápido "Transferir 100%" ao marcar cobertura.
    - Botão "Transferir" direto na coluna Ações com modal que permite transferir atendimento individual ou em lote (todos os atendimentos do paciente no período).
  - [x] Modal `AuditEditSessionModal` integrado na auditoria financeira com 4 blocos atômicos vinculados ao banco de dados:
    1. **Data e Hora**: edição de `date` e `time` salvando em `sessions`.
    2. **Paciente**: busca reativa com filtro, edição inline cadastral de nome e telefone via `patientsApi.update`, e botão "+ Novo Paciente" abrindo `QuickPatientModal` (`patientsApi.create`) com vínculo imediato à sessão.
    3. **Procedimento**: chips rápidos de especialidades (`COMMON_MODALITIES`: Pilates, Fisioterapia, RPG, Drenagem, etc.) e input de procedimento customizado salvando em `sessions.type`.
    4. **Pacote / Plano Vinculado**: checkbox "Esta sessão faz parte de um Pacote / Plano", vínculo a pacotes existentes do paciente em `patient_plans`, botão "+ Cadastrar Novo Pacote" (chamando `patientPlansApi.create`), e contadores `packageSessionNumber` e `packageTotalSessions`.
  - [x] Gatilhos visuais interativos na tabela: células `Data/Hora`, `Paciente` e `Procedimento / Pacote` com hover e ícone de edição, além do botão "Editar" na coluna Ações.
  - [x] Reatividade em memória e recálculo imediato de totais com `sessionEdits`.
- **Padronização de Nomenclatura Clínica (Adeus ao termo "aula")**:
  - [x] Substituição de 100% das ocorrências de "aula" / "aulas" por terminologia clínica formal:
    - Pacotes e unidades de tratamento: **"Sessão" / "Sessões"** (ex: `Pacote 10 Sessões (10S)`, `Total de Sessões`, `Sessão 3/10`, `Sessões Restantes`).
    - Agendamentos e cobranças operacionais: **"Atendimento" / "Atendimento Cobrado"** (ex: `Avisou em Cima da Hora (Atendimento Cobrado)`, `Cobrar Atendimento`, `Total Atendimento (R$)`, `Transferir Atendimento`).
  - [x] Arquivos ajustados:
    - `components/Financial.tsx` (tabelas de auditoria, modais, tooltips, templates de pacotes e exportação).
    - `components/Dashboard.tsx` (card de "Sessões Restantes").
    - `components/Totem/TotemCheckIn.tsx` (mensagem acolhedora "Tenha um excelente atendimento!").
    - `components/CheckIn/CheckInPresenceModal.tsx` (validação de presença e justificativas).
    - `src/types.ts` e `src/types/financial.ts` (comentários técnicos e contratos de auditoria).
  - [x] Validação fresca: `npx tsc --noEmit` com 0 erros e `npm run build` gerado com sucesso.
- **Auditoria Geral de Dashboards & Conexões Reais ao Banco de Dados**:
  - [x] **`SecretaryDashboard.tsx`**:
    - Reatividade e isolamento por unidade: corrigido `useEffect` para escutar `currentUnit` e repassar o filtro para `patientsApi.getAll(unitId)` e `sessionsApi.getAll({ unitId })`.
    - Eliminação de vazamento multi-unidade: contagem de pacientes ativos filtrando rigorosamente por `(currentUnit === 'ALL' || p.unitId === currentUnit) && p.status === 'Active'`.
  - [x] **`src/services/api.ts` (`patientsApi.getAll`)**:
    - Suporte a filtro por `unitId?: string` com cláusula `.eq('unit_id', unitId)` direta no PostgreSQL do Supabase, retrocompatível com chamadas sem argumentos.
  - [x] **`src/services/api.ts` (`managerMetricsApi.getStats`)**:
    - Resolução de relação de pacotes: consulta de pacientes corrigida para `.select('*, patient_plans(*)')`, permitindo leitura real de planos e sessões restantes.
    - Ocupação/Aproveitamento real da agenda: substituída fórmula arbitrária anterior por cálculo real do mês corrente: `(Realizadas + Confirmadas) / (Total - Canceladas)`.
    - Alerta real de renovação de pacotes (`patientsNeedingRenewal`): extrai pacientes ativos cujos planos possuem $\le 2$ sessões restantes ou estão zerados.
    - Escopo mensal estrito: métricas de agendamento calculadas sobre o mês corrente (`YYYY-MM`).
  - [x] **`ManagerDashboard.tsx`**:
    - Lista dinâmica de renovação: substituição do card estático por lista interativa de pacientes necessitando renovação de pacote com badge de sessões restantes, plano e telefone para contato.
    - Filtro de equipe clínica: profissionais filtrados por `isClinicalProfessional(prof)` e `currentUnit`, ocultando equipe de recepção/secretaria do quadro de metas clínicas.
  - [x] **`ProfessionalPortal.tsx`**:
    - Remoção de simulação fake do Google Calendar (`setTimeout` com toast falso); substituído por indicador informativo de sincronização.
    - Correção de cálculo de "Próximos Atendimentos": comparação por data/hora ISO sem distorção de fuso horário.
    - Eliminação de CRF fake hardcoded (`'CREFITO-3/67890-F'`); utilização do CRF real do profissional cadastrado.
  - [x] **`Dashboard.tsx` (Dashboard Geral Admin)**:
    - Receita mensal consolidada real: faturamento calculado somando receitas avulsas (`revenues`) com vendas de pacotes pagas no mês (`patient_plans.total_paid` com `payment_date` no mês).
    - Substituição do `prompt()` do navegador por modal integrado `AddAnnouncementModal` com seleção de destinatários (Todos, Fisioterapeutas, Recepção) e tipo de comunicado.
  - [x] **Verificação Completa**:
    - `npx tsc --noEmit`: 0 erros de TypeScript.
    - `npm run build`: Vite build bem-sucedido em produção.
- **Correção de Sobreposição Visual e Z-Index no Modal de Edição (`AuditEditSessionModal`)**:
  - [x] Diagnóstico da causa-raiz: classe `z-60` não é padrão do Tailwind e foi ignorada pelo navegador (`z-index: auto`), fazendo com que o cabeçalho (`thead`) e rodapé (`tfoot`) com `position: sticky` e `z-10` fossem desenhados sobre o modal de edição.
  - [x] Isolamento do card da auditoria: adicionado `relative z-0` ao card de `SessionAuditModal` criando um contexto de empilhamento independente.
  - [x] Elevação e blindagem dos sub-modais: `AuditEditSessionModal`, `showAddPackageModal` e `transferModal` configurados com `z-[100]` e `style={{ zIndex: 100 }}`.
  - [x] Elevação do `QuickPatientModal`: configurado com `z-[110]` e `style={{ zIndex: 110 }}` para sobrepor com perfeição o modal de edição.
  - [x] Configuração oficial do Tailwind em `index.html`: adicionada escala explícita de `zIndex` (`60`, `70`, `80`, `90`, `100`, `110`).
- **Refatoração de Layout & UX Pro Max da Auditoria Financeira**:
  - [x] **Workspace Dedicado em Tela Cheia**: Transformação do modal antes flutuante e comprimido em um workspace financeiro em tela cheia (`fixed inset-0 z-50 bg-slate-50 flex flex-col h-screen w-screen overflow-hidden`) com barra superior clara, botão `← Voltar ao Financeiro`, avatar, regime, período e toggle de retenção da clínica.
  - [x] **Eliminação Total de Banners com Fundos Coloridos**: Removidos os 3 banners coloridos (verde, azul e roxo) e os gradientes escuros, aplicando design clean, sóbrio e minimalista no padrão de sistemas contábeis e financeiros modernos.
  - [x] **Comissão de Valor Livre (Arbitrária) & Atalhos Rápidos**: Adicionado input numérico `<input type="number" step="0.5" /> %` para permitir qualquer valor livre de comissão digitado pelo usuário (ex: 48%, 52,5%, 70%), mantendo botões rápidos de 1 clique (`40%`, `45%`, `50%`, `55%`, `60%`, `65%`).
  - [x] **Edição Inline de Repasse por Paciente**: Input direto na coluna de repasse permitindo ajuste manual específico por linha sem alterar a alíquota geral da modalidade.
  - [x] **Chips Monospace Neutros de Presença**: Substituição dos badges arredondados verde-claros por chips discretos monospace (`11/09`, `18/09`) facilitando conferência rápida de múltiplos atendimentos.
  - [x] **Barra de Fechamento Slim & Clean**: Substituição do antigo dock preto de 180px por barra clara com tipografia tabular mono e botões de ação organizados.
  - [x] **Verificação & Deploy**: `npx tsc --noEmit` aprovado com 0 erros, build de produção gerado e deploy via `deploy-fisiostar.ps1` na VPS (`mdr-vps`).
