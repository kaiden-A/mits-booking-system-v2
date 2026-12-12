'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { Modal } from '@/components/modal'
import { Icon } from '@/components/ui'

const DISMISS_KEY = 'mits-install-dismissed-v1'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

interface PwaInstallContextValue {
  ready: boolean
  installed: boolean
  canPrompt: boolean
  isIos: boolean
  cardDismissed: boolean
  openInstall: () => void
  dismissCard: () => void
}

const PwaInstallContext = createContext<PwaInstallContextValue | null>(null)

function isStandaloneDisplay() {
  if (typeof window === 'undefined') return false
  const standalone = window.matchMedia('(display-mode: standalone)').matches
  const overlay = window.matchMedia('(display-mode: window-controls-overlay)').matches
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return standalone || overlay || iosStandalone
}

export function PwaInstallProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false)
  const [installed, setInstalled] = useState(false)
  const [isIos, setIsIos] = useState(false)
  const [cardDismissed, setCardDismissed] = useState(false)
  const [canPrompt, setCanPrompt] = useState(false)
  const [open, setOpen] = useState(false)
  const [installing, setInstalling] = useState(false)
  const promptRef = useRef<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    setInstalled(isStandaloneDisplay())
    setIsIos(
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    )
    try {
      setCardDismissed(window.localStorage.getItem(DISMISS_KEY) === '1')
    } catch {
      setCardDismissed(false)
    }
    setReady(true)

    const media = window.matchMedia('(display-mode: standalone)')
    const onDisplayChange = () => setInstalled(isStandaloneDisplay())

    const onBeforeInstall = (event: Event) => {
      event.preventDefault()
      promptRef.current = event as BeforeInstallPromptEvent
      setCanPrompt(true)
    }

    const onInstalled = () => {
      promptRef.current = null
      setCanPrompt(false)
      setInstalled(true)
      setOpen(false)
    }

    media.addEventListener?.('change', onDisplayChange)
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onInstalled)

    return () => {
      media.removeEventListener?.('change', onDisplayChange)
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const openInstall = useCallback(() => setOpen(true), [])

  const dismissCard = useCallback(() => {
    setCardDismissed(true)
    try {
      window.localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      // Storage can be unavailable in private modes; the card simply returns next visit.
    }
  }, [])

  const promptInstall = useCallback(async () => {
    const event = promptRef.current
    if (!event) return
    setInstalling(true)
    try {
      await event.prompt()
      await event.userChoice
    } catch {
      // The browser may reject the prompt if it has already been used.
    } finally {
      promptRef.current = null
      setCanPrompt(false)
      setInstalling(false)
      setOpen(false)
    }
  }, [])

  return (
    <PwaInstallContext.Provider
      value={{ ready, installed, canPrompt, isIos, cardDismissed, openInstall, dismissCard }}
    >
      {children}
      {open ? (
        <Modal
          title="Muat Turun Aplikasi"
          subtitle="Akses MITS Booking dari skrin utama peranti anda."
          onClose={() => setOpen(false)}
        >
          <div className="install-dialog-brand">
            <Image src="/logo.png" alt="" width={512} height={512} sizes="48px" />
            <div>
              <strong>MITS Booking</strong>
              <span>Sistem Tempahan Ruang</span>
            </div>
          </div>
          {canPrompt ? (
            <>
              <p className="install-dialog-copy">
                Muat turun sistem ini pada telefon atau komputer anda untuk akses lebih pantas dari
                skrin utama.
              </p>
              <button
                className="button-primary mt-4 w-full"
                type="button"
                disabled={installing}
                onClick={promptInstall}
              >
                <Icon name={installing ? 'fa-spinner' : 'fa-download'} className={installing ? 'fa-spin' : ''} />
                {installing ? 'Membuka dialog muat turun…' : 'Muat Turun Sekarang'}
              </button>
            </>
          ) : isIos ? (
            <>
              <p className="install-dialog-copy">
                Ikut langkah berikut di Safari untuk memuat turun aplikasi:
              </p>
              <ol className="install-steps">
                <li>
                  <span className="install-step-icon">
                    <Icon name="fa-arrow-up-from-bracket" />
                  </span>
                  <span className="install-step-copy">
                    <strong>Tekan butang Kongsi</strong>
                    <span>Butang kongsi di bar bawah Safari.</span>
                  </span>
                </li>
                <li>
                  <span className="install-step-icon">
                    <Icon name="fa-square-plus" />
                  </span>
                  <span className="install-step-copy">
                    <strong>Pilih “Tambah ke Skrin Utama”</strong>
                    <span>Tatal senarai tindakan sehingga pilihan ini muncul.</span>
                  </span>
                </li>
                <li>
                  <span className="install-step-icon">
                    <Icon name="fa-check" />
                  </span>
                  <span className="install-step-copy">
                    <strong>Tekan “Tambah”</strong>
                    <span>Ikon MITS Booking akan muncul pada skrin utama.</span>
                  </span>
                </li>
              </ol>
            </>
          ) : (
            <>
              <p className="install-dialog-copy">
                Buka menu pelayar anda, kemudian pilih pilihan muat turun:
              </p>
              <ol className="install-steps">
                <li>
                  <span className="install-step-icon">
                    <Icon name="fa-ellipsis-vertical" />
                  </span>
                  <span className="install-step-copy">
                    <strong>Buka menu pelayar</strong>
                    <span>Ketuk ikon tiga titik di penjuru atas pelayar.</span>
                  </span>
                </li>
                <li>
                  <span className="install-step-icon">
                    <Icon name="fa-download" />
                  </span>
                  <span className="install-step-copy">
                    <strong>Pilih “Muat turun aplikasi”</strong>
                    <span>Pada sesetengah pelayar, pilih “Tambah ke Skrin Utama”.</span>
                  </span>
                </li>
              </ol>
            </>
          )}
          <p className="install-note">
            Proses muat turun memerlukan sambungan HTTPS. Jika pilihan tidak kelihatan, buka sistem
            melalui Chrome, Edge atau Safari.
          </p>
        </Modal>
      ) : null}
    </PwaInstallContext.Provider>
  )
}

