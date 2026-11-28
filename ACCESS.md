# Access Guide

This guide explains how collaborators can access the EU_Space PostgreSQL/PostGIS
database and this GitHub repository.

## Repository access

### Public HTTPS clone

For read-only access, clone the repository without GitHub authentication:

```sh
git clone https://github.com/bigmac-00/Cassini-Hackathon.git
cd Cassini-Hackathon
```

### SSH clone

For write access, request collaborator permission from the repository owner,
configure a GitHub account SSH key, and clone with:

```sh
git clone git@github.com:bigmac-00/Cassini-Hackathon.git
cd Cassini-Hackathon
```

Configure Git before committing:

```sh
git config user.name "Your Name"
git config user.email "your-github-email@example.com"
```

Typical update workflow:

```sh
git pull --ff-only
# Make changes
git add .
git commit -m "Describe the change"
git push
```

Do not add `.env`, private keys, passwords, or database credentials to Git.

## Database access

The database runs in a Docker container named `EU_Space`. The container definition
uses a generated local password stored in `.env`; that file is intentionally not
included in the repository.

Current connection values:

```text
┌───────────┬───────────────────────────────────────────────┐
│ Setting   │ Value                                         │
├───────────┼───────────────────────────────────────────────┤
│ Host      │ 127.0.0.1 (localhost)                         │
├───────────┼───────────────────────────────────────────────┤
│ Port      │ 55432                                         │
├───────────┼───────────────────────────────────────────────┤
│ Database  │ EIP                                           │
├───────────┼───────────────────────────────────────────────┤
│ Username  │ sentinel                                      │
├───────────┼───────────────────────────────────────────────┤
│ Password  │ Stored in the local .env as POSTGRES_PASSWORD │
├───────────┼───────────────────────────────────────────────┤
│ Container │ EU_Space                                      │
├───────────┼───────────────────────────────────────────────┤
│ Engine    │ PostgreSQL 17 / PostGIS 3.5                   │
└───────────┴───────────────────────────────────────────────┘
```

The server is currently bound to localhost. It is only reachable from the machine
where Docker is running unless the owner explicitly exposes and secures it.

### Start the server

Clone the repository and run:

```sh
cp .env.example .env
docker compose up -d
docker compose ps
```

Ask the repository owner for the shared `POSTGRES_PASSWORD`. Add it to `.env`:

```dotenv
POSTGRES_PASSWORD=replace-with-the-secret
POSTGRES_PORT=55432
```

An `.env.example` file should be used instead of copying a real `.env`. Do not
send the password through source control or public channels.

### Verify the server

```sh
docker compose exec eu_space psql \
  -U sentinel \
  -d EIP \
  -c "SELECT PostGIS_Full_Version();"
```

Expected PostGIS extensions include:

```sql
postgis
postgis_topology
```

### Connect from a local SQL client

Use these connection fields:

```text
Host: 127.0.0.1
Port: 55432
Database: EIP
Username: sentinel
Password: obtain it securely from the repository owner or local `.env`
SSL: require for the team Compose configuration
```

Example connection string:

```text
postgresql://sentinel@127.0.0.1:55432/EIP
```

Example `psql` command:

```sh
psql "postgresql://sentinel@127.0.0.1:55432/EIP"
```

### Live service API

Start the standard Compose stack or the team TLS stack to expose the read-only
PostgREST API on `127.0.0.1:3000`:

```sh
curl "http://127.0.0.1:3000/service_map?select=id,name,category,city,latitude,longitude"
```

Copernicus EMSR860 spatial data:

```sh
curl "http://127.0.0.1:3000/copernicus_ems_map?select=activation_code,title,event_type,country,activation_date,source_url,latitude,longitude"
curl "http://127.0.0.1:3000/emsr860_aoi_map?select=name,geojson,latitude,longitude"
```

The `eu_space_web` database role can read the `public.service_map` view only. It
does not receive write permissions. The API listener is bound to localhost by
default; expose it only through an approved VPN or reverse proxy.

### Inspect the spatial service data

```sql
SELECT name, category, city,
       ST_X(location) AS longitude,
       ST_Y(location) AS latitude
FROM public.services
ORDER BY category, name;
```

Count services by category:

```sql
SELECT category, count(*)
FROM public.services
GROUP BY category
ORDER BY category;
```

## Team and remote access

TLS support is provided as an opt-in team Compose override.

1. Generate a private certificate:

```sh
chmod 700 scripts/generate-team-tls.sh
./scripts/generate-team-tls.sh
```

For production, replace the generated self-signed certificate with a certificate
issued by a trusted internal or public certificate authority.

2. Start PostgreSQL with team TLS settings:

```sh
TEAM_BIND_ADDRESS=127.0.0.1 TEAM_POSTGRES_PORT=55432 \
  docker compose -f compose.team.yaml up -d
```

To make the team endpoint listen on all host interfaces, set
`TEAM_BIND_ADDRESS=0.0.0.0`. Do this only behind a VPN, firewall, or approved
reverse-proxy network.

3. Verify TLS:

```sh
psql "host=127.0.0.1 port=55432 dbname=EIP user=sentinel sslmode=require"
```

The team configuration rejects non-TLS PostgreSQL connections. The server
certificate is mounted from `certs/`, and private certificate material is ignored
by Git.

Preferred remote-access options:

1. Join the team VPN and connect to the PostgreSQL listener.
2. SSH into the database host and use a local database connection.
3. Establish a secure SSH tunnel:

```sh
ssh -L 55432:127.0.0.1:55432 user@database-host
```

Keep the tunnel open, then connect locally on `127.0.0.1:55432`.

Do not expose PostgreSQL directly to the public internet. If a reverse proxy is
used, it must support PostgreSQL protocol passthrough or TLS termination and
must not weaken client verification. Firewall rules should allow only VPN or
approved proxy source addresses.


---
