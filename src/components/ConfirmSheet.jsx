import Sheet from './Sheet.jsx'

// The buttons and text of a confirmation. Used inside a sheet that is already open.
export function ConfirmBody({ title, body, confirmLabel = 'Delete', busy = false, onConfirm, onCancel }) {
  return (
    <div className="stack confirm">
      <h2 className="sheet-title">{title}</h2>
      {body && <p className="muted">{body}</p>}
      <div className="confirm-buttons">
        <button type="button" className="btn" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="btn danger-fill" onClick={onConfirm} disabled={busy}>
          {busy ? 'Deleting…' : confirmLabel}
        </button>
      </div>
    </div>
  )
}

// A small rounded sheet: "Delete this expense?" Cancel / Delete. `target` is whatever is about to be deleted (null = closed).
export default function ConfirmSheet({ target, title, body, confirmLabel, onConfirm, onCancel }) {
  return (
    <Sheet open={Boolean(target)} onClose={onCancel} label={title} top>
      {target && <ConfirmBody title={title} body={body} confirmLabel={confirmLabel} onConfirm={() => onConfirm(target)} onCancel={onCancel} />}
    </Sheet>
  )
}
