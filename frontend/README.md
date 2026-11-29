# CriticalLink frontend

Operator interface for CriticalLink: evidence-aware decision support for humanitarian response and maritime infrastructure protection. Both domains share one map, one evidence inspector and one decision panel.

React 19 · TypeScript · Vite 6 · MapLibre GL 5 · Lucide icons. The stack matches Todd's EIP dashboard. Leaflet is not used.

> The frontend never evaluates evidence or decisions. Every status, reason, recommendation and exclusion shown comes from the backend (live mode) or from a labelled fixture (mock mode).

![Humanitarian workspace after reassessment](docs/screenshots/humanitarian-reassessed.png)

## Start

```sh
cd frontend
npm install
npm run dev            # http://127.0.0.1:5173, mock mode by default
```

Switch between **Mock** and **Live API** from the top bar at any time. To use the live backend, start `criticallink/app.py` on port 8000 (see `docs/DEMO_GUIDE.md`). Its CORS and origin checks only accept `127.0.0.1:5173` and `localhost:5173`, so this app uses port 5173 with `strictPort`. Do not run Todd's dashboard on the same port at the same time.

| Command | Result |
|---|---|
| `npm run build` | Type-check and production build to `dist/` |
| `npm test` | Unit tests: mock workflows, transforms, live client against a stubbed fetch |
| `CL_LIVE_API=http://127.0.0.1:8000 npm test` | Also runs the contract test against a running backend |

### Configuration (`.env`, see `.env.example`)

