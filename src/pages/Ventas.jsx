import { useMemo, useState } from 'react'
import { CheckCircle2, Eye, ReceiptText, RefreshCw, Search, Truck, X } from 'lucide-react'
import { METODOS_PAGO } from '../data/seed'
import { useStore } from '../store/StoreContext'
import { fechaHora, money, mismoDia } from '../utils/format'
import { PagoBadge } from '../components/Badges'
import TicketModal from '../components/TicketModal'

const ETAPAS_ENVIO = {
  1: 'Registrado',
  2: 'Pago OK',
  3: 'Preparando',
  4: 'En camino',
  5: 'Entregado',
}

export default function Ventas() {
  const { ventas, currentUser, actualizarEstadoPedido, sincronizarConApi } = useStore()
  const [busqueda, setBusqueda] = useState('')
  const [metodo, setMetodo] = useState('todos')
  const [periodo, setPeriodo] = useState('todos')
  const [ticketAbierto, setTicketAbierto] = useState(null)
  const [syncing, setSyncing] = useState(false)

  const esVendedor = currentUser.rol === 'vendedor' || currentUser.rol === 'seller'
  const base = useMemo(
    () => (esVendedor ? ventas.filter((v) => v.sellerId === currentUser.id) : ventas),
    [ventas, esVendedor, currentUser.id],
  )

  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase()
    const ahora = new Date()
    const hace7 = new Date(ahora.getTime() - 7 * 24 * 3600 * 1000)
    return base.filter((v) => {
      if (metodo !== 'todos' && v.metodoPago !== metodo) return false
      const f = new Date(v.fecha)
      if (periodo === 'hoy' && !mismoDia(f, ahora)) return false
      if (periodo === '7d' && f < hace7) return false
      if (!texto) return true
      return (
        v.folio.toLowerCase().includes(texto) ||
        v.sellerName.toLowerCase().includes(texto) ||
        (v.paymentReference || '').toLowerCase().includes(texto) ||
        v.items.some((it) => it.nombre.toLowerCase().includes(texto))
      )
    })
  }, [base, busqueda, metodo, periodo])

  const total = filtradas.reduce((s, v) => s + v.total, 0)
  const promedio = filtradas.length ? total / filtradas.length : 0

  const handleSync = async () => {
    setSyncing(true)
    await sincronizarConApi()
    setSyncing(false)
  }

  return (
    <div className="page-stack">
      <div className="mini-stats">
        <div className="mini-stat">
          <span>Facturado</span>
          <strong>{money(total)}</strong>
        </div>
        <div className="mini-stat">
          <span>Pedidos / Tickets</span>
          <strong>{filtradas.length}</strong>
        </div>
        <div className="mini-stat">
          <span>Ticket promedio</span>
          <strong>{money(promedio)}</strong>
        </div>
        <div className="mini-stat mini-stat-note">
          <span>Alcance</span>
          <strong>{esVendedor ? 'Tus ventas' : 'Tienda Online + POS'}</strong>
          <small>
            {esVendedor
              ? 'Como vendedor solo ves tus tickets.'
              : 'Sincronizado en vivo con pagos y tracking del cliente.'}
          </small>
        </div>
      </div>

      <section className="card">
        <header className="card-head toolbar-head">
          <div>
            <h3>Historial de pedidos y tickets</h3>
            <p>Confirma pagos (Yape/Plin/Transferencia) y actualiza el envío en tiempo real.</p>
          </div>
          <div className="toolbar">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleSync}
              disabled={syncing}
            >
              <RefreshCw size={14} />
              {syncing ? 'Sincronizando...' : 'Actualizar'}
            </button>
            <div className="search-box search-sm">
              <Search size={16} />
              <input
                type="text"
                placeholder="Folio, cliente, ref o producto…"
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
              <option value="todos">Todo el historial</option>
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
            <h3>No hay tickets con esos filtros</h3>
            <p>Cambia el periodo, el método de pago o la búsqueda.</p>
          </div>
        ) : (
          <div className="table-wrap table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Folio / Orden</th>
                  <th>Fecha</th>
                  <th>Cliente / Vendedor</th>
                  <th>Artículos</th>
                  <th>Pago</th>
                  <th className="num">Total</th>
                  <th>Estado / Envío</th>
                  <th className="num">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtradas.map((v) => {
                  const pagado = v.paymentStatus === 'paid' || v.status === 'completed' || !v.fromApi
                  const etapa = Number(v.deliveryStage) || (pagado ? 5 : 1)
                  return (
                    <tr key={v.id} onClick={() => setTicketAbierto(v)} className="row-click">
                      <td className="mono strong">
                        {v.folio}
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
                        {v.items.length} producto{v.items.length === 1 ? '' : 's'}
                      </td>
                      <td>
                        <PagoBadge metodo={v.metodoPago} />
                      </td>
                      <td className="num strong">{money(v.total)}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          <span className={`badge badge-sm ${pagado ? 'badge-emerald' : 'badge-amber'}`}>
                            <span className="badge-dot" /> {pagado ? 'Pagado' : 'Por verificar'}
                          </span>
                          <span className="badge badge-sky badge-sm">
                            {ETAPAS_ENVIO[etapa] || `Etapa ${etapa}`}
                          </span>
                        </div>
                      </td>
                      <td className="num" onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                          {!pagado && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              title="Confirmar pago y avanzar a etapa 2"
                              onClick={() =>
                                actualizarEstadoPedido(v, {
                                  paymentStatus: 'paid',
                                  deliveryStage: Math.max(2, etapa),
                                })
                              }
                            >
                              <CheckCircle2 size={14} /> Confirmar pago
                            </button>
                          )}
                          {pagado && etapa < 5 && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              title="Avanzar etapa de envío"
                              onClick={() =>
                                actualizarEstadoPedido(v, {
                                  deliveryStage: etapa + 1,
                                  status: etapa + 1 >= 5 ? 'completed' : 'pending',
                                })
                              }
                            >
                              <Truck size={14} /> Avanzar envío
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

      <TicketModal venta={ticketAbierto} onClose={() => setTicketAbierto(null)} />
    </div>
  )
}
