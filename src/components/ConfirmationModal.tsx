import type { ReactNode } from 'react'

type ConfirmationModalProps = {
  title: string
  description?: string
  children?: ReactNode
  cancelLabel: string
  confirmLabel: string
  icon?: ReactNode
  tone?: 'danger'
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmationModal({
  title,
  description,
  children,
  cancelLabel,
  confirmLabel,
  icon,
  tone = 'danger',
  onCancel,
  onConfirm,
}: ConfirmationModalProps) {
  return (
    <aside className="confirmation-modal-backdrop" role="presentation">
      <section className={`confirmation-modal tone-${tone}`} role="dialog" aria-modal="true" aria-labelledby="confirmation-modal-title">
        <div className="confirmation-modal-header">
          {icon && <span className="confirmation-modal-icon" aria-hidden="true">{icon}</span>}
          <div>
            <strong id="confirmation-modal-title">{title}</strong>
            {description && <p>{description}</p>}
          </div>
        </div>
        {children && <div className="confirmation-modal-body">{children}</div>}
        <div className="confirmation-modal-actions">
          <button className="confirmation-modal-cancel" onClick={onCancel} type="button">{cancelLabel}</button>
          <button className="confirmation-modal-confirm" onClick={onConfirm} type="button">{confirmLabel}</button>
        </div>
      </section>
    </aside>
  )
}
