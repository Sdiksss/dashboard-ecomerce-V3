import { useEffect, useRef, useState } from 'react'
import {
  Eye,
  EyeOff,
  Megaphone,
  Pencil,
  Plus,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import { imagesApi, promotionsApi } from '../services/api'
import { useStore } from '../store/StoreContext'
import Modal from '../components/Modal'

const THEMES = [
  { id: 'slate', label: 'Grafito (oscuro)', bg: 'linear-gradient(135deg, #0f172a, #1e293b)' },
  { id: 'indigo', label: 'Índigo profundo', bg: 'linear-gradient(135deg, #1e1b4b, #312e81)' },
  { id: 'emerald', label: 'Verde esmeralda', bg: 'linear-gradient(135deg, #064e3b, #0f766e)' },
  { id: 'amber', label: 'Ámbar cálido', bg: 'linear-gradient(135deg, #451a03, #78350f)' },
]

function PromoModal({ promo, onClose, onSaved }) {
  const { notificar } = useStore()
  const fileRef = useRef(null)

  const [form, setForm] = useState(() =>
    promo
      ? {
          tag: promo.tag || '',
          title: promo.title || '',
          subtitle: promo.subtitle || '',
          ctaText: promo.ctaText || 'Ver catálogo',
          ctaLink: promo.ctaLink || '/',
          imageUrl: promo.imageUrl || '',
          theme: promo.theme || 'slate',
          active: promo.active !== false,
          sortOrder: String(promo.sortOrder ?? 0),
        }
      : {
          tag: 'Promoción',
          title: '',
          subtitle: '',
          ctaText: 'Ver catálogo',
          ctaLink: '/',
          imageUrl: '',
          theme: 'slate',
          active: true,
          sortOrder: '0',
        },
  )
  const [subiendo, setSubiendo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const set = (k, v) => setForm((prev) => ({ ...prev, [k]: v }))

  const handleUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setSubiendo(true)
    setError('')
    try {
      const res = await imagesApi.upload(file)
      if (res?.url) {
        set('imageUrl', res.url)
        notificar('Imagen de banner subida')
      }
    } catch (err) {
      setError(err?.message || 'No se pudo subir la imagen')
    } finally {
      setSubiendo(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.title.trim()) {
      setError('El título de la promoción es obligatorio.')
      return
    }
    setGuardando(true)
    setError('')
    try {
      const payload = {
        tag: form.tag.trim() || 'Promoción',
        title: form.title.trim(),
        subtitle: form.subtitle.trim(),
        ctaText: form.ctaText.trim(),
        ctaLink: form.ctaLink.trim() || '/',
        imageUrl: form.imageUrl.trim() || null,
        theme: form.theme,
        active: Boolean(form.active),
        sortOrder: Number(form.sortOrder) || 0,
      }
      if (promo) {
        await promotionsApi.update(promo.id, payload)
        notificar('Promoción actualizada en la tienda')
      } else {
        await promotionsApi.create(payload)
        notificar('Promoción publicada en la tienda')
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(err?.message || 'No se pudo guardar la promoción (inicia sesión con Credenciales API)')
    } finally {
      setGuardando(false)
    }
  }

  const previewTheme = THEMES.find((t) => t.id === form.theme) || THEMES[0]

  return (
    <Modal
      titulo={promo ? 'Editar promoción' : 'Nueva promoción'}
      subtitulo="Se mostrará automáticamente en el slider principal de la tienda online"
      onClose={onClose}
      ancho={620}
    >
      <form className="form-stack" onSubmit={handleSubmit}>
        {/* Vista previa en vivo del banner */}
        <div
          style={{
            position: 'relative',
            borderRadius: 12,
            padding: '16px 18px',
            color: '#fff',
            background: previewTheme.bg,
            overflow: 'hidden',
          }}
        >
          {form.imageUrl && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                backgroundImage: `url(${form.imageUrl})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                opacity: 0.3,
              }}
            />
          )}
          <div style={{ position: 'relative', zIndex: 1 }}>
            <span
              style={{
                display: 'inline-block',
                fontSize: 11,
                fontWeight: 600,
                textTransform: 'uppercase',
                background: 'rgba(255,255,255,0.16)',
                padding: '2px 8px',
                borderRadius: 999,
                marginBottom: 6,
              }}
            >
              {form.tag || 'Promoción'}
            </span>
            <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.25 }}>
              {form.title || 'Título de tu campaña promocional'}
            </div>
            {form.subtitle && (
              <div style={{ fontSize: 12.5, opacity: 0.85, marginTop: 4 }}>{form.subtitle}</div>
            )}
          </div>
        </div>

        <div className="form-grid">
          <label className="field">
            <span>Etiqueta corta</span>
            <input
              type="text"
              value={form.tag}
              onChange={(e) => set('tag', e.target.value)}
              placeholder="Ej. Oferta de temporada"
            />
          </label>

          <label className="field">
            <span>Orden</span>
            <input
              type="number"
              value={form.sortOrder}
              onChange={(e) => set('sortOrder', e.target.value)}
              placeholder="1"
            />
          </label>

          <label className="field field-full">
            <span>Título principal *</span>
            <input
              type="text"
              value={form.title}
              onChange={(e) => set('title', e.target.value)}
              placeholder="Ej. 20% de descuento pagando con Yape o Plin"
              autoFocus
            />
          </label>

          <label className="field field-full">
            <span>Subtítulo / detalle (opcional)</span>
            <input
              type="text"
              value={form.subtitle}
              onChange={(e) => set('subtitle', e.target.value)}
              placeholder="Válido hasta fin de mes en compras online"
            />
          </label>

          <label className="field">
            <span>Texto del botón</span>
            <input
              type="text"
              value={form.ctaText}
              onChange={(e) => set('ctaText', e.target.value)}
              placeholder="Ver ofertas"
            />
          </label>

          <label className="field">
            <span>Destino del botón</span>
            <input
              type="text"
              value={form.ctaLink}
              onChange={(e) => set('ctaLink', e.target.value)}
              placeholder="/  o  /?categoryId=1  o  /Tracking"
            />
          </label>

          <label className="field">
            <span>Color de fondo</span>
            <select value={form.theme} onChange={(e) => set('theme', e.target.value)}>
              {THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>

          <label className="field" style={{ justifyContent: 'center' }}>
            <span>Estado en tienda</span>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', marginTop: 6 }}>
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => set('active', e.target.checked)}
              />
              <span>{form.active ? 'Visible en el slider' : 'Oculta (borrador)'}</span>
            </label>
          </label>

          <div className="field field-full">
            <span>Imagen de fondo opcional (Cloudinary)</span>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="text"
                value={form.imageUrl}
                onChange={(e) => set('imageUrl', e.target.value)}
                placeholder="https://... o sube una imagen"
                style={{ flex: 1, minWidth: 180 }}
              />
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handleUpload}
              />
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => fileRef.current?.click()}
                disabled={subiendo}
              >
                <UploadCloud size={14} /> {subiendo ? 'Subiendo...' : 'Subir imagen'}
              </button>
              {form.imageUrl && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => set('imageUrl', '')}
                  title="Quitar imagen"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        </div>

        {error && <div className="alert-error">{error}</div>}

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={guardando}>
            {guardando ? 'Guardando...' : promo ? 'Guardar cambios' : 'Publicar promoción'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export default function Promociones() {
  const { notificar } = useStore()
  const [promos, setPromos] = useState([])
  const [loading, setLoading] = useState(true)
  const [editando, setEditando] = useState(null)
  const [creando, setCreando] = useState(false)

  const cargar = async () => {
    setLoading(true)
    try {
      const data = await promotionsApi.getAll()
      if (Array.isArray(data)) setPromos(data)
    } catch (err) {
      console.warn('Error cargando promociones:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    cargar()
  }, [])

  const toggleActiva = async (p) => {
    try {
      await promotionsApi.update(p.id, { active: !p.active })
      notificar(!p.active ? 'Promoción activada en la tienda' : 'Promoción ocultada')
      cargar()
    } catch (err) {
      notificar(err?.message || 'No se pudo actualizar', 'error')
    }
  }

  const eliminar = async (p) => {
    if (!window.confirm(`¿Eliminar la promoción "${p.title}"?`)) return
    try {
      await promotionsApi.delete(p.id)
      notificar('Promoción eliminada')
      cargar()
    } catch (err) {
      notificar(err?.message || 'No se pudo eliminar', 'error')
    }
  }

  return (
    <div className="stack">
      <div className="toolbar">
        <div>
          <strong style={{ fontSize: 15 }}>Banners del slider principal</strong>
          <div className="muted" style={{ fontSize: 12.5 }}>
            Crea campañas, descuentos o avisos que aparecen arriba del catálogo en la tienda online.
          </div>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setCreando(true)}
        >
          <Plus size={16} /> Nueva promoción
        </button>
      </div>

      <section className="card">
        {loading ? (
          <div className="empty-state">
            <p>Cargando promociones...</p>
          </div>
        ) : promos.length === 0 ? (
          <div className="empty-state">
            <Megaphone size={32} />
            <p>No hay promociones registradas aún.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Orden</th>
                  <th>Promoción</th>
                  <th>Botón / Enlace</th>
                  <th>Estado</th>
                  <th className="num">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {promos.map((p) => {
                  const themeObj = THEMES.find((t) => t.id === p.theme) || THEMES[0]
                  return (
                    <tr key={p.id}>
                      <td>#{p.sortOrder ?? 0}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span
                            style={{
                              width: 14,
                              height: 36,
                              borderRadius: 6,
                              background: themeObj.bg,
                              flexShrink: 0,
                            }}
                          />
                          <div>
                            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase' }}>
                              {p.tag}
                            </div>
                            <strong>{p.title}</strong>
                            {p.subtitle && (
                              <div className="muted" style={{ fontSize: 12 }}>
                                {p.subtitle}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ fontSize: 12.5 }}>
                          <strong>{p.ctaText || '—'}</strong>
                          <div className="muted">{p.ctaLink || '/'}</div>
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${p.active ? 'badge-emerald' : 'badge-slate'}`}>
                          {p.active ? 'Activa' : 'Oculta'}
                        </span>
                      </td>
                      <td className="num">
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => toggleActiva(p)}
                            title={p.active ? 'Ocultar' : 'Activar'}
                          >
                            {p.active ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setEditando(p)}
                            title="Editar"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => eliminar(p)}
                            title="Eliminar"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {creando && <PromoModal onClose={() => setCreando(false)} onSaved={cargar} />}
      {editando && (
        <PromoModal promo={editando} onClose={() => setEditando(null)} onSaved={cargar} />
      )}
    </div>
  )
}
