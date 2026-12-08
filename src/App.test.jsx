import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { api } from './utils/api'
import { sampleTransactions } from './test/transactions'

vi.mock('./utils/api', () => ({ api: vi.fn() }))
let transactions
let account

function listing(path) {
  const params = new URL(path, 'http://localhost').searchParams
  const filtered = transactions.filter(
    (row) =>
      (!params.get('type') ||
        params.get('type') === 'all' ||
        row.type === params.get('type')) &&
      (!params.get('category') ||
        params.get('category') === 'all' ||
        row.category === params.get('category')),
  )
  const income =
    transactions
      .filter((row) => row.type === 'income')
      .reduce((total, row) => total + Math.round(row.amount * 100), 0) / 100
  const expenses =
    transactions
      .filter((row) => row.type === 'expense')
      .reduce((total, row) => total + Math.round(row.amount * 100), 0) / 100
  return {
    transactions: filtered,
    total: filtered.length,
    page: 1,
    pageSize: 20,
    summary: {
      count: transactions.length,
      income,
      expenses,
      balance: (Math.round(income * 100) - Math.round(expenses * 100)) / 100,
    },
  }
}

beforeEach(() => {
  transactions = structuredClone(sampleTransactions)
  account = { id: 'alex', email: 'alex@example.com' }
  api.mockReset()
  api.mockImplementation(async (path, options = {}) => {
    if (path === '/auth/me') {
      if (!account)
        throw Object.assign(new Error('Please sign in to continue.'), {
          status: 401,
        })
      return { user: account }
    }
    if (path === '/auth/logout') return null
    if (path.startsWith('/auth/'))
      return { user: { id: 'alex', email: options.body.email } }
    if (!options.method || options.method === 'GET') return listing(path)
    if (options.method === 'POST')
      transactions.unshift({ ...options.body, id: 'new-transaction' })
    if (options.method === 'PUT')
      transactions = transactions.map((row) =>
        row.id === path.split('/').at(-1)
          ? { ...options.body, id: row.id }
          : row,
      )
    if (options.method === 'DELETE')
      transactions = transactions.filter(
        (row) => row.id !== path.split('/').at(-1),
      )
    return null
  })
})

async function openDashboard() {
  render(<App />)
  await screen.findByText('4 items')
}

