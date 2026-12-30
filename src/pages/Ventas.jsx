import { useMemo, useState } from 'react'
import {
  CheckCircle2,
  Eye,
  Globe,
  ReceiptText,
  RefreshCw,
  Search,
  Store,
  Truck,
  X,
  XCircle,
} from 'lucide-react'
import { METODOS_PAGO } from '../data/seed'
import { useStore } from '../store/StoreContext'
import { fechaHora, money, mismoDia } from '../utils/format'
import { PagoBadge } from '../components/Badges'
import TicketModal from '../components/TicketModal'

const ETAPAS_ENVIO = {
  0: 'Cancelado',
  1: 'Registrado',
  2: 'Pago aprobado',
  3: 'Preparando',
  4: 'En camino',
  5: 'Entregado',
}

export default function Ventas() {
  const { ventas, actualizarEstadoPedido, sincronizarConApi } = useStore()
  const [origen, setOrigen] = useState('todos') // todos | online | pos
  const [busqueda, setBusqueda] = useState('')
  const [metodo, setMetodo] = useState('todos')
  const [periodo, setPeriodo] = useState('todos')
  const [ticketAbierto, setTicketAbierto] = useState(null)
  const [syncing, setSyncing] = useState(false)

  // Todos los roles del dashboard pueden ver pedidos online (para aprobar/seguir/cancelar) y ventas POS
  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase()
    const ahora = new Date()
    const hace7 = new Date(ahora.getTime() - 7 * 24 * 3600 * 1000)

    return ventas.filter((v) => {
      const src = v.orderSource || (v.fromApi ? 'online' : 'pos')
      if (origen !== 'todos' && src !== origen) return false
      if (metodo !== 'todos' && v.metodoPago !== metodo) return false
      const f = new Date(v.fecha)
      if (periodo === 'hoy' && !mismoDia(f, ahora)) return false
      if (periodo === '7d' && f < hace7) return false
      if (!texto) return true
      return (
        v.folio.toLowerCase().includes(texto) ||
        (v.sellerName || '').toLowerCase().includes(texto) ||
        (v.paymentReference || '').toLowerCase().includes(texto) ||
        v.items.some((it) => it.nombre.toLowerCase().includes(texto))
      )
    })
  }, [ventas, origen, busqueda, metodo, periodo])

  const activas = filtradas.filter((v) => v.status !== 'cancelled')
  const total = activas.reduce((s, v) => s + v.total, 0)
  const promedio = activas.length ? total / activas.length : 0
  const pendientesCount = ventas.filter(
    (v) => v.status !== 'cancelled' && v.paymentStatus !== 'paid' && v.fromApi,
  ).length

  const handleSync = async () => {
    setSyncing(true)
    await sincronizarConApi()
    setSyncing(false)
  }

  const handleCancelar = (v) => {
    if (!window.confirm(`¿Cancelar el pedido ${v.folio}? El stock volverá automáticamente al inventario.`)) {
      return
    }
    actualizarEstadoPedido(v, {
      status: 'cancelled',
      paymentStatus: 'cancelled',
      deliveryStage: 0,
    })
  }

  return (
    <div className="page-stack">
      {/* Tabla operativa primero — lo más importante arriba */}
      <section className="card">
        <div className="tabs">
          <button
            type="button"
            className={`tab ${origen === 'todos' ? 'tab-active' : ''}`}
            onClick={() => setOrigen('todos')}
          >
            Todos <span className="tab-count">{ventas.length}</span>
          </button>
          <button
            type="button"
            className={`tab ${origen === 'online' ? 'tab-active' : ''}`}
            onClick={() => setOrigen('online')}
          >
            <Globe size={15} /> Pedidos Online
            {pendientesCount > 0 && <span className="tab-count">{pendientesCount} pend.</span>}
          </button>
          <button
            type="button"
            className={`tab ${origen === 'pos' ? 'tab-active' : ''}`}
            onClick={() => setOrigen('pos')}
          >
            <Store size={15} /> Ventas POS
          </button>
        </div>

        <header className="card-head toolbar-head" style={{ paddingTop: 14 }}>
          <div>
            <h3>Pedidos y ventas</h3>
            <p>Aprueba pagos, avanza envíos o cancela pedidos (sincronizado con el cliente).</p>
          </div>
          <div className="toolbar">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleSync}
              disabled={syncing}
            >
              <RefreshCw size={14} />
              {syncing ? 'Actualizando...' : 'Actualizar'}
            </button>
            <div className="search-box search-sm">
              <Search size={16} />
              <input
                type="text"
                placeholder="Orden, cliente, vendedor, ref…"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
              {busqueda && (
                <button type="button" className="icon-button" onClick={() => setBusqueda('')}>
                  <X size={14} />
                </button>
              )}
            </div>
            <select value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
              <option value="hoy">Hoy</option>
              <option value="7d">Últimos 7 días</option>
              <option value="todos">Todo</option>
            </select>
            <select value={metodo} onChange={(e) => setMetodo(e.target.value)}>
              <option value="todos">Todos los pagos</option>
              {METODOS_PAGO.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </header>

        {filtradas.length === 0 ? (
          <div className="empty-state">
            <ReceiptText size={32} />
            <h3>No hay operaciones con esos filtros</h3>
            <p>Prueba cambiando de pestaña, periodo o método de pago.</p>
          </div>
        ) : (
          <div className="table-wrap table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Orden / Canal</th>
                  <th>Fecha</th>
                  <th>Cliente / Atendió</th>
                  <th>Artículos</th>
                  <th>Pago</th>
                  <th className="num">Total</th>
                  <th>Estado / Envío</th>
                  <th className="num">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtradas.map((v) => {
                  const src = v.orderSource || (v.fromApi ? 'online' : 'pos')
                  const cancelado = v.status === 'cancelled'
                  const pagado =
                    !cancelado &&
                    (v.paymentStatus === 'paid' || v.status === 'completed' || src === 'pos')
                  const etapa = cancelado ? 0 : (Number(v.deliveryStage) || (pagado ? 5 : 1))

                  return (
                    <tr
                      key={v.id}
                      onClick={() => setTicketAbierto(v)}
                      className={`row-click ${cancelado ? 'row-inactive' : ''}`}
                    >
                      <td className="mono strong">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>{v.folio}</span>
                          <span
                            className={`badge badge-sm ${src === 'online' ? 'badge-sky' : 'badge-slate'}`}
                          >
                            {src === 'online' ? 'Online' : 'POS'}
                          </span>
                        </div>
                        {v.paymentReference && (
                          <div className="muted" style={{ fontSize: 11 }}>
                            Ref: {v.paymentReference}
                          </div>
                        )}
                      </td>
                      <td className="muted">{fechaHora(v.fecha)}</td>
                      <td>
                        <div>{v.sellerName}</div>
                        {v.shippingAddress && (
                          <div className="muted" style={{ fontSize: 11 }}>
                            {v.shippingAddress}
                          </div>
                        )}
                      </td>
                      <td className="muted">
                        {v.items.reduce((s, it) => s + it.qty, 0)} pzas ·{' '}
                        {v.items.length} prod.
                      </td>
                      <td>
                        <PagoBadge metodo={v.metodoPago} />
                      </td>
                      <td className="num strong">{money(v.total)}</td>
                      <td>
                        {cancelado ? (
                          <span className="badge badge-rose badge-sm">Cancelado</span>
                        ) : (
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            <span
                              className={`badge badge-sm ${pagado ? 'badge-emerald' : 'badge-amber'}`}
                            >
                              <span className="badge-dot" />{' '}
                              {pagado ? 'Aprobado' : 'Por aprobar'}
                            </span>
                            <span className="badge badge-sky badge-sm">
                              {ETAPAS_ENVIO[etapa] || `Etapa ${etapa}`}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="num" onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          {!cancelado && !pagado && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              title="Aprobar pago y avanzar a etapa 2"
                              onClick={() =>
                                actualizarEstadoPedido(v, {
                                  paymentStatus: 'paid',
                                  deliveryStage: Math.max(2, etapa),
                                })
                              }
                            >
                              <CheckCircle2 size={14} /> Aprobar
                            </button>
                          )}
                          {!cancelado && pagado && etapa < 5 && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              title="Avanzar siguiente etapa de envío"
                              onClick={() =>
                                actualizarEstadoPedido(v, {
                                  deliveryStage: etapa + 1,
                                  status: etapa + 1 >= 5 ? 'completed' : 'pending',
                                })
                              }
                            >
                              <Truck size={14} /> Siguiente etapa
                            </button>
                          )}
                          {!cancelado && etapa < 5 && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ color: '#dc2626' }}
                              title="Cancelar pedido y devolver stock"
                              onClick={() => handleCancelar(v)}
                            >
                              <XCircle size={14} /> Cancelar
                            </button>
                          )}
                          <button
                            type="button"
                            className="icon-button"
                            title="Ver ticket"
                            onClick={() => setTicketAbierto(v)}
                          >
                            <Eye size={16} />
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

      {/* Resumen compacto debajo de la tabla para no robar espacio visual arriba */}
      <div className="mini-stats">
        <div className="mini-stat">
          <span>Facturado activo</span>
          <strong>{money(total)}</strong>
        </div>
        <div className="mini-stat">
          <span>Operaciones activas</span>
          <strong>{activas.length}</strong>
        </div>
        <div className="mini-stat">
          <span>Ticket promedio</span>
          <strong>{money(promedio)}</strong>
        </div>
        <div className="mini-stat">
          <span>Por aprobar</span>
          <strong>{pendientesCount}</strong>
        </div>
      </div>

      <TicketModal venta={ticketAbierto} onClose={() => setTicketAbierto(null)} />
    </div>
  )
}
