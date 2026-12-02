// src/components/BuscadorSalidaProducto.jsx
import { useEffect, useState } from 'react';
import api from '../services/api';

export default function BuscadorSalidaProducto({ refreshTrigger, onMovimientoCompletado }) {
  const [termino, setTermino] = useState('');
  const [resultados, setResultados] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [productoSeleccionado, setProductoSeleccionado] = useState(null);
  const [cantidadSalida, setCantidadSalida] = useState(1);
  const [ordenTrabajo, setOrdenTrabajo] = useState('');
  const [procesando, setProcesando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  useEffect(() => {
    const q = termino.trim();
    if (!q) {
      setResultados([]);
      setBuscando(false);
      return;
    }

    let cancelado = false;
    const timer = setTimeout(async () => {
      setBuscando(true);
      try {
        const res = await api.get('productos/', {
          params: { q, page_size: 12 },
        });
        if (cancelado) return;
        const lista = Array.isArray(res.data) ? res.data : res.data?.results || [];
        setResultados(lista);
      } catch (err) {
        if (!cancelado) {
          console.error('Error buscando producto:', err);
        }
      } finally {
        if (!cancelado) {
          setBuscando(false);
        }
      }
    }, 200);

    return () => {
      cancelado = true;
      clearTimeout(timer);
    };
  }, [termino, refreshTrigger]);

  const seleccionarProducto = (prod) => {
    setProductoSeleccionado(prod);
    setCantidadSalida(1);
    setMensaje(null);
  };

  const handleRegistrarSalida = async (e) => {
    e.preventDefault();
    if (!productoSeleccionado) return;

    const cant = Number(cantidadSalida) || 0;
    if (cant <= 0) {
      setMensaje({ tipo: 'error', texto: 'La cantidad debe ser mayor a 0.' });
      return;
    }

    setProcesando(true);
    setMensaje(null);

    try {
      const res = await api.post('productos/escanear/', {
        codigo: productoSeleccionado.codigo,
        modo: 'SALIDA',
        cantidad: cant,
        orden_trabajo: ordenTrabajo.trim(),
      });

      const actualizado = res.data.producto;
      setProductoSeleccionado(actualizado);
      setResultados((prev) =>
        prev.map((item) => (item.id === actualizado.id ? actualizado : item))
      );
      setMensaje({
        tipo: 'ok',
        texto: `Salida registrada (${cant} und.) en [${actualizado.codigo}] ${actualizado.detalle}${
          ordenTrabajo.trim() ? ` · OT: ${ordenTrabajo.trim()}` : ''
        } — Stock restante: ${actualizado.stock_actual}`,
      });
      setCantidadSalida(1);
      onMovimientoCompletado?.(actualizado);
    } catch (err) {
      const texto =
        err.response?.data?.error ||
        err.response?.data?.detail ||
        'No se pudo registrar la salida.';
      setMensaje({ tipo: 'error', texto });
    } finally {
      setProcesando(false);
    }
  };

  const limpiarBusqueda = () => {
    setTermino('');
    setResultados([]);
    setProductoSeleccionado(null);
    setMensaje(null);
  };

  return (
    <section className="w98-window">
      <div className="w98-titlebar">
        <div className="w98-titlebar-left">
          <span>Buscar Repuesto y Registrar Salida</span>
        </div>
        {(termino || productoSeleccionado) && (
          <button
            type="button"
            onClick={limpiarBusqueda}
            className="w98-btn"
            style={{ padding: '0 7px', fontSize: '11px' }}
          >
            Limpiar
          </button>
        )}
      </div>

      <div className="w98-window-body">
        <label className="w98-label">
          Buscar por código, código de barras, marca o detalle (oculto hasta escribir):
        </label>
        <input
          type="text"
          value={termino}
          onChange={(e) => {
            setTermino(e.target.value);
            if (!e.target.value.trim()) {
              setProductoSeleccionado(null);
            }
          }}
          placeholder="Escriba aquí para filtrar..."
          className="w98-input"
        />

        {buscando && <p style={{ margin: '8px 0 0 0' }}>Buscando...</p>}

        {!buscando && termino.trim() && resultados.length === 0 && !productoSeleccionado && (
          <p style={{ margin: '8px 0 0 0' }}>No se encontraron coincidencias para "{termino.trim()}".</p>
        )}

        {!buscando && resultados.length > 0 && (
          <div
            className="w98-inset"
            style={{
              marginTop: '10px',
              maxHeight: '210px',
              overflowY: 'auto',
              backgroundColor: '#ffffff',
            }}
          >
            {resultados.map((prod) => {
              const activo = productoSeleccionado?.id === prod.id;
              return (
                <div
                  key={prod.id}
                  onClick={() => seleccionarProducto(prod)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '8px',
                    padding: '6px 8px',
                    cursor: 'pointer',
                    backgroundColor: activo ? '#000080' : 'transparent',
                    color: activo ? '#ffffff' : '#000000',
                    borderBottom: '1px solid #d4d0c8',
                  }}
                >
                  <div>
                    <strong style={{ fontFamily: 'monospace' }}>{prod.codigo}</strong> — {prod.marca} ·{' '}
                    {prod.detalle}
                  </div>
                  <div style={{ display: 'flex', gap: '12px', fontSize: '12px' }}>
                    <span>Ub: {prod.ubicacion || '-'}</span>
                    <strong>Stock: {prod.stock_actual}</strong>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {productoSeleccionado && (
          <form
            onSubmit={handleRegistrarSalida}
            className="w98-inset"
            style={{ marginTop: '10px', padding: '10px' }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
                marginBottom: '8px',
              }}
            >
              <div>
                <strong>
                  [{productoSeleccionado.codigo}] {productoSeleccionado.marca} — {productoSeleccionado.detalle}
                </strong>
                {productoSeleccionado.codigo_barras && (
                  <div style={{ fontSize: '11px', fontFamily: 'monospace' }}>
                    CB: {productoSeleccionado.codigo_barras}
                  </div>
                )}
              </div>
              <div>
                Stock disponible: <strong>{productoSeleccionado.stock_actual}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ width: '120px' }}>
                <label className="w98-label">Cantidad salida:</label>
                <input
                  type="number"
                  min="1"
                  max={Math.max(productoSeleccionado.stock_actual, 1)}
                  value={cantidadSalida}
                  onChange={(e) => setCantidadSalida(e.target.value)}
                  required
                  className="w98-input"
                />
              </div>

              <div style={{ flex: 1, minWidth: '170px' }}>
                <label className="w98-label">Orden de Trabajo (OT):</label>
                <input
                  type="text"
                  value={ordenTrabajo}
                  onChange={(e) => setOrdenTrabajo(e.target.value)}
                  placeholder="Ej. OT-452"
                  className="w98-input"
                />
              </div>

              <button
                type="submit"
                disabled={procesando || productoSeleccionado.stock_actual <= 0}
                className="w98-btn"
              >
                {procesando ? 'Registrando...' : 'Confirmar Salida'}
              </button>
            </div>
          </form>
        )}

        {mensaje && (
          <div
            className={mensaje.tipo === 'ok' ? 'w98-status-ok' : 'w98-status-err'}
            style={{ marginTop: '10px' }}
          >
            {mensaje.texto}
          </div>
        )}
      </div>
    </section>
  );
}