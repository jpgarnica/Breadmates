import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { CheckIcon } from './icons.jsx'

const ToastContext = createContext({ show: () => {} })
export const useToast = () => useContext(ToastContext)

// Small messages that appear above the tab bar, inside the phone frame, then fade away.
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const nextId = useRef(1)

  const show = useCallback((message, tone = 'ok') => {
    const id = nextId.current++
    setToasts((cur) => [...cur.slice(-2), { id, message, tone }])
    setTimeout(() => setToasts((cur) => cur.filter((t) => t.id !== id)), tone === 'error' ? 5200 : 3200)
  }, [])

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <div className="toast-host" aria-live="polite" role="status">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.tone}`}>
            {t.tone === 'ok' && <CheckIcon size={18} />}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

// Drop-in for the old banner: <NoticeToast text={notice} /> shows a toast whenever the text changes.
export function NoticeToast({ text, tone = 'ok' }) {
  const { show } = useToast()
  useEffect(() => {
    if (text) show(text, tone)
  }, [text, tone, show])
  return null
}
