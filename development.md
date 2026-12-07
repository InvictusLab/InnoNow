# FastAPI Project - Development

## Local Development

For local development, run PostgreSQL and Mailpit with Docker Compose, and run the FastAPI and Vite development servers locally.

Start PostgreSQL and Mailpit from the project root and wait for the database health check to pass before running migrations.

```bash
docker compose up -d --wait db mailpit
```

Then, from the project root, install the dependencies (syncing inside `backend/` would remove the root dev tools, prek and zizmor, that the Git hooks run):

```bash
uv sync
```

From the `backend` directory, prepare the database:

```bash
uv run bash scripts/prestart.sh
```

Start the FastAPI development server:

```bash
uv run fastapi dev
```

In another terminal, from the project root, install the frontend dependencies and start the Vite development server:

```bash
bun install
bun run dev
```

Now you can open these URLs:

Frontend development server: <http://localhost:5173>

Backend API: <http://localhost:8000>

Automatic interactive API documentation with Swagger UI: <http://localhost:8000/docs>

Mailpit: <http://localhost:8035>

The Vite development server proxies `/api` requests to `http://localhost:8000` by default. To target a different backend port, set `BACKEND_PORT` when starting Vite (for example, `BACKEND_PORT=8001 bun run dev --port 5174`).

### Running from VS Code

Choose `Full Stack: Run (8000/5173)` or `Full Stack: Debug (8001/5174)` for the desired FastAPI/Vite port pair. Both support **Start Debugging** (F5) and **Run Without Debugging** (Ctrl+F5). If you change a FastAPI port in `.vscode/launch.json`, update `BACKEND_PORT` in the matching Vite configuration.

Launching FastAPI on its own or in either full-stack configuration silently starts PostgreSQL and Mailpit, then runs backend initialization. Launching Vite on its own skips this preparation. Open the **Debug Console** to read service logs and use its session selector to switch between services.

Manual tasks under **Tasks: Run Task** focus a shared terminal, stream output there and leave it open for reuse. If automatic preparation fails, choose `backend: prestart` to rerun both preparation steps and see their output for that run.

### Frontend Served by FastAPI

Build the frontend from the `frontend` directory:

```bash
bun run build
```

The build is written to `backend/app/frontend` and served by FastAPI at <http://localhost:8000>. Rebuild the frontend after making frontend changes.

## Full Stack with Docker Compose

To run the backend and built frontend in Docker Compose:

```bash
docker compose run --rm backend bash scripts/prestart.sh
docker compose watch
```

Now you can open these URLs:

Application, with the frontend and API served by FastAPI: <http://localhost:8000>

Automatic interactive API documentation with Swagger UI: <http://localhost:8000/docs>

Adminer, database web administration: <http://localhost:8080>

Traefik UI, to see how the routes are being handled by the proxy: <http://localhost:8090>

Mailpit: <http://localhost:8035>

Stop a locally running FastAPI server before starting the Compose backend because both use port `8000`.

**Note**: The first time you start the stack, it might take a minute for all the services to be ready. To monitor it, use `docker compose logs`, or `docker compose logs backend` for the backend service.

## Mailpit

[Mailpit](https://mailpit.axllent.org) captures emails sent during local development instead of delivering them. The local backend connects to it at `localhost:1035`, and the Compose backend connects to the `mailpit` service. Captured emails are available at <http://localhost:8035>. The published ports listen on all interfaces, so remote devices can use `http://<dev-machine-IP>:8035`.

## Docker Compose Files and Environment Variables

The main `compose.yml` file contains the configuration shared by the whole stack. Docker Compose loads it automatically.

Docker Compose automatically loads `compose.override.yml` on top of `compose.yml` for local development. When you run `docker compose watch`, it syncs backend source changes into the running container. Changes to `backend/pyproject.toml` or frontend source files trigger a rebuild of the backend image, which includes the built frontend.

The `compose.deploy.yml` file contains the deployment-specific settings, including HTTPS and automatic certificate handling. It is explicitly combined with `compose.yml` when deploying the application.

The backend reads local settings from the `.env` file. Docker Compose also uses it for variable interpolation and passes the settings each container needs.

After changing variables, make sure you restart the stack:

```bash
docker compose watch
```

## The `.env` File

The tracked `.env` file contains local development defaults, passwords, and other configuration. Its hostnames use `localhost` for processes running on your machine. Docker Compose overrides hostnames such as the database and SMTP server with their Compose service names.

Do not store deployment secrets in `.env`. Configure them as described in the [FastAPI Cloud deployment guide](./deployment.md) or the [Docker Compose deployment guide](./deployment-docker-compose.md).

## Pre-commit Hooks and Code Linting

The project uses [prek](https://prek.j178.dev/), a modern alternative to [pre-commit](https://pre-commit.com/), for code linting and formatting.

You can find a file `.pre-commit-config.yaml` with configurations at the root of the project.

### Install `prek` to Run Automatically

`prek` is already part of the dependencies of the project.

From the project root, install the `pre-commit` and `commit-msg` Git hooks. Run this command again if you previously installed only the `pre-commit` hook.

```bash
uv run prek install -f
```

The `-f` flag replaces existing hooks of these types. At commit time, `pre-commit` runs the code checks and formatters. If a formatter changes a file, review and stage the changes before retrying.

The `commit-msg` hook checks the message against the [repository commit rules](./AGENTS.md#commits-and-pull-requests).

```bash
git commit -m "fix(auth): reject expired password reset tokens"
```

### Run `prek` Manually

To run the `pre-commit` checks on all files, run this command from the project root.

```bash
uv run prek run --all-files
```

## Adding a language

Copy [the English Fluent catalog](backend/app/locales/en.ftl) to
`backend/app/locales/<language-tag>.ftl`, for example `fr.ftl`. Set
`locale-name` to the language's own name and translate the messages while
keeping their IDs and variable names. React, FastAPI, and email rendering
discover the file from the same directory. Missing translations fall back
to English.

Run the backend catalog tests from `backend/` with
`uv run pytest tests/test_i18n.py`, then rebuild and deploy as usual.
