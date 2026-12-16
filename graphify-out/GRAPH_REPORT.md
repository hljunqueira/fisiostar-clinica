# Graph Report - fisiostar-clinica  (2026-10-31)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 565 nodes · 1717 edges · 33 communities (21 shown, 12 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 10 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `46ba72cf`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20

## God Nodes (most connected - your core abstractions)
1. `react` - 53 edges
2. `lucide-react` - 48 edges
3. `Professional` - 43 edges
4. `UnitId` - 40 edges
5. `Patient` - 39 edges
6. `Unit` - 38 edges
7. `react-hot-toast` - 36 edges
8. `Session` - 33 edges
9. `AppContent()` - 25 edges
10. `isClinicalProfessional()` - 23 edges

## Surprising Connections (you probably didn't know these)
- `DocumentGeneratorModalProps` --references--> `UnitId`  [EXTRACTED]
  components/DocumentGeneratorModal.tsx → src/types.ts
- `InternalChatProps` --references--> `UnitId`  [EXTRACTED]
  components/Chat/InternalChat.tsx → src/types.ts
- `loadData()` --indirect_call--> `isClinicalProfessional()`  [INFERRED]
  components/DocumentGeneratorModal.tsx → src/types.ts
- `loadData()` --indirect_call--> `isClinicalProfessional()`  [INFERRED]
  components/EvaluationModal.tsx → src/types.ts
- `loadData()` --indirect_call--> `isClinicalProfessional()`  [INFERRED]
  components/EvolutionModal.tsx → src/types.ts

## Import Cycles
- 2-file cycle: `components/Financial.tsx -> components/FinancialClientGrouping.tsx -> components/Financial.tsx`

## Communities (33 total, 12 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.06
Nodes (69): loadData(), CheckInPresenceModal(), BodyPainMap(), BodyPainMapProps, EVA_COLORS, ClinicalTemplateModal(), ClinicalTemplateModalProps, DEFAULT_EVALUATION_SECTIONS (+61 more)

### Community 1 - "Community 1"
Cohesion: 0.07
Nodes (71): AnnouncementsView(), AppointmentModal(), CalendarColorModal(), CalendarColorModalProps, ColorConfig, ColorEntry, ColorMode, DEFAULT_COLOR_CONFIG (+63 more)

### Community 2 - "Community 2"
Cohesion: 0.07
Nodes (42): AnnouncementsViewProps, AppointmentModalProps, normalizeText(), STATUS_CONFIG, ProfessionalHoursModal(), WEEK_DAYS, CheckInPresenceModalProps, DashboardProps (+34 more)

### Community 3 - "Community 3"
Cohesion: 0.08
Nodes (32): Professionals, ConfirmModal(), ConfirmModalProps, Dashboard(), KpiCard(), PlansAndServices(), AuditLogsTab(), RoomsSettingsTab() (+24 more)

### Community 4 - "Community 4"
Cohesion: 0.08
Nodes (44): AdvanceModal(), AuditEditSessionModal(), ExpenseModal(), ExportReportModal(), ExportReportModalProps, Financial(), formatDateBR(), getDefaultCardFeeRate() (+36 more)

### Community 5 - "Community 5"
Cohesion: 0.09
Nodes (36): AnnouncementsView, App(), AppContent(), Dashboard, Financial, InternalChat, Layout(), LayoutProps (+28 more)

### Community 6 - "Community 6"
Cohesion: 0.10
Nodes (23): InternalChatProps, PRESET_ICONS, NotificationBellProps, chatApi, notificationsApi, AuditCategory, ChatChannel, ChatChannelType (+15 more)

### Community 7 - "Community 7"
Cohesion: 0.15
Nodes (14): devDependencies, @types/node@^22.14.0, typescript@~5.8.2, vite@^6.2.0, @vitejs/plugin-react@^5.0.0, xlsx@^0.18.5, name, private (+6 more)

### Community 8 - "Community 8"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, allowJs, experimentalDecorators, isolatedModules, jsx, lib, module (+8 more)

### Community 9 - "Community 9"
Cohesion: 0.14
Nodes (9): xlsx, fs, readline, xlsx, fs, readline, xlsx, files (+1 more)

### Community 10 - "Community 10"
Cohesion: 0.19
Nodes (12): { createClient }, dir, env, excelSerialToDates(), fs, normalizeName(), path, profConfig (+4 more)

### Community 11 - "Community 11"
Cohesion: 0.19
Nodes (12): { createClient }, dir, env, excelSerialToDates(), fs, normalizeName(), path, profConfig (+4 more)

### Community 12 - "Community 12"
Cohesion: 0.18
Nodes (11): dependencies, lucide-react@0.344.0, react@18.2.0, react-dom@18.2.0, react-hot-toast@^2.6.0, react-router-dom@6.22.3, recharts@2.12.0, @typesafe-ai/sdk@0.6.0 (+3 more)

### Community 13 - "Community 13"
Cohesion: 0.29
Nodes (10): cleanCpfStr(), cleanNameStr(), cleanPhoneStr(), escapeSql(), fs, normalizeKey(), parseDateStr(), readline (+2 more)

### Community 14 - "Community 14"
Cohesion: 0.31
Nodes (9): cleanCpfStr(), cleanNameStr(), cleanPhoneStr(), fs, normalizeKey(), parseDateStr(), prepareData(), readline (+1 more)

### Community 15 - "Community 15"
Cohesion: 0.25
Nodes (7): anon_key, base64url(), crypto, fs, secret, service_role_key, sign()

### Community 16 - "Community 16"
Cohesion: 0.25
Nodes (8): anon_key, anon_payload, base64url(), crypto, fs, service_payload, service_role_key, sign()

### Community 17 - "Community 17"
Cohesion: 0.25
Nodes (8): anon_key, anon_payload, base64url(), crypto, fs, service_payload, service_role_key, sign()

### Community 18 - "Community 18"
Cohesion: 0.29
Nodes (5): { createClient }, env, fs, secretaries, supabase

### Community 19 - "Community 19"
Cohesion: 0.33
Nodes (4): @supabase/supabase-js@^2.91.0, @supabase/supabase-js, { createClient }, supabase

### Community 20 - "Community 20"
Cohesion: 0.40
Nodes (5): scripts, build, dev, dev:all, preview

## Knowledge Gaps
- **5 isolated node(s):** `CANCELED`, `COMPLETED`, `CONFIRMED`, `NOSHOW`, `SCHEDULED`
  These have ≤1 connection - possible missing edges. (Counts symbols only; 164 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@supabase/supabase-js` connect `Community 19` to `Community 3`, `Community 7`, `Community 10`, `Community 11`, `Community 18`?**
  _High betweenness centrality (0.164) - this node is a cross-community bridge._
- **What connects `CANCELED`, `COMPLETED`, `CONFIRMED` to the rest of the system?**
  _5 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.05924510272336359 - nodes in this community are weakly interconnected._
- **Why does `xlsx` connect `Community 9` to `Community 7`, `Community 10`, `Community 11`, `Community 13`, `Community 14`?**
  _High betweenness centrality (0.126) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.07346459006758742 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Community 3` to `Community 0`, `Community 1`, `Community 2`, `Community 4`, `Community 5`, `Community 6`, `Community 7`, `Community 12`?**
  _High betweenness centrality (0.108) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.06821480406386067 - nodes in this community are weakly interconnected._