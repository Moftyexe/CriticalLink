# Integration baseline

EU_Space was supplied without Git metadata. Before changing it, all 34 original files were archived and byte-compared with the workspace. Recovery archive is under Windows TEMP as `CriticalLink-EU_Space-baseline-6e0d2210-9ce4-458b-bba7-d19191672174.tar`, SHA-256 `f746495167a5dd8fc512d4cb2f7f80c44691df475bf55d9f01c87b37df317858`. Extract to a new directory.

GitHub clone and codeload failed to connect on port 443. The sibling `../cassini` has the requested origin and branch `feature/decision-engine`, commit `32ede7531bf79425bdf22a030b14ec180a6705a1`. It had untracked dashboard routing source, routing tests and npm cache. The consolidated vendor copy was exported from HEAD with no Git metadata, then the routing source and test were copied explicitly. The original sibling was not edited. Generated caches are excluded.

EU_Space initializes PostGIS from docker/init. The parallel db scripts are reference copies. Its map consumes static EMSR860 AOIs, seeded services and simulated corridors through PostgREST. No incident intake, flood detection, or evidence-driven policy exists there. Todd's EIP supplies the assessment engine, source independence, temporal gates, Galileo implementation, SDK and inspector. Its file-backed EvidenceStore is read-only by contract. Its untracked TypeScript routing engine already implements graph routing and evidence adapter logic over synthetic networks. The humanitarian slice compares existing candidate corridors rather than starting another road graph implementation.

Baseline blockers: Windows launcher has Python 3.9 only, without pytest or FastAPI, while EIP requires Python 3.12+. Docker is unavailable. The sibling dashboard build hit the filesystem sandbox when writing build metadata and TS2352 in the untracked routing graph copy. No baseline EIP Python test pass is claimed.

After integration, the dashboard type-check and production build passed with Node 24 and Vite's native config loader. Nine inherited routing tests passed. The new Playwright test was discovered. The browser suite was blocked at launch because its Chromium binary was missing. Python syntax, standard-library SQLite persistence, AOI seed parity and stubbed legacy feed failure handling were checked. The FastAPI test suite and live replay remain unverified on this host.

