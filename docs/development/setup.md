# Local development

## Versions

| Layer | Version |
|---|---|
| Java | `21` compilation target, `25` in Docker |
| Node.js | `24.11.1` (see `.nvmrc`) |
| Spring Boot | `4.0.6` |
| PostgreSQL | `17` |
| React | `19` |
| TypeScript | `6` |
| Vite | `8` |

Agents must ask for `backend/.env` if it is missing. The initial configuration below is for the developer setting up the checkout.

## Start

Use Docker Desktop with Compose v2 and Node.js 24.11.1 with npm. With nvm, run
`nvm install` from the repository root to select the pinned version.
Start each terminal in the repository root.

### 1. Configure the environment and start PostgreSQL

On a fresh clone, create the ignored local configuration file.

```bash
cp backend/.env.example backend/.env
```

Replace the placeholder passwords and set `APP_JWT_SECRET` before starting. Use the same
password for `POSTGRES_PASSWORD` and `SPRING_DATASOURCE_PASSWORD`. Generate
a separate secret with `openssl rand -hex 32`. Use plain alphanumeric values
so Docker and the shell interpret them consistently. Keep `backend/.env` private.

```bash
docker compose up -d --wait postgres
```

Compose uses port 5432 and the container name `tile-postgres`. PostgreSQL
applies the credentials only when initializing an empty data volume.

#### Upgrades and JWT secret rotation

The backend refuses to start if `APP_JWT_SECRET` is missing or blank. If you
used the old shared default, generate a new secret before upgrading and set it
in `backend/.env` or your deployment's secret store. Keep an existing private
secret unchanged to preserve active sessions.

To rotate the secret, generate a fresh value with `openssl rand -hex 32`,
update all backend instances together and restart them. Tokens signed with
the previous secret will fail verification. Users must sign in again.

#### Optional bootstrap account

To create a local account at startup, set both `APP_BOOTSTRAP_USERNAME` and
`APP_BOOTSTRAP_PASSWORD` in `backend/.env` before starting the backend. Use a
unique password. If either setting is missing or blank, startup skips account
creation. You can clear both settings after the first successful login.

On upgrade, check for the former default account (`testuser`) and any old
bootstrap settings in your deployment. Remove unused settings and reset the
password of any account that used the shared credentials through your account
administration process. Changing or clearing these settings never updates or
removes an existing account.

### 2. Start the backend

Run Maven in Docker. The URL override lets the container reach PostgreSQL
through the host. Leave this terminal running.

```bash
docker run --rm -p 127.0.0.1:8080:8080 --env-file backend/.env \
  --add-host=host.docker.internal:host-gateway \
  -e SPRING_DATASOURCE_URL=jdbc:postgresql://host.docker.internal:5432/tile \
  -v "$PWD/backend":/app -v tessera-m2:/root/.m2 -w /app \
  maven:3.9.11-eclipse-temurin-25 mvn spring-boot:run
```

Alternatively, with JDK 21 and Maven 3.9.11 installed locally, export the
settings in a subshell. Compose supplies the file only to PostgreSQL.

```bash
(
  cd backend || exit 1
  set -a
  . ./.env
  set +a
  mvn spring-boot:run
)
```

For an IDE run, set the working directory to `backend/` and load
`backend/.env` into the run configuration's environment. Flyway reads
migrations from both `src/main/resources/db/migration` and the classpath.

### 3. Start the frontend and verify sign-in

Wait until `curl -fs http://localhost:8080/actuator/health` answers `{"status":"UP"}`. Then, in another
terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open [the editor](http://localhost:5173) and register or sign in with an
existing account. If you enabled bootstrap, use the credentials you configured.
Vite proxies `/api` and `/assets` to `http://localhost:8080`.
