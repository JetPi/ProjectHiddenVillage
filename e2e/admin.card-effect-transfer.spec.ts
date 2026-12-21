import { expect, test } from '@playwright/test'
import type { APIRequestContext, Browser, BrowserContext, Page } from '@playwright/test'
import { createAdminSession } from './helpers/adminSession'

const AUTH_STORAGE_KEY = 'phv-auth-session'

type IExportedEffectEnvelope = {
  kind: string
  version: number
  sourceCard: { id: string | null; displayName: string | null }
  effect: Record<string, unknown>
}

/**
 * Opens the same seeded card the card-effects spec uses: `Shisui` ships with a populated effect list, so the
 * transfer specs do not have to mint their own fixture.
 */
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

  // The editor hydrates asynchronously; an expanded effect is what proves the draft has arrived.
  await expect(page.getByRole('button', { name: 'Expand effect' }).first()).toBeVisible({ timeout: 15_000 })

  return { context, page }
}

async function copyFirstEffectExport(page: Page): Promise<{ payload: IExportedEffectEnvelope; raw: string }> {
  await page.getByTestId('effect-export').first().click()
  await expect(page.getByText('Effect copied to the clipboard.')).toBeVisible({ timeout: 10_000 })

  const raw = await page.evaluate(() => navigator.clipboard.readText())

  return { payload: JSON.parse(raw) as IExportedEffectEnvelope, raw }
}

test('exporting one effect copies a versioned single-effect payload', async ({ browser, request }) => {
  const { context, page } = await openSeededCardEditor(browser, request)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])

  const firstEffectId = await page
    .getByTestId('effect-card')
    .first()
    .locator('input[type="text"]')
    .first()
    .inputValue()

  const { payload } = await copyFirstEffectExport(page)

  expect(payload.kind).toBe('phv.card-effect')
  expect(payload.version).toBe(1)
  expect(payload.effect.id).toBe(firstEffectId)
  expect(payload.effect).toHaveProperty('targetRules')
  expect(payload.effect).toHaveProperty('contextRules')
  // Card conditions are card-level, so a single-effect payload never carries them.
  expect(payload).not.toHaveProperty('conditions')

  await context.close()
})

test('the import dialog replaces an effect in place and keeps the slot id', async ({ browser, request }) => {
  const { context, page } = await openSeededCardEditor(browser, request)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])

  const effectCards = page.getByTestId('effect-card')
  const originalCount = await effectCards.count()
  expect(originalCount).toBeGreaterThan(0)

  const slotIdInput = effectCards.first().locator('input[type="text"]').first()
  const slotId = await slotIdInput.inputValue()

  const { payload } = await copyFirstEffectExport(page)
  const payloadText = JSON.stringify({
    ...payload,
    effect: {
      ...payload.effect,
      id: 'imported-effect',
      onSuccessEffectId: null,
      onFailureEffectId: null,
    },
  })

  const effectPatches: string[] = []
  page.on('request', (outgoing) => {
    if (outgoing.method() === 'PATCH' && outgoing.url().includes('/effects')) {
      effectPatches.push(outgoing.url())
    }
  })

  // One import button: the payload itself says it is a single effect, so the dialog asks where it goes.
  await page.getByTestId('admin-effects-import-open').click()
  await expect(page.getByTestId('admin-effects-import-dialog')).toBeVisible()
  await page.getByTestId('admin-effects-import-payload').fill(payloadText)
  await expect(page.getByText('Where should this effect go?')).toBeVisible()

  await page.locator('#card-effects-import-target').click()
  await page.getByRole('option', { name: `Replace ${slotId}` }).click()

  const summary = page.getByTestId('admin-effects-import-summary')
  await expect(summary).toContainText(`Ready to import effect ${slotId}`)
  await expect(summary).toContainText('keeps its own branch links')
  await expect(page.getByTestId('admin-effects-import-confirm')).toHaveText('Replace Effect')

  await page.getByTestId('admin-effects-import-confirm').click()
  await expect(page.getByTestId('admin-effects-import-dialog')).toHaveCount(0)

  // Replace, not append: the list length is unchanged and the slot still carries its original id.
  await expect(effectCards).toHaveCount(originalCount)
  await expect(slotIdInput).toHaveValue(slotId)
  await expect(page.getByTestId('admin-unsaved-pill')).toBeVisible()

  await page.waitForTimeout(500)
  expect(effectPatches).toEqual([])

  // Reset discards the staged import, so the seeded catalogue is left exactly as it was found.
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(page.getByTestId('admin-unsaved-pill')).toHaveCount(0)

  await context.close()
})

