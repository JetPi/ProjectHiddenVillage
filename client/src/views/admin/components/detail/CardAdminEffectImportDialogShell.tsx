import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { AppButton } from '@/components/ui'
import { FormLabel, FormTextarea } from '@/components/forms'

export type ICardAdminEffectImportDialogShellProps = {
  isOpen: boolean
  /** Prefix for every test id the shell renders, e.g. `admin-effects-import`. */
  testIdPrefix: string
  title: string
  body: string
  label: string
  placeholder: string
  payload: string
  onPayloadChange: (value: string) => void
  /** Optional controls that only apply to some payload kinds, e.g. picking where an effect lands. */
  controls?: ReactNode
  /** Localized parse or validation failure, or null when the payload is acceptable. */
  error: string | null
  summary: ReactNode
  confirmLabel: string
  canConfirm: boolean
  onConfirm: () => void
  onClose: () => void
}

/**
 * Shared chrome for the clipboard import dialogs: overlay, Escape and backdrop dismissal, the paste field,
 * the error block and the button row. Each dialog owns its parser, copy and summary lines.
 */
export function CardAdminEffectImportDialogShell({
  isOpen,
  testIdPrefix,
  title,
  body,
  label,
  placeholder,
  payload,
  onPayloadChange,
  controls,
  error,
  summary,
  confirmLabel,
  canConfirm,
  onConfirm,
  onClose,
}: ICardAdminEffectImportDialogShellProps) {
  const { t } = useTranslation()

  if (!isOpen || typeof document === 'undefined') {
    return null
  }

  const titleId = `${testIdPrefix}-title`
  const payloadId = `${testIdPrefix}-payload`

  return createPortal(
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-black/60 p-4"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          onClose()
        }
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid={`${testIdPrefix}-dialog`}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4"
      >
        <h2 id={titleId} className="text-lg font-bold text-[var(--text-primary)]">
          {title}
        </h2>

        <p className="mt-2 text-sm text-[var(--text-secondary)]">{body}</p>

        <div className="mt-3">
          <FormLabel htmlFor={payloadId}>{label}</FormLabel>
          <FormTextarea
            id={payloadId}
            data-testid={payloadId}
            value={payload}
            rows={10}
            placeholder={placeholder}
            onChange={(event) => onPayloadChange(event.target.value)}
          />
        </div>

        {controls}

        {error ? (
          <p
            role="alert"
            data-testid={`${testIdPrefix}-error`}
            className="mt-2 whitespace-pre-line text-xs font-medium text-red-500"
          >
            {error}
          </p>
        ) : null}

        {summary ? (
          <div className="mt-2 space-y-1" data-testid={`${testIdPrefix}-summary`}>
            {summary}
          </div>
        ) : null}

        <div className="mt-4 grid grid-cols-2 gap-2">
          <AppButton type="button" variant="ghost" onClick={onClose}>
            {t('admin.transfer.cancel')}
          </AppButton>

          <AppButton
            type="button"
            data-testid={`${testIdPrefix}-confirm`}
            onClick={onConfirm}
            disabled={!canConfirm}
          >
            {confirmLabel}
          </AppButton>
        </div>
      </div>
    </div>,
    document.body,
  )
}