describe('initial expense tracker dashboard', () => {
  it('renders the sample transactions and calculated summary', async () => {
    await openDashboard()

    expect(
      screen.getByRole('heading', { name: 'Expense Tracker' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Add Income' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Add Expense' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('4 items')).toBeInTheDocument()
    expect(await screen.findByText('Monthly paycheck')).toBeInTheDocument()
    expect(await screen.findByText('Apartment rent')).toBeInTheDocument()
    expect(await screen.findByText('$2,313.58')).toBeInTheDocument()
    expect(await screen.findByText('$3,650.00')).toBeInTheDocument()
    expect(await screen.findByText('$1,336.42')).toBeInTheDocument()
  })

  it('keeps transaction forms closed until an action is selected', async () => {
    await openDashboard()

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('adding transactions', () => {
  it('adds an expense and updates the list and summary', async () => {
    const user = userEvent.setup()
    await openDashboard()

    await user.click(screen.getByRole('button', { name: 'Add Expense' }))

    const dialog = screen.getByRole('dialog', { name: 'Add Expense' })
    const category = within(dialog).getByLabelText('Category')

    expect(category).toBeEnabled()
    expect(
      within(category).queryByRole('option', { name: 'Income' }),
    ).not.toBeInTheDocument()

    await user.type(
      within(dialog).getByLabelText('Description'),
      'Electric bill',
    )
    await user.type(within(dialog).getByLabelText('Amount'), '124.50')
    await user.selectOptions(category, 'Housing')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText('5 items')).toBeInTheDocument()
    expect(await screen.findByText('Electric bill')).toBeInTheDocument()
    expect(await screen.findByText('-$124.50')).toBeInTheDocument()
    expect(await screen.findByText('$2,189.08')).toBeInTheDocument()
    expect(await screen.findByText('$1,460.92')).toBeInTheDocument()
  })

  it('adds income with the Income category locked', async () => {
    const user = userEvent.setup()
    await openDashboard()

    await user.click(screen.getByRole('button', { name: 'Add Income' }))

    const dialog = screen.getByRole('dialog', { name: 'Add Income' })
    const category = within(dialog).getByLabelText('Category')

    expect(category).toBeDisabled()
    expect(category).toHaveValue('Income')

    await user.type(within(dialog).getByLabelText('Description'), 'Bonus')
    await user.type(within(dialog).getByLabelText('Amount'), '500')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText('Bonus')).toBeInTheDocument()
    expect(await screen.findByText('+$500.00')).toBeInTheDocument()
    expect(await screen.findByText('$2,813.58')).toBeInTheDocument()
    expect(await screen.findByText('$4,150.00')).toBeInTheDocument()
  })

  it('shows a validation error for an incomplete transaction', async () => {
    const user = userEvent.setup()
    await openDashboard()

    await user.click(screen.getByRole('button', { name: 'Add Expense' }))

    const dialog = screen.getByRole('dialog', { name: 'Add Expense' })
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'Enter a description between 1 and 200 characters.',
    )
    expect(
      screen.getByRole('dialog', { name: 'Add Expense' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('4 items')).toBeInTheDocument()
  })
})

describe('deleting transactions', () => {
  it('keeps a transaction when deletion is canceled', async () => {
    const user = userEvent.setup()
    await openDashboard()

    await user.click(
      screen.getByRole('button', { name: 'Delete Apartment rent' }),
    )

    const dialog = screen.getByRole('dialog', { name: 'Delete transaction?' })
    expect(within(dialog).getByText('Apartment rent')).toBeInTheDocument()
    expect(
      screen.queryByRole('dialog', { name: 'Edit Expense' }),
    ).not.toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText('Apartment rent')).toBeInTheDocument()
    expect(await screen.findByText('4 items')).toBeInTheDocument()
  })

  it('deletes a transaction and recalculates the summary', async () => {
    const user = userEvent.setup()
    await openDashboard()

    await user.click(screen.getByRole('button', { name: 'Delete Grocery run' }))

    const dialog = screen.getByRole('dialog', { name: 'Delete transaction?' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText('3 items')).toBeInTheDocument()
    expect(screen.queryByText('Grocery run')).not.toBeInTheDocument()
    expect(await screen.findByText('3 items')).toBeInTheDocument()
    expect(await screen.findByText('$2,400.00')).toBeInTheDocument()
    expect(await screen.findByText('$1,250.00')).toBeInTheDocument()
  })
})

describe('editing transactions', () => {
  it('edits a transaction and recalculates the summary', async () => {
    const user = userEvent.setup()
    await openDashboard()

    await user.click(screen.getByRole('button', { name: 'Edit Grocery run' }))

    const dialog = screen.getByRole('dialog', { name: 'Edit Expense' })
    const description = within(dialog).getByLabelText('Description')
    const amount = within(dialog).getByLabelText('Amount')
    const category = within(dialog).getByLabelText('Category')

    expect(description).toHaveValue('Grocery run')
    expect(amount).toHaveValue(86.42)
    expect(category).toHaveValue('Food')

    await user.clear(description)
    await user.type(description, 'Weekly groceries')
    await user.clear(amount)
    await user.type(amount, '100')
    await user.selectOptions(category, 'Other')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText('Weekly groceries')).toBeInTheDocument()
    expect(screen.queryByText('Grocery run')).not.toBeInTheDocument()
    expect(await screen.findByText('Other · Jul 28, 2026')).toBeInTheDocument()
    expect(await screen.findByText('-$100.00')).toBeInTheDocument()
    expect(await screen.findByText('4 items')).toBeInTheDocument()
    expect(await screen.findByText('$2,300.00')).toBeInTheDocument()
    expect(await screen.findByText('$1,350.00')).toBeInTheDocument()
  })
})

describe('filtering transactions', () => {
  it('filters the list by income without changing summary totals', async () => {
    const user = userEvent.setup()
    await openDashboard()

    await user.selectOptions(screen.getByLabelText('Type'), 'income')

    expect(await screen.findByText('2 of 4 items')).toBeInTheDocument()
    expect(await screen.findByText('Monthly paycheck')).toBeInTheDocument()
    expect(await screen.findByText('Freelance project')).toBeInTheDocument()
    expect(screen.queryByText('Apartment rent')).not.toBeInTheDocument()
    expect(screen.queryByText('Grocery run')).not.toBeInTheDocument()
    expect(await screen.findByText('$2,313.58')).toBeInTheDocument()
    expect(await screen.findByText('$3,650.00')).toBeInTheDocument()
    expect(await screen.findByText('$1,336.42')).toBeInTheDocument()
  })

  it('combines expense and category filters', async () => {
    const user = userEvent.setup()
    await openDashboard()

    await user.selectOptions(screen.getByLabelText('Type'), 'expense')
    await user.selectOptions(screen.getByLabelText('Category'), 'Housing')

    expect(await screen.findByText('1 of 4 items')).toBeInTheDocument()
    expect(await screen.findByText('Apartment rent')).toBeInTheDocument()
    expect(screen.queryByText('Grocery run')).not.toBeInTheDocument()
    expect(
      within(screen.getByLabelText('Category')).queryByRole('option', {
        name: 'Income',
      }),
    ).not.toBeInTheDocument()
  })

  it('resets an incompatible category when the type changes', async () => {
    const user = userEvent.setup()
    await openDashboard()

    await user.selectOptions(screen.getByLabelText('Category'), 'Food')
    await user.selectOptions(screen.getByLabelText('Type'), 'income')

    expect(screen.getByLabelText('Category')).toHaveValue('all')
    expect(await screen.findByText('2 of 4 items')).toBeInTheDocument()
  })

  it('shows a no-results state and clears all filters', async () => {
    const user = userEvent.setup()
    await openDashboard()

    await user.selectOptions(screen.getByLabelText('Type'), 'expense')
    await user.selectOptions(screen.getByLabelText('Category'), 'Entertainment')

    expect(await screen.findByText('0 of 4 items')).toBeInTheDocument()
    expect(
      await screen.findByText('No matching transactions'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('No transactions match the selected filters.'),
    ).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: 'Clear transaction filters' }),
    )

    expect(screen.getByLabelText('Type')).toHaveValue('all')
    expect(screen.getByLabelText('Category')).toHaveValue('all')
    expect(await screen.findByText('4 items')).toBeInTheDocument()
    expect(await screen.findByText('Grocery run')).toBeInTheDocument()
  })
})

describe('accounts and loading states', () => {
  it('ignores stale results when filters change before an earlier request finishes', async () => {
    const user = userEvent.setup()
    await openDashboard()
    let resolveEarlier
    api.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveEarlier = resolve
        }),
    )
    await user.selectOptions(screen.getByLabelText('Category'), 'Food')
    await user.selectOptions(screen.getByLabelText('Type'), 'income')
    expect(await screen.findByText('2 of 4 items')).toBeInTheDocument()
    await act(async () =>
      resolveEarlier(listing('/transactions?category=Food')),
    )
    expect(screen.queryByText('Grocery run')).not.toBeInTheDocument()
    expect(screen.getByText('2 of 4 items')).toBeInTheDocument()
  })

  it('prevents duplicate saves while the server is responding', async () => {
    const user = userEvent.setup()
    await openDashboard()
    await user.click(screen.getByRole('button', { name: 'Add Expense' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Description'), 'Coffee')
    await user.type(within(dialog).getByLabelText('Amount'), '5')
    let finishSave
    api.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishSave = resolve
        }),
    )
    await user.dblClick(within(dialog).getByRole('button', { name: 'Save' }))
    expect(
      within(dialog).getByRole('button', { name: 'Saving…' }),
    ).toBeDisabled()
    expect(
      api.mock.calls.filter(([, options]) => options?.method === 'POST'),
    ).toHaveLength(1)
    await user.keyboard('{Escape}')
    expect(dialog).toBeInTheDocument()
    await act(async () => finishSave(null))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('registers, opens an empty account, and signs out without exposing previous data', async () => {
    account = null
    transactions = []
    const user = userEvent.setup()
    render(<App />)
    await user.click(
      await screen.findByRole('button', {
        name: 'New here? Create an account',
      }),
    )
    await user.type(screen.getByLabelText('Email'), 'new@example.com')
    await user.type(screen.getByLabelText('Password'), 'a long test password')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('No transactions yet')).toBeInTheDocument()
    expect(api).toHaveBeenCalledWith('/auth/register', {
      method: 'POST',
      body: {
        email: 'new@example.com',
        password: 'a long test password',
      },
    })
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(
      await screen.findByRole('button', { name: 'Sign in' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('No transactions yet')).not.toBeInTheDocument()
  })

  it('shows a sign-in error and lets the user retry', async () => {
    account = null
    const user = userEvent.setup()
    render(<App />)
    await screen.findByRole('button', { name: 'Sign in' })
    await user.type(screen.getByLabelText('Email'), 'alex@example.com')
    await user.type(screen.getByLabelText('Password'), 'a long test password')
    api.mockRejectedValueOnce(new Error('Email or password is incorrect.'))
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Email or password is incorrect.',
    )
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('4 items')).toBeInTheDocument()
  })

  it('does not silently turn a server outage into a signed-out account', async () => {
    api.mockRejectedValueOnce(new Error('Could not reach the server.'))
    const user = userEvent.setup()
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not reach the server.',
    )
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('4 items')).toBeInTheDocument()
  })

  it('keeps failed edits open with the entered values and leaves totals unchanged', async () => {
    const user = userEvent.setup()
    await openDashboard()
    await user.click(screen.getByRole('button', { name: 'Edit Grocery run' }))
    const dialog = screen.getByRole('dialog')
    await user.clear(within(dialog).getByLabelText('Amount'))
    await user.type(within(dialog).getByLabelText('Amount'), '100')
    api.mockRejectedValueOnce(new Error('Could not save. Please try again.'))
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Could not save.',
    )
    expect(within(dialog).getByLabelText('Amount')).toHaveValue(100)
    expect(await screen.findByText('$2,313.58')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(await screen.findByText('$2,300.00')).toBeInTheDocument()
  })

  it('handles failed deletion without removing the transaction', async () => {
    const user = userEvent.setup()
    await openDashboard()
    await user.click(screen.getByRole('button', { name: 'Delete Grocery run' }))
    api.mockRejectedValueOnce(new Error('Could not delete.'))
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Delete',
      }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not delete.',
    )
    expect(await screen.findByText('4 items')).toBeInTheDocument()
  })

  it('clears private data when the session expires', async () => {
    const user = userEvent.setup()
    await openDashboard()
    api.mockRejectedValueOnce(
      Object.assign(new Error('Please sign in.'), { status: 401 }),
    )
    await user.selectOptions(screen.getByLabelText('Type'), 'income')
    expect(
      await screen.findByRole('button', { name: 'Sign in' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Monthly paycheck')).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Your session expired.')
  })

  it('uses server pagination without changing the overall totals', async () => {
    const user = userEvent.setup()
    await openDashboard()
    api.mockResolvedValueOnce({
      ...listing('/transactions'),
      total: 21,
      pageSize: 20,
    })
    await user.selectOptions(screen.getByLabelText('Type'), 'expense')
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    expect(api).toHaveBeenLastCalledWith(
      '/transactions?type=expense&category=all&page=2',
      expect.any(Object),
    )
    expect(await screen.findByText('$2,313.58')).toBeInTheDocument()
  })

  it('keeps keyboard focus inside a modal and closes it with Escape', async () => {
    const user = userEvent.setup()
    await openDashboard()
    await user.click(screen.getByRole('button', { name: 'Add Expense' }))
    const dialog = screen.getByRole('dialog')
    within(dialog).getByRole('button', { name: 'Save' }).focus()
    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: 'Save' }),
    )
    await user.tab()
    expect(within(dialog).getByRole('button', { name: 'Close' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add Expense' })).toHaveFocus()
  })
})
