# Single Effect Import/Export

## Goal

Transfer one authored effect between cards without dragging the whole card's condition and effect list
along. Card-level transfer already exists (see [`card-effects-import-export.md`](./card-effects-import-export.md)).
Both flows now share **one Import modal** and **one paste field**: the payload says what it is, and the
author places it. Export stays explicit - the header button exports the whole card, each effect card
exports just that effect.

## Landing modes

- **Add as a new effect** (default): appends the imported effect, re-keying a colliding id with `-2`,
  `-3`, ... and resolving branch pointers against the destination's effect ids (unresolved ones are
  dropped and reported).
- **Replace `<effect>`**: picked from the modal's destination select; the slot keeps its own id and
  `onSuccessEffectId` / `onFailureEffectId`, so other effects on the card keep pointing at it. The
  payload's links are discarded and reported.

Nothing is written to the server on import: it only mutates the draft, so Save, the unsaved-changes
guard and server validation still apply. Replaced slots expand for review; appended effects collapse.

## Payload contract

| Payload | Detected by | Effect |
| --- | --- | --- |
| `phv.card-effects` envelope | `kind`, or an object with `effects` / `conditions` | card mode: replaces every condition and effect |
| bare array of 2+ effects | array length | card mode |
| `phv.card-effect` envelope | `kind` | effect mode: destination picker, conditions untouched |
| bare effect object | carries at least one effect key | effect mode |
| bare one-element array | array length | effect mode |

`phv.card-effect` shape:

```json
{
  "kind": "phv.card-effect",
  "version": 1,
  "exportedAt": "2026-12-21T15:45:00.000Z",
  "sourceCard": { "id": "E2E-CARD-1", "displayName": "Shisui" },
  "effect": { "id": "effect-1", "...": "..." }
}
```

Unknown keys are dropped by `mergeEffectWithDefaults`, so an older export still imports, and a payload
from a newer client is refused instead of half-understood.

## Design

### 1. Validator knows about sibling effect ids

[`parseEditorPayload()`](client/src/views/admin/model/cardAdminEffectPayload.ts:139) takes an optional
`{ externalEffectIds }` so a single effect's branch pointers to effects that really exist on the
destination validate. The card path passes nothing.

### 2. One parser, one placement step

[`cardAdminEffectTransfer.ts`](client/src/views/admin/model/cardAdminEffectTransfer.ts:1):

- `CARD_EFFECT_EXPORT_KIND = 'phv.card-effect'`, `CARD_EFFECT_EXPORT_VERSION = 1`
- `buildEffectExport({ effect, source })` - envelope plus pretty JSON.
- `parseEffectsTransferPayload(raw)` -> `{ ok: true, kind: 'card', conditions, effects, sourceCard }` |
  `{ ok: true, kind: 'effect', effect, sourceCard }` | `{ ok: false, message }`. Shape resolution,
  version/kind checks, `mergeEffectWithDefaults`, `findEffectShapeIssue` and `normalizeEffectForEditor`
  are shared; a card payload is validated end to end, a single effect only normalized.
- `placeImportedEffect(effect, placement)` - id re-keying and branch-link resolution (pure).
- `placeAndValidateImportedEffect(effect, placement)` - placement then
  `parseEditorPayload(..., { externalEffectIds })`, so the validated effect is exactly what lands.

### 3. One modal

[`CardAdminEffectsImportDialog.tsx`](client/src/views/admin/components/detail/CardAdminEffectsImportDialog.tsx:1)
is the only import dialog:

- paste field, live parse;
- destination select (`#card-effects-import-target`) shown only for effect payloads, options
  "Add as a new effect" and "Replace `<id>`" for each draft effect;
- summary lines: counts for a card payload; effect id/type, source card, different-card note, re-key,
  kept slot links and dropped links for a single effect;
- confirm label follows the outcome: `Replace Effects`, `Replace Effect` or `Add Effect`;
- shared chrome lives in
  [`CardAdminEffectImportDialogShell.tsx`](client/src/views/admin/components/detail/CardAdminEffectImportDialogShell.tsx:1):
  portal, Escape/backdrop close, `role="alert"` error, `admin-effects-import-*` test ids.

`CardAdminEffectsImportDialog` props: `draftEffects` (for the destination select) and
`onImportEffects` / `onImportEffect(result, destination)`.

### 4. Buttons

[`CardAdminEffectsSection`](client/src/views/admin/components/detailSections/CardAdminEffectsSection.tsx:55):
one `Import` button (`admin-effects-import-open`) in the effects header, next to `Export Effects` and
`Add Effect`. Each effect card keeps an export icon (`effect-export`) and shows no import button - the
modal's destination select covers replacing a slot.

### 5. Body wiring

[`CardAdminEffectEditorBody`](client/src/views/admin/components/detail/CardAdminEffectEditorBody.tsx:21)
keeps `isImportDialogOpen`, `handleImportEffects`, `handleImportEffect(result, destination)` and
`handleExportEffectAt(index)`.

## Files touched

- `client/src/views/admin/model/cardAdminEffectPayload.ts` - optional `externalEffectIds`
- `client/src/views/admin/model/cardAdminEffectTransfer.ts` - single-effect kind, builder, placement, unified parser
- `client/src/views/admin/types/cardAdminDetailTypes.ts` - dialog and section props
- `client/src/views/admin/components/detail/CardAdminEffectImportDialogShell.tsx` - shared dialog chrome
- `client/src/views/admin/components/detail/CardAdminEffectsImportDialog.tsx` - the single import modal
- `client/src/views/admin/components/detail/CardAdminEffectEditorBody.tsx` - handlers and dialog wiring
- `client/src/views/admin/components/detailSections/CardAdminEffectsSection.tsx` - Import button and per-effect export
- `client/src/i18n/en.json` - `admin.transfer.effect` keys and error copy
- `e2e/admin.card-effect-transfer.spec.ts` - spec

## Verification

- `npm run typecheck` and `npm run lint` clean.
- [`admin.card-effects-transfer.spec.ts`](e2e/admin.card-effects-transfer.spec.ts:1) passes unchanged.
- [`admin.card-effect-transfer.spec.ts`](e2e/admin.card-effect-transfer.spec.ts:1): export envelope;
  replace in place keeping the slot id with no `PATCH`; add as new with id re-keying; the same dialog
  handling a card payload, a bare effect, malformed JSON, a broken effect and a newer version.
- [`admin.card-editor.spec.ts`](e2e/admin.card-editor.spec.ts:46) and
  [`admin.card-create.spec.ts`](e2e/admin.card-create.spec.ts:73) still pass.
