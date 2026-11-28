# CriticalLink architecture

```mermaid
flowchart LR
  G[EMSR860 GeoJSON and corridor projection] --> A[CriticalLink FastAPI]
  B[Synthetic ground reports] --> C[ReportConnector]
  C --> E[Todd EIP AssessmentEngine]
  F[Original file EvidenceStore] --> E
  E --> D[Humanitarian staging policy]
  D --> A
  A --> S[SQLite exercise audit and reports]
  A --> U[React inspector and replay panel]
  P[PostGIS bootstrap and reference views] --> J[Legacy PostgREST and Leaflet]
```

One FastAPI application is created with Todd's app factory and default policy registry. CriticalLink registers a separate exercise access assessment policy. Original EIP endpoints and SDK are preserved. The legacy EIP routes use the original file store. The decision workflow gives the same assessment engine an explicit per-request list of exercise evidence. The two evidence sets stay scoped to their respective assessments. No EMSR718 observations enter the EMSR860 replay.

`criticallink/reference.py` validates the local historical AOI asset with EIP geometry types and loads two curated synthetic corridor candidates projected from `docker/init/008-emsr860-disaster-network.sql:69–80`. The original geometry is unchanged. `docker/init` is the authoritative PostGIS initialization tree. `db/` is preserved for reference. No SQL migration or reset is required by this slice. Legacy PostgREST is optional. A database-backed scenario reader can replace the file projection behind the same application boundary.

`criticallink/reports.py` declares bounded exercise input and implements the EIP connector protocol. Report nomination associates a point with a candidate. It does not establish that the point lies on a navigable road or validate source identity. The assessment policy flags a relevant fresh restriction as requiring verification. Contradictory exercise reports remain unverified. `criticallink/decisions.py` defines the shared input and outcome contracts. The humanitarian policy alone interprets staging priority and chooses a shortlist or hold for review. `criticallink/repository.py` persists reports and immutable decision snapshots locally. Reassessment creates a child record. This is a branched audit history by ID, not a tamper-evident or single-head event log.

## Extension points

- **Connector:** Implement `vendor/eip/connectors/base.py::EvidenceConnector`. Return validated EIP Evidence with source/product IDs, honest observation and availability times, and artifact hashes when available. Test coordinate order, unknown dates, duplicate IDs and provenance.
- **Assessment policy:** Implement EIP’s `AssessmentPolicy` and register in `create_criticallink_app`. Use a separate claim type and explicit reason codes. See the inherited [policy guide](../vendor/eip/docs/POLICY-DEVELOPMENT.md).
- **Decision policy:** Implement `DecisionPolicy.evaluate(DecisionInput)` and select it in the application composition for the relevant scenario. Consume AssessmentResponse objects. Test insufficient evidence, constraint conflicts, human review and deterministic ordering.
- **Analysis:** Put geospatial selection and exposure queries behind a domain-facing adapter. Reuse EIP Shapely helpers or PostGIS where appropriate. Test CRS, boundary intersections and negative controls. Distinguish proximity from road access.
- **Routing:** Todd’s preserved TypeScript engine provides RoadGraph, findRoute and an EIP adapter. Before wiring it to operator decisions, supply versioned graph IDs, explicit closure authority, evidence-to-edge binding and time-scoped constraints. The current humanitarian workflow evaluates two staged alternatives with illustrative geometry. Legacy OSRM remains an optional driving estimate.
- **Maritime:** Add a scenario plus source connectors, evidence policy and an operational review policy. Use actual time-scoped AIS/SAR sources when available. Keep synthetic fixtures segregated and keep review policy independent of the humanitarian shortlist.

## Offline boundary

A provisioned local API and built frontend can replay without internet. MapLibre renders the replay GeoJSON without tiles. Legacy Leaflet and OSRM use external providers. Losing the client-to-API link prevents submitting reports or reassessing. A completely isolated client would need a service worker and IndexedDB for assets, snapshots and durable outgoing reports, a local decision runtime and optionally offline basemaps. Reconnection requires idempotent operation IDs, authenticated updates and a conflict policy.

