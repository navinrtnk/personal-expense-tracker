[![Tests](https://github.com/navinrtnk/personal-expense-tracker/actions/workflows/test.yml/badge.svg)](https://github.com/navinrtnk/personal-expense-tracker/actions/workflows/test.yml)

# Personal Expense Tracker

A place to keep track of what comes in and what goes out. Create an account,
add your transactions, and pick up where you left off when you sign in again.
Your entries are saved on the server and stay separate from everyone else's.

![Dashboard showing the balance, income, expenses, and six saved transactions](docs/screenshots/dashboard.png)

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

Older browser-only entries stay in that browser; they aren't automatically added
to an account.

## A quick look

**Your own account.** Sign up and come back to your saved transactions whenever you need them.

![Create an account with an email and password](docs/screenshots/account.png)

**Add income or expenses.** Give each entry a description, amount, category, and date.

![Adding a coffee expense with an amount, category, and date](docs/screenshots/add-expense.png)

**Find what you need.** Combine type and category filters without changing your overall totals.

![Housing expenses filtered from six transactions while the summary totals stay unchanged](docs/screenshots/filters.png)

**Fix an entry.** Click a transaction to update its details.

![Editing the amount of a saved grocery expense](docs/screenshots/edit-expense.png)

**Delete with a second look.** Confirm before removing a transaction.

![Confirmation dialog before deleting a movie expense](docs/screenshots/delete-confirmation.png)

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
