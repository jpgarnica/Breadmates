import { useEffect, useRef } from 'react'

// A bottom sheet. It is positioned inside the phone frame (not the whole window), closes on Escape or a tap outside,
// and puts focus back where it was when it closes.
export default function Sheet({ open, onClose, label, tall = false, top = false, children }) {
  const panel = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const before = document.activeElement
    panel.current?.focus({ preventScroll: true }) // focusing must never scroll the phone frame
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className={`sheet-overlay ${top ? 'top' : ''}`} onClick={onClose}>
      <div
        className={`sheet ${tall ? 'tall' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        ref={panel}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-grabber" aria-hidden="true" />
        {children}
      </div>
    </div>
  )
}