export function usePwaInstall() {
  const context = useContext(PwaInstallContext)
  if (!context) throw new Error('usePwaInstall must be used within PwaInstallProvider')
  return context
}

export function InstallAppTopbarButton() {
  const { ready, installed, openInstall } = usePwaInstall()
  if (!ready || installed) return null
  return (
    <button
      className="icon-button install-topbar-button"
      type="button"
      aria-label="Muat turun aplikasi"
      onClick={openInstall}
    >
      <Icon name="fa-mobile-screen-button" />
    </button>
  )
}

export function InstallAppNavItem() {
  const { ready, installed, openInstall } = usePwaInstall()
  if (!ready || installed) return null
  return (
    <button className="nav-item w-full" type="button" onClick={openInstall}>
      <Icon name="fa-mobile-screen-button" />
      <span>Muat Turun Aplikasi</span>
    </button>
  )
}

export function InstallAppMenuRow({ onDone }: { onDone?: () => void }) {
  const { ready, installed, openInstall } = usePwaInstall()
  if (!ready || installed) return null
  return (
    <button
      className="button-secondary install-menu-row w-full"
      type="button"
      onClick={() => {
        onDone?.()
        openInstall()
      }}
    >
      <Icon name="fa-mobile-screen-button" />
      Muat Turun Aplikasi
    </button>
  )
}

export function InstallAppCard() {
  const { ready, installed, cardDismissed, openInstall, dismissCard } = usePwaInstall()
  if (!ready || installed || cardDismissed) return null
  return (
    <section className="install-card" aria-label="Muat turun aplikasi">
      <span className="install-card-logo">
        <Image src="/logo.png" alt="" width={512} height={512} sizes="42px" loading="eager" />
      </span>
      <div className="install-card-copy">
        <strong>Muat turun MITS Booking di telefon anda</strong>
        <span>Akses tempahan ruang terus dari skrin utama, tanpa membuka pelayar.</span>
      </div>
      <div className="install-card-actions">
        <button className="button-quiet" type="button" onClick={dismissCard}>
          Nanti
        </button>
        <button className="button-primary" type="button" onClick={openInstall}>
          <Icon name="fa-download" /> Muat Turun
        </button>
      </div>
    </section>
  )
}
