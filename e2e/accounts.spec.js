import { test, expect } from '@playwright/test'

test('accounts keep transactions across sign-ins and browser sessions', async ({
  page,
  browser,
}) => {
  const email = `alex-${Date.now()}@example.com`
  const password = 'a long example password'
  await page.goto('/')
  await page
    .getByRole('button', { name: 'New here? Create an account' })
    .click()
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click()
  await expect(page.getByText('No transactions yet')).toBeVisible()
  await page.getByRole('button', { name: 'Add Expense', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Add Expense' })
  await dialog.getByLabel('Description').fill('Weekly groceries')
  await dialog.getByLabel('Amount').fill('42.15')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(
    page.getByText('Weekly groceries', { exact: true }),
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByText('Weekly groceries', { exact: true }),
  ).toBeVisible()

  // A separate browser session signs in to the same server-backed account.
  const context = await browser.newContext()
  const other = await context.newPage()
  await other.goto('/')
  await other.getByLabel('Email', { exact: true }).fill(email)
  await other.getByLabel('Password', { exact: true }).fill(password)
  await other.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(
    other.getByText('Weekly groceries', { exact: true }),
  ).toBeVisible()
  await other.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(
    other.getByRole('button', { name: 'Sign in', exact: true }),
  ).toBeVisible()
  await expect(
    other.getByText('Weekly groceries', { exact: true }),
  ).toHaveCount(0)

  await other
    .getByRole('button', { name: 'New here? Create an account' })
    .click()
  await other
    .getByLabel('Email', { exact: true })
    .fill(`other-${Date.now()}@example.com`)
  await other.getByLabel('Password', { exact: true }).fill(password)
  await other
    .getByRole('button', { name: 'Create account', exact: true })
    .click()
  await expect(other.getByText('No transactions yet')).toBeVisible()
  await expect(
    other.getByText('Weekly groceries', { exact: true }),
  ).toHaveCount(0)
  await context.close()

  await page.getByRole('button', { name: 'Edit Weekly groceries' }).click()
  await page.getByRole('dialog').getByLabel('Amount').fill('50')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(
    page.getByRole('listitem').getByText('-$50.00', { exact: true }),
  ).toBeVisible()
  await page.screenshot({
    path: 'test-results/account-dashboard.png',
    fullPage: true,
  })
  await page.getByRole('button', { name: 'Delete Weekly groceries' }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Delete', exact: true })
    .click()
  await expect(page.getByText('No transactions yet')).toBeVisible()
})
