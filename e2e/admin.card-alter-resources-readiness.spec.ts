import { expect, test } from '@playwright/test'
import type { APIRequestContext, Browser, BrowserContext, Page } from '@playwright/test'
import { createAdminSession } from './helpers/adminSession'

const AUTH_STORAGE_KEY = 'phv-auth-session'

/** Opens the same seeded card the other admin specs use: `Shisui` ships with a populated effect list. */
async function openSeededCardEditor(
  browser: Browser,
  request: APIRequestContext,
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } })
  const adminSession = await createAdminSession(request)

  await context.addInitScript(
    ({ key, session }) => {
      window.localStorage.setItem(key, JSON.stringify(session))
    },
    { key: AUTH_STORAGE_KEY, session: adminSession },
  )

  const page = await context.newPage()
  await page.goto('/admin/cards')

  await expect
    .poll(async () => await page.locator('li button').count(), { timeout: 30_000 })
    .toBeGreaterThan(0)

  await page.locator('#card-admin-search').fill('Shisui')
  const firstTile = page.locator('li button').first()
  await expect(firstTile).toContainText('Shisui', { timeout: 15_000 })
  await firstTile.click()

  await expect(page.getByRole('button', { name: 'Expand effect' }).first()).toBeVisible({ timeout: 15_000 })

  return { context, page }
}

async function selectRuntimeEffectType(page: Page, name: string): Promise<void> {
  await page.getByTestId('effect-runtime-effect-type').first().click()
  await page.getByRole('option', { name }).click()
}

test('an Alter Resources effect can carry summon-card readiness rows and clears them on type switch', async ({ browser, request }) => {
  const { context, page } = await openSeededCardEditor(browser, request)

  // Effects start collapsed; expand one so the panels render.
  await page.getByRole('button', { name: 'Expand effect' }).first().click()
  await expect(page.getByTestId('effect-runtime-effect-type').first()).toBeVisible({ timeout: 10_000 })

  await selectRuntimeEffectType(page, 'Alter Resources')

  const readinessPanel = page.locator('details:has-text("Summon Card Readiness")')
  await expect(readinessPanel).toBeVisible()
  await expect(readinessPanel).toContainText('once-per-turn restriction') // the help text names the balance advice

  await readinessPanel.locator('summary').click()
  await expect(page.getByTestId('summon-card-readiness-row')).toHaveCount(0)

  await page.getByTestId('summon-card-readiness-add').click()
  const row = page.getByTestId('summon-card-readiness-row')
  await expect(row).toHaveCount(1)

  // Target range plus the single Ready operation, so the audience is authored the same way chakra adjustments are.
  const rowSelects = row.first().getByRole('combobox')
  await expect(rowSelects).toHaveCount(2)
  await expect(rowSelects.nth(1)).toContainText('Ready')

  // Staged in the draft only: no server write until Save.
  await expect(page.getByTestId('admin-unsaved-pill')).toBeVisible()

  // Leaving Alter Resources drops the row, exactly like the other Alter Resources payloads.
  await selectRuntimeEffectType(page, 'Change Values')
  await expect(page.locator('details:has-text("Summon Card Readiness")')).toHaveCount(0)

  await selectRuntimeEffectType(page, 'Alter Resources')
  await expect(page.locator('details:has-text("Summon Card Readiness")')).toBeVisible()
  await expect(page.getByTestId('summon-card-readiness-row')).toHaveCount(0)

  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(page.getByTestId('admin-unsaved-pill')).toHaveCount(0)

  await context.close()
})
