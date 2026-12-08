[![Tests](https://github.com/navinrtnk/personal-expense-tracker/actions/workflows/test.yml/badge.svg)](https://github.com/navinrtnk/personal-expense-tracker/actions/workflows/test.yml)

# Personal Expense Tracker

A place to keep track of what comes in and what goes out. Create an account,
add your transactions, and pick up where you left off when you sign in again.
Your entries are saved on the server and stay separate from everyone else's.

## Run it locally

You'll need Node.js 24.13 or newer.

```bash
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). This starts both the React app and
the Node API. SQLite creates the database in `data/expenses.sqlite` automatically.

## Try it out

1. Click **Create an account** and use your email and a password with at least 12 characters.
2. Add an expense: **Weekly groceries**, **42.15**, **Food**.
3. Refresh the page, or sign out and back in. Your groceries should still be there.
4. Create a second account in a private window. It starts empty and can't see your entries.

You can also edit, delete, and filter transactions. Totals always include all your
entries, even when you're filtering or moving between pages. Older browser-only
entries stay in that browser; they aren't automatically added to an account.

## Checks

```bash
npm test
npm run lint
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
```

Tests cover the dashboard, accounts, private transactions, validation, and saved
data. The browser test walks through creating an account and using it in a second session.

Built with React, Vite, Express, and SQLite. See [deployment notes](docs/deployment.md)
to run it on a server.
