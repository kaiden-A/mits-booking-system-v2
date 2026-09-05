'use client'

import { createContext, useCallback, useContext, useMemo, useState } from 'react'

interface ToastItem {
  id: number
  title: string
  message: string
  type: 'success' | 'error'
}

interface ToastContextValue {
  showToast: (title: string, message: string, type?: 'success' | 'error') => void
}

const ToastContext = createContext<ToastContextValue>({ showToast: () => {} })

export function useToast() {
  return useContext(ToastContext)
}

let nextId = 1

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const showToast = useCallback((title: string, message: string, type: 'success' | 'error' = 'success') => {
    const id = nextId++
    setToasts((items) => [...items, { id, title, message, type }])
    window.setTimeout(() => {
      setToasts((items) => items.filter((item) => item.id !== id))
    }, 4200)
  }, [])

  const value = useMemo(() => ({ showToast }), [showToast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-region" aria-live="polite" aria-atomic="true">
        {toasts.map((toast) => (
          <article key={toast.id} className={`toast ${toast.type === 'error' ? 'error' : ''}`}>
            <i
              className={`fa-solid ${toast.type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check'}`}
              aria-hidden="true"
            />
            <div>
              <strong>{toast.title}</strong>
              <p>{toast.message}</p>
            </div>
          </article>
        ))}
      </div>
    </ToastContext.Provider>
  )
}