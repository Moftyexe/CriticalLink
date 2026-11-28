# CriticalLink

CriticalLink combines Todd's Evidence Integrity Platform with the EU_Space
geospatial assets. The first integrated replay compares two simulated supply
corridors using historical EMSR860 reference geometry and an assessed synthetic
access report.

```sh
docker compose -f compose.criticallink.yaml up --build
```

Open the dashboard at http://127.0.0.1:5173 and API docs at
http://127.0.0.1:8000/docs. For a native Python 3.12+ and Node 24 setup,
tests and the full walkthrough, see [Demo guide](docs/DEMO_GUIDE.md).

- [Integration baseline](docs/INTEGRATION_BASELINE.md)
- [Architecture and extension points](docs/ARCHITECTURE.md)
- [API contracts](docs/API_CONTRACTS.md)
- [Feature roadmap](docs/FEATURE_ROADMAP.md)

## Legacy EU_Space

Local PostgreSQL/PostGIS environment for the `EIP` database.

## Start

```sh
docker compose up -d
```

The container uses the `sentinel` shared admin account. Configure the password
and port in a local `.env`. The example uses port `55432`; standard Compose
uses `5432` if the port is unset. Use the team profile for a loopback-only
database listener. The legacy stack is optional for the CriticalLink replay.

## Verify

```sh
docker compose exec eu_space psql -U sentinel -d EIP -c "SELECT PostGIS_Full_Version();"
```

## Connection

- Server/container: `EU_Space`
- Database: `EIP`
- Admin account: `sentinel`
- Host: `127.0.0.1`
- Port: `55432`

See [ACCESS.md](ACCESS.md) for database, repository, SSH, and remote-access instructions.

## Service map

Open `index.html` in a browser to view the geospatial service client. It includes search,
category filters, browser geolocation, and demo service locations.

The client loads live records from PostgREST at `http://127.0.0.1:3000`. If the API is
unavailable, it falls back to the built-in demo service locations.

The `db/001-services.sql` script creates a PostGIS `public.services` table and seeds it.

### Copernicus EMSR860 spatial data

The geospatial client uses EMSR860, "Storm in Leinster Province, Ireland".
The supplied AOI GeoJSON is stored as `public.emsr860_aoi`; the base-layer ZIP
is retained as `EMSR860_AOI01_BLP.zip`. Each AOI polygon is exposed through
`emsr860_aoi_map`, and the activation marker links to its official Copernicus
[activation page](https://mapping.emergency.copernicus.eu/activations/EMSR860/).
The client sidebar also links directly to the official
[EMSR860 AOI data viewer](https://mapping.emergency.copernicus.eu/activations/EMSR860/aois).

## Map navigation

Click a service marker to select it as the destination, then select `My location`
to calculate an in-map driving route using OSRM. The client also provides an
OpenStreetMap turn-by-turn directions link as a fallback.

## EMSR860 disaster routing

The service map includes a disaster-response command panel for the EMSR860
Wexford and Kilkenny affected areas. It combines:

- Existing hospitals, emergency services, transport, education, government,
  disaster-response and planning hubs
- Rescue, aid, evacuation, medical and mutual-aid route planning
- Priority route selection and OSRM route estimates
- Official EMSR860 AOI polygons and Copernicus activation links

Planning routes are simulation aids and must be verified against live flood,
road, weather and emergency-coordination conditions before operational use.

## Decision Support System

Open `dss.html` for the metro-themed DSS operational landing page. It provides a
leadership overview, situational map, priority alerts, decision scenarios, and
recommended actions. Use the geospatial tile to open `index.html`.

The DSS scenario workspace uses the EMSR860 AOIs for Wexford and Kilkenny. It
provides simulation-only flood response, response routing, and evacuation support
rankings for surrounding Leinster support regions. The planning hubs in
`leinster_support_simulation` are not presented as real emergency facilities.
