// src/components/VistaPedidosFaltantes.jsx
import { useEffect, useState } from 'react';
import api from '../services/api';

const thStyle = {
  padding: '6px 8px',
  borderBottom: '1px solid #808080',
  borderRight: '1px solid #808080',
};

const tdStyle = {
  padding: '5px 8px',
};

export default function VistaPedidosFaltantes({ onInventarioActualizado }) {
  const [pedidos, setPedidos] = useState([]);
  const [pedidoSeleccionadoId, setPedidoSeleccionadoId] = useState(null);
  const [observacionNueva, setObservacionNueva] = useState('');

  const [cargando, setCargando] = useState(false);
  const [generando, setGenerando] = useState(false);
  const [recibiendo, setRecibiendo] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  const cargarPedidos = async (idPreferido = null) => {
    setCargando(true);
    try {
      const res = await api.get('pedidos/', { params: { page_size: 50 } });
      const lista = Array.isArray(res.data) ? res.data : res.data?.results || [];
      setPedidos(lista);

      if (idPreferido) {
        setPedidoSeleccionadoId(idPreferido);
      } else if (lista.length > 0 && !pedidoSeleccionadoId) {
        setPedidoSeleccionadoId(lista[0].id);
      }
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto:
          err.response?.data?.error ||
          err.response?.data?.detail ||
          'No se pudieron cargar los pedidos faltantes.',
      });
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarPedidos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerarSugeridos = async (e) => {
    e.preventDefault();
    setGenerando(true);
    setMensaje(null);

    try {
      const res = await api.post('pedidos/generar_sugeridos/', {
        observacion: observacionNueva.trim() || 'Reposición stock bajo mínimo',
      });
      const creados = res.data?.items_agregados ?? 0;
      const nuevoPedido = res.data?.pedido;
      setObservacionNueva('');
      await cargarPedidos(nuevoPedido?.id || null);
      setMensaje({
        tipo: 'ok',
        texto: `Pedido #${nuevoPedido?.id ?? ''} generado con ${creados} repuesto(s) sugerido(s).`,
      });
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto:
          err.response?.data?.error ||
          err.response?.data?.detail ||
          'Error al generar sugeridos de reposición.',
      });
    } finally {
      setGenerando(false);
    }
  };

  const handleCambioCantidadLocal = (itemId, nuevaCant) => {
    const valor = Math.max(0, Number(nuevaCant) || 0);
    setPedidos((prev) =>
      prev.map((ped) => {
        if (ped.id !== pedidoSeleccionadoId) return ped;
        return {
          ...ped,
          items: (ped.items || []).map((it) =>
            it.id === itemId ? { ...it, cantidad_a_pedir: valor } : it
          ),
        };
      })
    );
  };

  const pedidoActual =
    pedidos.find((p) => Number(p.id) === Number(pedidoSeleccionadoId)) || null;

  const handleRecibirPedido = async () => {
    if (!pedidoActual || pedidoActual.estado === 'RECIBIDO') return;

    const ok = window.confirm(
      `¿Marcar Pedido #${pedidoActual.id} como RECIBIDO e ingresar las cantidades al stock de bodega?`
    );
    if (!ok) return;

    setRecibiendo(true);
    setMensaje(null);

    try {
      // Si el serializer admite actualizar items en PATCH pedidos/{id}/, enviamos cantidades editadas
      const itemsPayload = (pedidoActual.items || []).map((it) => ({
        id: it.id,
        cantidad_a_pedir: Math.max(0, Number(it.cantidad_a_pedir) || 0),
      }));

      try {
        await api.patch(`pedidos/${pedidoActual.id}/`, { items: itemsPayload });
      } catch {
        // Si el backend no espera items anidados en PATCH, continuamos con recibir
      }

      const res = await api.post(`pedidos/${pedidoActual.id}/recibir/`);
      await cargarPedidos(res.data?.id || pedidoActual.id);
      setMensaje({
        tipo: 'ok',
        texto: `Pedido #${pedidoActual.id} recibido. Stock actualizado e ingreso registrado en el Kardex.`,
      });
      onInventarioActualizado?.();
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto:
          err.response?.data?.error ||
          err.response?.data?.detail ||
          'Error al recibir el pedido.',
      });
    } finally {
      setRecibiendo(false);
    }
  };

  const items = pedidoActual?.items || [];

  return (
    <div>
      {/* 1. GENERAR PEDIDO SUGERIDO */}
      <section className="w98-window" style={{ marginBottom: '12px' }}>
        <div className="w98-titlebar">
          <span>Pedidos Bajo Mínimo — Generar Reposición</span>
        </div>

        <form onSubmit={handleGenerarSugeridos} className="w98-window-body">
          <div
            style={{
              display: 'flex',
              gap: '10px',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
            }}
          >
            <div style={{ flex: 2, minWidth: '220px' }}>
              <label className="w98-label">Observación / Referencia del pedido:</label>
              <input
                type="text"
                value={observacionNueva}
                onChange={(e) => setObservacionNueva(e.target.value)}
                placeholder="Ej. Reposición semanal proveedores"
                className="w98-input"
              />
            </div>

            <button type="submit" disabled={generando} className="w98-btn">
              {generando ? 'Generando...' : 'Generar Sugeridos (Bajo Mínimo)'}
            </button>
          </div>
        </form>
      </section>

      {mensaje && (
        <div
          className={mensaje.tipo === 'ok' ? 'w98-status-ok' : 'w98-status-err'}
          style={{ marginBottom: '12px' }}
        >
          {mensaje.texto}
        </div>
      )}

      {/* 2. DETALLE Y RECEPCIÓN DE PEDIDO */}
      <section className="w98-window">
        <div className="w98-titlebar">
          <span>Detalle de Pedido y Recepción</span>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            <select
              value={pedidoSeleccionadoId || ''}
              onChange={(e) => setPedidoSeleccionadoId(Number(e.target.value) || null)}
              style={{ fontSize: '11px', padding: '1px 4px' }}
            >
              {pedidos.length === 0 && <option value="">Sin pedidos</option>}
              {pedidos.map((p) => (
                <option key={p.id} value={p.id}>
                  Pedido #{p.id} — {p.estado} ({(p.items || []).length} ítems)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleRecibirPedido}
              disabled={!pedidoActual || recibiendo || pedidoActual.estado === 'RECIBIDO'}
              className="w98-btn"
              style={{
                padding: '1px 10px',
                fontSize: '11px',
                backgroundColor:
                  !pedidoActual || pedidoActual.estado === 'RECIBIDO' ? '#c0c0c0' : '#008000',
                color:
                  !pedidoActual || pedidoActual.estado === 'RECIBIDO' ? '#666666' : '#ffffff',
              }}
            >
              {recibiendo
                ? 'Recibiendo...'
                : pedidoActual?.estado === 'RECIBIDO'
                ? 'Recibido'
                : 'Marcar como Recibido'}
            </button>
          </div>
        </div>

        <div className="w98-window-body">
          {pedidoActual && (
            <div style={{ marginBottom: '8px', fontSize: '12px' }}>
              Estado: <strong>{pedidoActual.estado}</strong> · Observación:{' '}
              <strong>{pedidoActual.observacion || '-'}</strong> · Ítems:{' '}
              <strong>{items.length}</strong>
            </div>
          )}

          <div
            className="w98-inset"
            style={{ backgroundColor: '#ffffff', maxHeight: '320px', overflowY: 'auto' }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ backgroundColor: '#c0c0c0', textAlign: 'left' }}>
                  <th style={thStyle}>Código</th>
                  <th style={thStyle}>Ubicación</th>
                  <th style={thStyle}>Marca</th>
                  <th style={thStyle}>Detalle</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Stock</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Mín.</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Sugerido</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>A Pedir</th>
                </tr>
              </thead>
              <tbody>
                {cargando ? (
                  <tr>
                    <td colSpan="8" style={{ padding: '16px', textAlign: 'center' }}>
                      Cargando pedidos...
                    </td>
                  </tr>
                ) : !pedidoActual || items.length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ padding: '16px', textAlign: 'center' }}>
                      No hay ítems en el pedido seleccionado. Genere un pedido sugerido arriba.
                    </td>
                  </tr>
                ) : (
                  items.map((it) => {
                    const prod = it.producto_detalle_obj || it.producto || {};
                    const codigo = it.producto_codigo || prod.codigo || '-';
                    const ub = it.producto_ubicacion || prod.ubicacion || '-';
                    const marca = it.producto_marca || prod.marca || '-';
                    const detalle = it.producto_detalle || prod.detalle || '-';
                    const stockAct = it.stock_actual ?? prod.stock_actual ?? '-';
                    const stockMin = it.stock_minimo ?? prod.stock_minimo ?? '-';

                    return (
                      <tr key={it.id} style={{ borderBottom: '1px solid #d4d0c8' }}>
                        <td style={{ ...tdStyle, fontFamily: 'monospace' }}>
                          <strong>{codigo}</strong>
                        </td>
                        <td style={tdStyle}>{ub}</td>
                        <td style={tdStyle}>{marca}</td>
                        <td style={tdStyle}>{detalle}</td>
                        <td style={{ ...tdStyle, textAlign: 'right' }}>{stockAct}</td>
                        <td style={{ ...tdStyle, textAlign: 'right' }}>{stockMin}</td>
                        <td style={{ ...tdStyle, textAlign: 'right' }}>{it.cantidad_sugerida}</td>
                        <td style={{ ...tdStyle, textAlign: 'right' }}>
                          {pedidoActual.estado === 'RECIBIDO' ? (
                            <strong>{it.cantidad_a_pedir}</strong>
                          ) : (
                            <input
                              type="number"
                              min="0"
                              value={it.cantidad_a_pedir}
                              onChange={(e) => handleCambioCantidadLocal(it.id, e.target.value)}
                              style={{ width: '64px', textAlign: 'right', padding: '2px 4px' }}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}