import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Banknote,
  Camera,
  CreditCard,
  Landmark,
  LayoutGrid,
  Minus,
  Plus,
  ScanBarcode,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
  Truck,
  Wallet,
  X,
  Zap,
} from 'lucide-react'
import { METODOS_PAGO } from '../data/seed'
import { useStore } from '../store/StoreContext'
import { money, redondear } from '../utils/format'
import { playScanBeep } from '../utils/barcode'
import TicketModal from '../components/TicketModal'
import AjusteTicketModal from '../components/AjusteTicketModal'
import BarcodeScannerModal from '../components/BarcodeScannerModal'

const ICONOS_PAGO = {
  Efectivo: Banknote,
  Yape: Smartphone,
  Plin: Wallet,
  Tarjeta: CreditCard,
  Transferencia: Landmark,
  'Contra Entrega': Truck,
}

export default function POS() {
  const {
    productos,
    categorias,
    currentUser,
    crearVenta,
    buscarProductoPorCodigo,
    notificar,
  } = useStore()

  // Modo Caja Rápida (Plaza Vea / Escáner) vs Modo Manual (Catálogo)
  const [modoPOS, setModoPOS] = useState('manual') // 'scanner' | 'manual'
  const [scanInput, setScanInput] = useState('')
  const [ultimoEscaneado, setUltimoEscaneado] = useState(null)
  const [scannerModalOpen, setScannerModalOpen] = useState(false)
  const scanInputRef = useRef(null)

  const [busqueda, setBusqueda] = useState('')
  const [categoria, setCategoria] = useState('todas')
  const [carrito, setCarrito] = useState([])
  const [metodoPago, setMetodoPago] = useState('Efectivo')
  const [recibido, setRecibido] = useState('')
  const [ticket, setTicket] = useState(null)
  const [autoImprimir, setAutoImprimir] = useState(false)
  const [ajusteOpen, setAjusteOpen] = useState(false)
  const [cartMobileOpen, setCartMobileOpen] = useState(false)

  const esVendedor = currentUser?.rol === 'vendedor' || currentUser?.rol === 'seller'

  // Mantener foco en el lector cuando está en Modo Caja Rápida (Plaza Vea)
  useEffect(() => {
    if (modoPOS === 'scanner' && !scannerModalOpen && !ticket) {
      scanInputRef.current?.focus()
    }
  }, [modoPOS, scannerModalOpen, ticket])

  const visibles = useMemo(() => {
    const texto = busqueda.trim().toLowerCase()
    return productos.filter((p) => {
      if (!p.activo) return false
      if (categoria !== 'todas' && String(p.categoria) !== String(categoria)) return false
      if (!texto) return true
      const cat =
        categorias?.find((c) => String(c.id) === String(p.categoria))?.nombre ||
        p.categoriaNombre ||
        ''
      return (
        p.nombre.toLowerCase().includes(texto) ||
        p.sku.toLowerCase().includes(texto) ||
        (p.barcode || '').toLowerCase().includes(texto) ||
        cat.toLowerCase().includes(texto)
      )
    })
  }, [productos, busqueda, categoria, categorias])

  const lineas = carrito
    .map((c) => {
      const prod = productos.find((p) => p.id === c.productId)
      return prod ? { ...c, prod } : null
    })
    .filter(Boolean)

  const subtotal = redondear(lineas.reduce((s, l) => s + l.prod.precio * l.qty, 0))
  const iva = redondear(subtotal * 0.16)
  const total = redondear(subtotal + iva)
  const cantidadArticulos = lineas.reduce((s, l) => s + l.qty, 0)
  const recibidoNum = Number(recibido) || 0
  const cambio = redondear(recibidoNum - total)
  const efectivoInsuficiente = metodoPago === 'Efectivo' && recibidoNum < total
  const puedeCobrar = lineas.length > 0 && !efectivoInsuficiente

  const enCarrito = (productId) =>
    carrito.find((c) => c.productId === productId)?.qty || 0

  const agregar = (producto) => {
    if (producto.stock <= 0) {
      playScanBeep(false)
      notificar(`${producto.nombre} está agotado`, 'error')
      return false
    }
    if (enCarrito(producto.id) >= producto.stock) {
      playScanBeep(false)
      notificar(`Solo hay ${producto.stock} unidades de ${producto.nombre}`, 'info')
      return false
    }
    setCarrito((prev) => {
      const existe = prev.find((c) => c.productId === producto.id)
      if (existe) {
        return prev.map((c) =>
          c.productId === producto.id ? { ...c, qty: c.qty + 1 } : c,
        )
      }
      return [...prev, { productId: producto.id, qty: 1 }]
    })
    return true
  }

  // Procesar código de barras desde pistola láser USB/Bluetooth o cámara
  const procesarCodigoBarras = async (codigo) => {
    const clean = String(codigo || '').trim()
    if (!clean) return
    const prod = await buscarProductoPorCodigo(clean)
    if (!prod || !prod.activo) {
      playScanBeep(false)
      notificar(`Código no encontrado: ${clean}`, 'error')
      return
    }
    const ok = agregar(prod)
    if (ok) {
      playScanBeep(true)
      setUltimoEscaneado({ ...prod, scannedAt: Date.now() })
      notificar(`+1 ${prod.nombre} (${money(prod.precio)})`)
    }
  }

  const handleScanFormSubmit = async (e) => {
    e.preventDefault()
    if (!scanInput.trim()) return
    const code = scanInput.trim()
    setScanInput('')
    await procesarCodigoBarras(code)
    scanInputRef.current?.focus()
  }

  const cambiarCantidad = (productId, delta) => {
    const prod = productos.find((p) => p.id === productId)
    if (!prod) return
    if (delta > 0 && enCarrito(productId) >= prod.stock) {
      notificar(`Stock máximo alcanzado (${prod.stock})`, 'info')
      return
    }
    setCarrito((prev) =>
      prev
        .map((c) => (c.productId === productId ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0),
    )
  }

  const quitar = (productId) =>
    setCarrito((prev) => prev.filter((c) => c.productId !== productId))

  const vaciar = () => {
    setCarrito([])
    setRecibido('')
    setUltimoEscaneado(null)
  }

  const cobrar = async () => {
    if (!puedeCobrar) return
    const venta = await crearVenta({
      items: lineas.map((l) => ({ productId: l.prod.id, qty: l.qty })),
      metodoPago,
      recibido: metodoPago === 'Efectivo' ? recibidoNum : total,
    })
    if (venta) {
      setTicket(venta)
      setAutoImprimir(true)
      setCarrito([])
      setRecibido('')
      setUltimoEscaneado(null)
      setCartMobileOpen(false)
    }
  }

  const renderContenidoCarrito = (enModal = false) => (
    <>
      <header className="cart-head">
        <div>
          <h3>
            <ShoppingCart size={18} /> Ticket actual
          </h3>
          <p>
            Atiende: <strong>{currentUser?.nombre}</strong>
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {cantidadArticulos > 0 && (
            <button type="button" className="link-btn danger" onClick={vaciar}>
              <Trash2 size={14} /> Vaciar
            </button>
          )}
          {enModal && (
            <button
              type="button"
              className="icon-button"
              onClick={() => setCartMobileOpen(false)}
              aria-label="Cerrar ticket móvil"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </header>

      <div className="cart-items">
        {lineas.length === 0 ? (
          <div className="cart-empty">
            <ScanBarcode size={34} />
            <h4>Listo para cobrar</h4>
            <p>
              {modoPOS === 'scanner'
                ? 'Escanea el código de barras de los productos para agregarlos automáticamente.'
                : 'Selecciona productos del catálogo o escanea un código de barras.'}
            </p>
          </div>
        ) : (
          lineas.map((l) => (
            <div className="cart-line" key={l.prod.id}>
              <span className="product-emoji">{l.prod.emoji}</span>
              <div className="cart-line-info">
                <strong>{l.prod.nombre}</strong>
                <span>{money(l.prod.precio)} c/u</span>
                <div className="qty-control">
                  <button
                    type="button"
                    onClick={() => cambiarCantidad(l.prod.id, -1)}
                    aria-label="Quitar uno"
                  >
                    <Minus size={13} />
                  </button>
                  <span>{l.qty}</span>
                  <button
                    type="button"
                    onClick={() => cambiarCantidad(l.prod.id, 1)}
                    aria-label="Agregar uno"
                  >
                    <Plus size={13} />
                  </button>
                </div>
              </div>
              <div className="cart-line-right">
                <strong>{money(l.prod.precio * l.qty)}</strong>
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => quitar(l.prod.id)}
                  aria-label="Eliminar producto"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="cart-summary">
        <div className="summary-row">
          <span>Subtotal</span>
          <span>{money(subtotal)}</span>
        </div>
        <div className="summary-row">
          <span>Impuesto (16%)</span>
          <span>{money(iva)}</span>
        </div>
        <div className="summary-row summary-total">
          <span>Total</span>
          <strong>{money(total)}</strong>
        </div>
      </div>

      <div className="pay-section">
        <span className="section-label">Método de pago</span>
        <div className="pay-methods">
          {METODOS_PAGO.map((m) => {
            const Icono = ICONOS_PAGO[m] || Banknote
            return (
              <button
                key={m}
                type="button"
                className={`pay-btn ${metodoPago === m ? 'pay-active' : ''}`}
                onClick={() => setMetodoPago(m)}
              >
                <Icono size={15} />
                {m}
              </button>
            )
          })}
        </div>

        {metodoPago === 'Efectivo' && (
          <div className="cash-section">
            <div className="cash-row">
              <label htmlFor={enModal ? 'recibido-modal' : 'recibido'}>Efectivo recibido</label>
              <div className="cash-input">
                <span>S/</span>
                <input
                  id={enModal ? 'recibido-modal' : 'recibido'}
                  type="number"
                  min="0"
                  step="0.50"
                  placeholder={total ? total.toFixed(2) : '0.00'}
                  value={recibido}
                  onChange={(e) => setRecibido(e.target.value)}
                />
                {total > 0 && (
                  <button
                    type="button"
                    className="exact-btn"
                    onClick={() => setRecibido(total.toFixed(2))}
                  >
                    Exacto
                  </button>
                )}
              </div>
            </div>
            <div className={`change-row ${efectivoInsuficiente ? 'change-bad' : ''}`}>
              <span>Cambio</span>
              <strong>{money(Math.max(0, cambio))}</strong>
            </div>
            {efectivoInsuficiente && lineas.length > 0 && (
              <p className="field-error">El efectivo recibido no cubre el total.</p>
            )}
          </div>
        )}

        <button
          type="button"
          className="btn btn-success btn-block"
          onClick={cobrar}
          disabled={!puedeCobrar}
        >
          Cobrar ({metodoPago}) · {money(total)}
        </button>

        {esVendedor && (
          <button
            type="button"
            className="btn btn-warning btn-block btn-ajuste-stock"
            onClick={() => setAjusteOpen(true)}
            style={{ marginTop: 8 }}
          >
            <AlertTriangle size={16} /> Reportar ajuste de stock
          </button>
        )}
      </div>
    </>
  )

  return (
    <div className="pos-layout">
      <section className="pos-catalogo">
        {/* Selector de Modo: Caja Rápida (Plaza Vea / Escáner) vs Modo Manual */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
            marginBottom: 14,
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            padding: 8,
          }}
        >
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${modoPOS === 'scanner' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setModoPOS('scanner')}
            >
              <Zap size={15} /> Modo Caja Rápida (Escáner)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${modoPOS === 'manual' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setModoPOS('manual')}
            >
              <LayoutGrid size={15} /> Modo Manual (Catálogo)
            </button>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setScannerModalOpen(true)}
          >
            <Camera size={15} /> Cámara escáner
          </button>
        </div>

        {modoPOS === 'scanner' ? (
          /* ================= MODO CAJA RÁPIDA (PLAZA VEA) ================= */
          <div className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 4 }}>
                Caja Rápida · Escaneo de código de barras
              </h3>
              <p className="muted" style={{ fontSize: 13 }}>
                Usa pistola láser USB/Bluetooth o la cámara del celular. Cada lectura suma +1 al ticket automáticamente.
              </p>
            </div>

            <form onSubmit={handleScanFormSubmit} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <div className="search-box" style={{ flex: 1, minWidth: 220 }}>
                <ScanBarcode size={19} />
                <input
                  ref={scanInputRef}
                  type="text"
                  placeholder="Apunta el lector o escribe código de barras y presiona Enter..."
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  autoFocus
                />
                {scanInput && (
                  <button type="button" className="icon-button" onClick={() => setScanInput('')}>
                    <X size={15} />
                  </button>
                )}
              </div>
              <button type="submit" className="btn btn-primary">
                Agregar
              </button>
              <button
                type="button"
                className="btn btn-success"
                onClick={() => setScannerModalOpen(true)}
              >
                <Camera size={16} /> Escanear con cámara
              </button>
            </form>

            {ultimoEscaneado ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: 14,
                  borderRadius: 12,
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                }}
              >
                {ultimoEscaneado.imagenUrl ? (
                  <img
                    src={ultimoEscaneado.imagenUrl}
                    alt={ultimoEscaneado.nombre}
                    style={{ width: 62, height: 62, borderRadius: 10, objectFit: 'contain', background: '#fff' }}
                  />
                ) : (
                  <span style={{ fontSize: 34 }}>{ultimoEscaneado.emoji}</span>
                )}
                <div style={{ flex: 1 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#166534', textTransform: 'uppercase' }}>
                    Último producto escaneado
                  </span>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{ultimoEscaneado.nombre}</div>
                  <div className="mono muted" style={{ fontSize: 12 }}>
                    Código: {ultimoEscaneado.barcode || ultimoEscaneado.sku} · Stock: {ultimoEscaneado.stock}
                  </div>
                </div>
                <strong style={{ fontSize: 20, color: '#166534' }}>
                  {money(ultimoEscaneado.precio)}
                </strong>
              </div>
            ) : (
              <div
                style={{
                  padding: 20,
                  borderRadius: 12,
                  border: '1.5px dashed var(--border-strong)',
                  textAlign: 'center',
                  color: 'var(--muted)',
                }}
              >
                <ScanBarcode size={32} style={{ marginBottom: 6, opacity: 0.6 }} />
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>Esperando lectura de código de barras...</div>
              </div>
            )}

            {/* Lista rápida de códigos activos para consulta/prueba en caja */}
            <div>
              <span className="section-label" style={{ display: 'block', marginBottom: 8 }}>
                Códigos registrados en catálogo (clic para simular lectura)
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 8 }}>
                {productos
                  .filter((p) => p.activo && p.stock > 0)
                  .slice(0, 8)
                  .map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => procesarCodigoBarras(p.barcode || p.sku)}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        padding: '8px 10px',
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                        background: 'var(--surface-2)',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {p.nombre}
                        </div>
                        <div className="mono muted" style={{ fontSize: 11 }}>
                          {p.barcode || p.sku}
                        </div>
                      </div>
                      <strong style={{ fontSize: 12.5, flexShrink: 0 }}>{money(p.precio)}</strong>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        ) : (
          /* ================= MODO MANUAL (CATÁLOGO) ================= */
          <>
            <div className="pos-toolbar">
              <div className="search-box">
                <Search size={17} />
                <input
                  type="text"
                  placeholder="Buscar por nombre, SKU o código de barras…"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && busqueda.trim()) {
                      procesarCodigoBarras(busqueda.trim())
                      setBusqueda('')
                    }
                  }}
                />
                {busqueda && (
                  <button type="button" className="icon-button" onClick={() => setBusqueda('')}>
                    <X size={15} />
                  </button>
                )}
              </div>
              <span className="pos-count">{visibles.length} productos</span>
            </div>

            <div className="chips">
              <button
                type="button"
                className={`chip ${categoria === 'todas' ? 'chip-active' : ''}`}
                onClick={() => setCategoria('todas')}
              >
                Todos
              </button>
              {categorias?.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`chip ${categoria === c.id ? 'chip-active' : ''}`}
                  onClick={() => setCategoria(c.id)}
                >
                  <span>{c.emoji || '📦'}</span>
                  {c.nombre}
                </button>
              ))}
            </div>

            {visibles.length === 0 ? (
              <div className="empty-state">
                <Search size={30} />
                <h3>Sin resultados</h3>
                <p>Prueba con otro nombre, SKU o código de barras.</p>
              </div>
            ) : (
              <div className="product-grid">
                {visibles.map((p) => {
                  const agotado = p.stock <= 0
                  const cat = categorias?.find((c) => c.id === p.categoria)
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`product-card ${agotado ? 'agotado' : ''}`}
                      onClick={() => agregar(p)}
                      disabled={agotado}
                    >
                      {p.imagenUrl ? (
                        <div
                          style={{
                            width: '100%',
                            height: 110,
                            borderRadius: 10,
                            overflow: 'hidden',
                            background: 'var(--surface-2)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <img
                            src={p.imagenUrl}
                            alt={p.nombre}
                            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none'
                            }}
                          />
                        </div>
                      ) : (
                        <span className="product-emoji product-emoji-lg">{p.emoji}</span>
                      )}
                      <span className="product-cat">
                        {cat?.nombre || p.categoriaNombre || 'General'}
                      </span>
                      <strong className="product-name">{p.nombre}</strong>
                      <span className="product-sku mono">{p.barcode || p.sku}</span>
                      <span className="product-foot">
                        <span className="product-price">{money(p.precio)}</span>
                        <span className={`stock-pill ${p.stock <= p.minStock ? 'stock-low' : ''}`}>
                          {agotado ? 'Agotado' : `${p.stock} pzas`}
                        </span>
                      </span>
                      {!agotado && (
                        <span className="product-add">
                          <Plus size={15} /> Agregar
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </>
        )}
      </section>

      <aside className="pos-carrito card">{renderContenidoCarrito(false)}</aside>

      <button
        type="button"
        className="pos-cart-toggle"
        onClick={() => setCartMobileOpen(true)}
      >
        <ShoppingCart size={18} />
        <span>Ver ticket</span>
        {cantidadArticulos > 0 && <span className="cart-badge">{cantidadArticulos}</span>}
        <span>· {money(total)}</span>
      </button>

      {cartMobileOpen && (
        <div
          className="cart-overlay cart-overlay-open"
          onClick={() => setCartMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className={`pos-carrito-sheet ${cartMobileOpen ? 'sheet-open' : ''}`}>
        <div className="sheet-drag-handle" />
        {renderContenidoCarrito(true)}
      </div>

      {ajusteOpen && <AjusteTicketModal onClose={() => setAjusteOpen(false)} />}

      {scannerModalOpen && (
        <BarcodeScannerModal
          titulo="Caja Rápida · Escáner continuo"
          subtitulo="Cada código escaneado suma +1 unidad al ticket."
          continuo={true}
          onDetect={procesarCodigoBarras}
          onClose={() => setScannerModalOpen(false)}
        />
      )}

      <TicketModal
        venta={ticket}
        autoPrint={autoImprimir}
        onClose={() => {
          setTicket(null)
          setAutoImprimir(false)
        }}
      />
    </div>
  )
}
