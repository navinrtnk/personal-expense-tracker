# Running on a server

Build the frontend, then start the API. It also serves the built app:

```bash
npm ci
npm run build
NODE_ENV=production APP_ORIGIN=https://expenses.example.com npm start
```

Put an HTTPS reverse proxy in front of port 3001. Set `APP_ORIGIN` to the exact
public origin, without a trailing slash. Production sessions require HTTPS.

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_ORIGIN` | `http://localhost:5173` | Allowed browser origin; required in production |
| `DATABASE_PATH` | `data/expenses.sqlite` | Persistent SQLite file |
| `PORT` | `3001` | API and built frontend port |
| `HOST` | `127.0.0.1` | Use `0.0.0.0` inside a container |

Or build the included Docker image:

```bash
docker build -t expense-tracker .
docker run --rm -p 127.0.0.1:3001:3001 \
  -e APP_ORIGIN=https://expenses.example.com \
  -v expense-data:/app/data expense-tracker
```

Keep the data volume between deployments. Back up SQLite with its online backup
API or stop the app before copying the database and its WAL files. Migrations run
automatically on startup. This setup is intended for one application instance;
multiple replicas need a shared database and rate-limit store.

Passwords use salted scrypt hashes. Sessions expire after seven days, use HTTP-only
cookies, and are revoked on sign-out. The API checks ownership on every transaction
query, validates input, limits requests, and rejects cross-origin writes. Browser
data from the earlier local-storage app is left untouched.

Email verification and password recovery aren't included yet.

See the [API reference](api.md) for endpoints and request formats.
