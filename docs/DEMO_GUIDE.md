# EMSR860 demo guide

## Start

From the workspace root with Docker available:

```sh
docker compose -f compose.criticallink.yaml up --build
```

Open http://127.0.0.1:5173 for the dashboard, and http://127.0.0.1:8000/docs for API docs. Initial image and dependency provisioning need internet or previously available builds. The standalone demo uses local assets and SQLite. To also run the legacy reference stack, configure the Postgres password in a local .env and follow [ACCESS.md](../ACCESS.md). Never reset an existing volume to apply seed changes.

Without Docker, use Python 3.12+ and Node 24. In PowerShell from the workspace root:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python -m pip install -e "vendor/eip[dev]"
$env:PYTHONPATH = (Resolve-Path vendor/eip).Path
.\.venv\Scripts\python -m uvicorn criticallink.app:app --host 127.0.0.1 --port 8000
```

In another terminal:

```powershell
npm.cmd --prefix vendor/eip/dashboard ci
npm.cmd --prefix vendor/eip/dashboard run dev
```

If the proxy or browser is configured to block loopback, restore local access. Use ports 8000 and 5173 with the defaults. For a Windows Vite sandbox error resolving the config, Node 24 supports `npm.cmd --prefix vendor/eip/dashboard run build -- --configLoader native`. If WebGL is unavailable the sidebar still shows candidates and decisions.

## Walkthrough and expected results

1. Open the **CriticalLink humanitarian replay** panel and select **Load Leinster scenario**. Point out the original Wexford and Kilkenny areas of interest, the Copernicus catalogue date, and the simulated hubs and lines.
2. Select **Evaluate baseline**. The objective is to shortlist a supply-staging corridor for verification. The conditional shortlist is Kilkenny supply to Wexford. Both EIP assessments have insufficient evidence. Exercise priority sets the order.
3. Select **Submit simulated restriction**. A synthetic, unverified report for Kilkenny is stored. This is a 12:04Z exercise observation on 28 January 2026.
4. Select **Reassess decision**. The Kilkenny option is held for verification. Carlow becomes the conditional alternative and the overall outcome requires human review. Read the evidence ID, reasons and missing information on screen. A report does not establish a closure, and the alternative’s access remains unknown.
5. In API docs, use `GET /v1/decisions/{decision_id}` to retrieve the outcome. Follow `supersedes` to retrieve the earlier record. The original inspector remains available below the replay panel. Its EMSR718 presets are a separate genuine dataset and incident.

## Tests

After installing development dependencies with the local commands above:

```powershell
$env:PYTHONPATH = (Resolve-Path vendor/eip).Path
.\.venv\Scripts\python -m pytest tests vendor/eip/tests
node --test vendor/eip/dashboard/tests/engine.test.mjs
npm.cmd --prefix vendor/eip/dashboard run build
npm.cmd --prefix vendor/eip/dashboard run test:e2e -- inspector.spec.ts humanitarian.spec.ts
```

Playwright requires its browser installed and both servers running. The intended reviewer is checking that the API really re-evaluates and stores a new record. A screenshot or a stubbed frontend cannot establish that integration.