test('a single effect can be added as a new effect, re-keying a colliding id', async ({ browser, request }) => {
  const { context, page } = await openSeededCardEditor(browser, request)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])

  const effectCards = page.getByTestId('effect-card')
  const originalCount = await effectCards.count()

  const { payload, raw } = await copyFirstEffectExport(page)
  const sourceId = String(payload.effect.id)

  await page.getByTestId('admin-effects-import-open').click()
  await page.getByTestId('admin-effects-import-payload').fill(raw)

  // Adding a new effect is the default destination, so no extra click is needed.
  await expect(page.getByTestId('admin-effects-import-confirm')).toHaveText('Add Effect')

  const summary = page.getByTestId('admin-effects-import-summary')
  await expect(summary).toContainText(`Ready to import effect ${sourceId}-2`)
  await expect(summary).toContainText(`already uses the id ${sourceId}`)

  await page.getByTestId('admin-effects-import-confirm').click()
  await expect(page.getByTestId('admin-effects-import-dialog')).toHaveCount(0)

  await expect(effectCards).toHaveCount(originalCount + 1)
  await expect(effectCards.last().locator('input[type="text"]').first()).toHaveValue(`${sourceId}-2`)
  await expect(page.getByTestId('admin-unsaved-pill')).toBeVisible()

  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(effectCards).toHaveCount(originalCount)

  await context.close()
})

test('the same dialog handles a card payload and rejects malformed effects', async ({ browser, request }) => {
  const { context, page } = await openSeededCardEditor(browser, request)

  const error = page.getByTestId('admin-effects-import-error')
  const confirm = page.getByTestId('admin-effects-import-confirm')

  await page.getByTestId('admin-effects-import-open').click()
  await expect(confirm).toBeDisabled()

  await page.getByTestId('admin-effects-import-payload').fill('{ not json')
  await expect(error).toContainText('not valid JSON')
  await expect(confirm).toBeDisabled()

  // A card payload needs no destination and replaces everything when confirmed.
  await page.getByTestId('admin-effects-import-payload').fill(JSON.stringify({
    kind: 'phv.card-effects',
    version: 1,
    conditions: ['Rush'],
    effects: [{ id: 'first' }, { id: 'second' }],
  }))
  await expect(page.getByTestId('admin-effects-import-summary')).toContainText('2 effects')
  await expect(page.getByText('Where should this effect go?')).toHaveCount(0)
  await expect(confirm).toHaveText('Replace Effects')
  await expect(confirm).toBeEnabled()

  // A single effect switches the dialog to the effect summary plus a destination picker.
  await page.getByTestId('admin-effects-import-payload').fill(JSON.stringify({ id: 'solo-effect' }))
  await expect(page.getByTestId('admin-effects-import-summary')).toContainText('Ready to import effect solo-effect')
  await expect(page.getByText('Where should this effect go?')).toBeVisible()
  await expect(confirm).toHaveText('Add Effect')

  // A structurally broken effect is refused before it can crash a panel.
  await page.getByTestId('admin-effects-import-payload').fill(JSON.stringify({
    kind: 'phv.card-effect',
    version: 1,
    effect: { id: 'broken', targetRules: 'nope' },
  }))
  await expect(error).toContainText('targetRules must be an object')
  await expect(confirm).toBeDisabled()

  // A payload from a newer client is refused rather than half-understood.
  await page.getByTestId('admin-effects-import-payload').fill(JSON.stringify({
    kind: 'phv.card-effect',
    version: 99,
    effect: { id: 'future' },
  }))
  await expect(error).toContainText('newer admin client')
  await expect(confirm).toBeDisabled()

  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByTestId('admin-effects-import-dialog')).toHaveCount(0)

  await context.close()
})
