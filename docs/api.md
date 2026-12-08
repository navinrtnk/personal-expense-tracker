# API

All routes start with `/api`. Writes accept JSON and require
`X-Requested-With: expense-tracker`. Browser requests must come from `APP_ORIGIN`.
Sign-in sets an HTTP-only cookie; send it with later requests. Responses aren't cached.

| Method | Route | What it does |
| --- | --- | --- |
| POST | `/auth/register` | Create an account with `{ email, password }` and sign in |
| POST | `/auth/login` | Sign in with `{ email, password }` |
| GET | `/auth/me` | Return the signed-in user |
| POST | `/auth/logout` | Revoke the current session |
| GET | `/transactions` | List the current user's transactions and totals |
| POST | `/transactions` | Add a transaction |
| PUT | `/transactions/:id` | Replace a transaction's editable fields |
| DELETE | `/transactions/:id` | Delete a transaction |

A transaction body looks like this:

```json
{
  "description": "Weekly groceries",
  "amount": 42.15,
  "type": "expense",
  "category": "Food",
  "date": "2026-12-07"
}
```

Amounts are positive USD values with at most two decimal places. Income uses the
`Income` category; expenses use `Food`, `Housing`, `Transportation`, `Entertainment`,
or `Other`. IDs and ownership are assigned by the server.

The list accepts `type`, `category`, `page` (starting at 1), and `pageSize` (1–100,
default 20). Results are ordered by date, creation time, then ID, all descending.
An out-of-range page is clamped to the last page. The response contains
`transactions`, the filtered `total`, `page`, `pageSize`, and `summary` with
`count`, `income`, `expenses`, and `balance` across all the user's entries.

Errors return `{ "error": "A readable message." }` with status 400 for invalid input,
401 for a missing or expired session, 403 for a rejected write origin/header,
404 for a missing or inaccessible entry, 409 for an existing email, or 429 for
too many requests. Create returns 201; delete and sign-out return 204.
