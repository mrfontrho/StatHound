import qrcode from 'qrcode-generator'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon, Segmented } from './ui'

// The app's own address, without the hash route, so the code works wherever the app is hosted.
const appUrl = () => location.origin + location.pathname

function QR({ text, label }: { text: string; label: string }) {
  const { n, d } = useMemo(() => {
    const q = qrcode(0, 'M')
    q.addData(text)
    q.make()
    const n = q.getModuleCount()
    let d = ''
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`
    return { n, d }
  }, [text])
  // dark modules on a white tile with a 4-module quiet zone, in both color schemes, so every camera can read it
  return (
    <svg className="qr" viewBox={`-4 -4 ${n + 8} ${n + 8}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect x={-4} y={-4} width={n + 8} height={n + 8} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  )
}

export default function ShareSheet({ onClose }: { onClose: () => void }) {
  const page = location.hash.replace(/^#\/?/, '')
  const [which, setWhich] = useState<'app' | 'page'>('app')
  const [copied, setCopied] = useState(false)
  const url = which === 'page' && page ? `${appUrl()}#/${page}` : appUrl()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => setCopied(false), [url])
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true) } catch { setCopied(false) }
  }
  const share = async () => {
    try { await navigator.share({ title: 'StatHound', url }) } catch { /* cancelled */ }
  }
  // portal to <body> so the sheet sits above the tab bar, not inside the sticky header's stacking context
  return createPortal(
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet share-sheet" role="dialog" aria-modal="true" aria-label="Share StatHound" onClick={(e) => e.stopPropagation()}>
        <span className="grabber" aria-hidden="true" />
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0, fontSize: 19 }}>Share StatHound</h2>
          <button className="iconbtn" aria-label="Close" onClick={onClose} style={{ marginRight: -10 }}><Icon name="close" /></button>
        </div>
        {page && (
          <Segmented label="What to share" value={which} onChange={setWhich} options={[['app', 'The app'], ['page', 'This page']]} />
        )}
        <QR text={url} label={`QR code for ${url}`} />
        <p className="cap" style={{ textAlign: 'center' }}>Point a phone camera at the code to open {which === 'page' && page ? 'this page' : 'StatHound'}.</p>
        <p className="small share-url">{url}</p>
        <div className="share-btns">
          {typeof navigator.share === 'function' && <button className="btn" onClick={share}>Share link</button>}
          <button className={'btn' + (typeof navigator.share === 'function' ? ' ghost' : '')} onClick={copy} aria-live="polite">{copied ? 'Copied' : 'Copy link'}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
