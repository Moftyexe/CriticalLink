# Feature roadmap

| Status | Capability |
|---|---|
| Existing and verified | EMSR860 file and seed geometry match. Nine inherited routing tests passed using synthetic graphs. |
| Existing but untested | PostGIS and PostgREST runtime, legacy Leaflet map and OSRM, and the inherited EIP and Galileo Python suites in this environment. |
| Newly implemented | Integrated FastAPI routes, report connector and EIP exercise policy, deterministic humanitarian shortlist, immutable decision snapshots and React replay panel. End-to-end startup remains blocked in this environment. |
| Partially implemented | Offline with provisioned local servers; contradiction flags for the same nominated candidate; local audit records. |
| Interface or scaffold only | Generic decision policy contract, pluggable EIP connector interface and persistence boundary. No independent maritime implementation. |
| Simulated | Operational reports, corridor endpoints, hubs, exercise clock and staging priorities. |
| Planned | Features below. |
| Blocked | Full verification on a supported Python runtime and Docker host. Access to genuine maritime inputs is also unavailable here. |

| Planned feature and owner | Inputs → outputs | Dependencies and interfaces | Tests |
|---|---|---|---|
| Provider ingestion · connectors | Product asset, version, coverage and provider time → EIP Evidence and artifact manifest | Provider terms and credentials where relevant, EvidenceConnector | Idempotency, digest, timestamps, schema, malformed asset |
| Public reports · collection and EIP | Authenticated structured report, attachments and location → moderated claims and assessment inputs | Identity, privacy policy, durable intake repository, EIP policy | Spam and duplicates, upload limits, privacy, conflicting reports |
| PostGIS reference and persistence · data | Versioned schema, curated records, report and decision revisions → spatial and audit repositories | Non-destructive migrations, least-privilege DB role, repository adapters | Migrate a populated DB, rollback, permissions, concurrent writes |
| Exposure and service status · spatial and domain | Hazard observations, asset geometry, service status → spatial relationships and accessibility candidates | PostGIS/Shapely, reference and observation provenance | Boundary cases, invalid CRS, stale availability, negative controls |
| Hazard-aware routing · routing | Versioned road graph, vetted closures and evidence → alternatives, unknown coverage and exclusions | Todd RoadGraph or replaceable routing provider, explicit edge IDs, evidence binding | Unknown graph/edge, stale closures, disconnected route, no false safety |
| Resource allocation · humanitarian policy | Capacities, demands, routes and constraints → explainable options | Assessed evidence, decision contract, verified availability | Infeasibility, capacity conflicts, priority ties |
| Maritime replay · maritime policy and connectors | Genuine AIS/SAR/asset evidence or labelled fixtures → discrepancy assessment and review options | Data access, temporal and spatial coverage, EIP assessment policy, decision contract | Coverage gaps, ambiguous identity, asynchronous observation times |
| Offline client · presentation and sync | Cached snapshots and queued operations → local review and authenticated reconciliation | IndexedDB, service worker, local evaluation, versioned snapshot and idempotent sync APIs | Cold offline, reconnect, duplicate delivery, stale data, tamper rejection |