| Variable | Default | Purpose |
|---|---|---|
| `VITE_DATA_MODE` | `mock` | Initial data source (`mock` or `live`). The top-bar choice is remembered per browser. |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000` | CriticalLink FastAPI backend |
| `VITE_REFERENCE_API_URL` | empty | Optional legacy PostgREST service for service locations and hubs |
| `VITE_HEALTH_POLL_MS` | `15000` | Backend reachability poll interval |

## Demonstration path

1. **Overview** shows the scenarios, evidence counts, pending reviews and recent decision changes, all counted from the current data.
2. **Humanitarian**:
   - *Evaluate baseline*: conditional shortlist of Kilkenny supply to Wexford.
   - *Submit observation*, then *Use demonstration observation*: an unverified restriction report on the Kilkenny corridor.
   - *Reassess*: human review required, Kilkenny held, Carlow becomes the conditional alternative.
3. Click any evidence chip to open the **evidence inspector**.
4. **Maritime**:
   - *Assess incident*: analyst review of the AIS gap and the unmatched radar detection. The UAV survey is held: there is no localised target, and the obvious "dark vessel" (ALPHA) is flagged by a single feed only.
   - *Retrieve evidence*: a second AIS feed and the operator's fault localisation.
   - *Reassess*: ALPHA's gap is explained as receiver coverage ("Looked dark → explained" on the map), and an observation-only UAV survey is proposed for the unmatched radar contact near the fault, not ALPHA.
5. **Decision history** compares previous and updated records, including the evidence diff and policy IDs.

In mock mode, **Reset demo state** in the sidebar clears all simulated records.

## Structure

```
src/
├── app/            App shell, AppContext (data mode, API instance, registries, inspector)
├── components/
│   ├── layout/     TopBar (scenario, connection, replay/live, freshness), Sidebar
│   ├── map/        OperationalMap (shared MapLibre canvas, legend, layer toggles, picking)
│   ├── evidence/   EvidenceInspector, ObservationTimeline
│   ├── decisions/  DecisionPanel, WorkflowSteps
│   └── common/     UI primitives, ScenarioHeader, display vocabulary, formatting
├── features/       overview · humanitarian · maritime · reporting · audit · evidence
├── services/       api.ts (interface + live client) · mockApi.ts · transforms.ts · errors.ts · config.ts
├── types/          contracts.ts (shared domain) · backend.ts (wire DTOs)
├── hooks/          useScenarioWorkspace, useConnectivity, useAsync, useHashRoute
├── fixtures/       humanitarian/ (recorded backend responses) · maritime/ (synthetic)
└── styles/         tokens.css · base.css · components.css · workspaces.css
```

**Reuse of Todd's EIP dashboard.** `vendor/eip/dashboard/src` is imported in place through the `@eip` alias and is not copied or modified. Reused pieces:

- the `Evidence`, `AssessmentResponse` and `EvidenceGraph` contracts
- `STATUS_META`, `REASON_EXPLANATIONS` and `INDEPENDENCE_LABELS`
- `EvidenceGraphView`, rendered inside the inspector and restyled under `.eip-scope`

**Data flow.** Components call the shared `CriticalLinkApi` interface only. Endpoint paths and the mapping from wire to domain types live in `src/services`. Mock and live clients share `transforms.ts`, so mock mode exercises the same mapping.

## API contracts

Shared domain types are in `src/types/contracts.ts`: `Scenario`, `Evidence`, `EvidenceAssessment`, `ObservationReport`, `CandidateAction`, `DecisionResult`, `DecisionHistoryEntry`, `InfrastructureAsset` and `ServiceLocation`. `Evidence` extends EIP `Evidence`. `EvidenceAssessment` is EIP `AssessmentResponse` with `status` widened to `string`, because domain policies return statuses such as `verification_required`.

| Client method | Endpoint | Status |
|---|---|---|
| `checkHealth` | `GET /health` | Implemented by the backend |
| `listScenarios`, `getScenario` | `GET /v1/scenarios[/{id}]` | Implemented by the backend |
| `listReports`, `submitReport` | `GET`/`POST /v1/reports` | Implemented by the backend |
| `evaluateDecision` | `POST /v1/decisions/evaluate` | Implemented by the backend |
| `getDecision` | `GET /v1/decisions/{id}` | Implemented by the backend |
| `reassessDecision` | `POST /v1/decisions/{id}/reassess` | Implemented by the backend |
| `listDecisionHistory` | `GET /v1/decisions` | **Proposed.** Until it exists, the client follows `supersedes` from IDs created in this browser. |
| maritime incidents and evidence | `GET /v1/maritime/incidents[/{id}]` | **Proposed** |
| `requestAdditionalEvidence` | `POST /v1/maritime/incidents/{id}/evidence:refresh` | **Proposed** |
| maritime evaluate and reassess | `POST /v1/maritime/incidents/{id}/decisions/evaluate`, `POST /v1/maritime/decisions/{id}/reassess` | **Proposed** |
| `listServiceLocations` | PostgREST `service_map`, `leinster_support_simulation_map` | Optional legacy service |

A proposed endpoint that returns 404 or 405 surfaces as **"Not provided by this backend"**, not as a failure. In that case the Overview still loads the other scenarios and lists the missing source.

## Mock mode

- **Humanitarian outcomes** are responses recorded from `criticallink/app.py` on 2026-11-28: the baseline plus five report combinations. IDs and timestamps are filled in at runtime. Finding ages and input fingerprints come from the recording run.
- **Maritime incident** data is hand-authored synthetic data with scripted outcomes. Every vessel, track, detection and the cable segment is synthetic, with illustrative geometry.
- **Unrecorded inputs** are refused with *"No scripted mock outcome"*. The mock never invents a recommendation.
- **Labelling.** Mock mode is marked in the top bar and a banner, decision records carry a *Mock replay* badge, and submitted reports are labelled as simulated.

## Connectivity

The connection pill polls `GET /health` and distinguishes four states:

- backend reachable
- local backend reachable with no internet (the browser reports offline)
- backend unreachable
- mock demonstration

`navigator.onLine` is only used to detect a missing network; it is never treated as proof that the backend is reachable. When the backend becomes unreachable, the last retrieved data stays on screen under a staleness banner that shows the retrieval time, and submissions and reassessment are disabled. The map renders without tiles. The Esri dark grey basemap is optional and needs internet. Complete isolated-device operation is **not** claimed.

## Status

| Area | State |
|---|---|
| Shell, Overview, Humanitarian, Maritime, Evidence, Reports, Decision history | Functional in mock mode, verified in Chromium at desktop and 390 px widths with no console errors |
| Live humanitarian workflow (evaluate → report → reassess → history) | API client covered by a contract test against the real backend. Not yet driven through the UI in live mode. |
| Live maritime, decision list, service locations | Waiting on proposed or optional endpoints. The UI shows "not provided". |
| Photo attachments | Hidden. The backend does not support them. |
| Report description and supporting information | Accepted by mock mode (proposed fields). In live mode they are kept in this browser only and labelled "local only". |
| Offline | Reachability detection and cached-data warnings only. No service worker or offline queue. |

### Components ready for backend integration

- `services/api.ts` (`LiveApi`)
- `DecisionPanel`, which accepts any `DecisionResult`
- `EvidenceInspector`, which accepts any EIP `Evidence` and `AssessmentResponse`, plus optional `relations` and `graph`
- `ReportForm`, which adapts to `ApiCapabilities`
- `DecisionHistoryPage`, `OperationalMap` and `useConnectivity`

### Blockers and requests for the backend

- **Startup.** `criticallink/humanitarian.py` fails at import: EIP `PolicySpec` requires `possible_outcomes`. Adding `possible_outcomes=["verification_required", "insufficient_evidence"]` fixes it, and with it all 10 backend tests pass.
- **Exercise clock.** The replay times (12:00, 12:05 and 12:10Z) are hard-coded in `services/config.ts`. Please return them in the scenario response.
- **Free-text fields.** `ReportSubmission` forbids `description` and `supporting_information`.
- **Maritime.** The maritime endpoints and a decision list endpoint are still to be agreed.
- **Evidence relations.** The proposed `relations` field (supports, contradicts, explains) is used by the maritime fixture only.
- **Real maritime data.** Genuine compatible maritime datasets have not been supplied, so maritime runs on synthetic fixtures.
