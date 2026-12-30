import { useEffect, useId, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'
import { Camera, Keyboard, ScanBarcode, X } from 'lucide-react'
import Modal from './Modal'
import { playScanBeep } from '../utils/barcode'

/**
 * Escáner universal de códigos de barras (EAN-13, EAN-8, UPC, Code128, Code39, QR)
 * Compatible con cámara de celular/laptop y lectura manual / pistola USB.
 * En modo `continuo={true}` (Plaza Vea POS), permite escanear múltiples productos sin cerrar el modal.
 */
export default function BarcodeScannerModal({
  titulo = 'Escanear código de barras',
  subtitulo = 'Apunta la cámara al código de barras o escríbelo manualmente.',
  continuo = false,
  onDetect,
  onClose,
}) {
  const rawId = useId()
  const regionId = `barcode-reader-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`
  const scannerRef = useRef(null)
  const lastScanRef = useRef({ code: '', time: 0 })

  const [cameraError, setCameraError] = useState('')
  const [cameraReady, setCameraReady] = useState(false)
  const [manualCode, setManualCode] = useState('')
  const [ultimoCodigo, setUltimoCodigo] = useState('')

  useEffect(() => {
    let active = true
    const html5QrCode = new Html5Qrcode(regionId)
    scannerRef.current = html5QrCode

    html5QrCode
      .start(
        { facingMode: 'environment' },
        {
          fps: 12,
          qrbox: { width: 260, height: 140 },
          aspectRatio: 1.5,
        },
        (decodedText) => {
          if (!active || !decodedText) return
          const code = decodedText.trim()
          const now = Date.now()
          // Evitar lecturas duplicadas del mismo código en menos de 1.3s
          if (
            lastScanRef.current.code === code &&
            now - lastScanRef.current.time < 1300
          ) {
            return
          }
          lastScanRef.current = { code, time: now }
          setUltimoCodigo(code)
          playScanBeep(true)
          onDetect(code)
          if (!continuo) {
            onClose()
          }
        },
        () => {
          /* ignorar frames sin código */
        },
      )
      .then(() => {
        if (active) setCameraReady(true)
      })
      .catch((err) => {
        if (active) {
          setCameraError(
            'No se pudo acceder a la cámara (verifica permisos HTTPS). Puedes usar pistola USB o escribir el código abajo.',
          )
          console.warn('Camera scanner unavailable:', err?.message || err)
        }
      })

    return () => {
      active = false
      const inst = scannerRef.current
      if (inst) {
        inst
          .stop()
          .then(() => inst.clear())
          .catch(() => {})
      }
    }
  }, [regionId, continuo])

  const handleManualSubmit = (e) => {
    e.preventDefault()
    const clean = manualCode.trim()
    if (!clean) return
    playScanBeep(true)
    setUltimoCodigo(clean)
    onDetect(clean)
    setManualCode('')
    if (!continuo) onClose()
  }

  return (
    <Modal titulo={titulo} subtitulo={subtitulo} onClose={onClose} ancho={500}>
      <div className="form-stack">
        <div
          style={{
            position: 'relative',
            borderRadius: 14,
            overflow: 'hidden',
            background: '#0f172a',
            minHeight: 210,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div id={regionId} style={{ width: '100%' }} />
          {!cameraReady && !cameraError && (
            <div
              style={{
                position: 'absolute',
                color: '#e2e8f0',
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Camera size={16} /> Iniciando cámara...
            </div>
          )}
          {cameraError && (
            <div
              style={{
                padding: 18,
                color: '#cbd5e1',
                fontSize: 13,
                textAlign: 'center',
                lineHeight: 1.5,
              }}
            >
              <ScanBarcode size={30} style={{ marginBottom: 8, opacity: 0.7 }} />
              <p>{cameraError}</p>
            </div>
          )}
        </div>

        {ultimoCodigo && (
          <div
            style={{
              padding: '8px 12px',
              borderRadius: 10,
              background: '#dcfce7',
              color: '#166534',
              fontSize: 12.5,
              fontWeight: 600,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>Último escaneado: {ultimoCodigo}</span>
            {continuo && <span>Listo para el siguiente...</span>}
          </div>
        )}

        <form onSubmit={handleManualSubmit} style={{ display: 'flex', gap: 8 }}>
          <div className="input-prefix" style={{ flex: 1 }}>
            <span>
              <Keyboard size={15} />
            </span>
            <input
              type="text"
              placeholder="Escanea con pistola USB o escribe código..."
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              autoFocus
            />
          </div>
          <button type="submit" className="btn btn-primary btn-sm">
            Usar
          </button>
        </form>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            <X size={15} /> {continuo ? 'Terminar escaneo' : 'Cerrar'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
