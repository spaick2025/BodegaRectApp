// src/components/ModalAltaRapida.jsx
import { useState } from 'react';
import api from '../services/api';

export default function ModalAltaRapida({
  codigoInicial,
  cantidadInicial = 1,
  modo = 'INGRESO',
  ordenTrabajo = '',
  onClose,
  onProductoCreado,
}) {
  const [codigo, setCodigo] = useState(codigoInicial || '');
  const [codigoBarras, setCodigoBarras] = useState('');
  const [marca, setMarca] = useState('');
  const [detalle, setDetalle] = useState('');
  const [stockMinimo, setStockMinimo] = useState(1);
  const [ubicacion, setUbicacion] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setGuardando(true);

    try {
      const stockInicial = modo === 'INGRESO' ? Number(cantidadInicial) || 0 : 0;
      const resCrear = await api.post('productos/', {
        codigo: codigo.trim().toUpperCase(),
        codigo_barras: codigoBarras.trim() || null,
        marca: marca.trim().toUpperCase() || 'GENERICO',
        detalle: detalle.trim().toUpperCase(),
        stock_actual: stockInicial,
        stock_minimo: Number(stockMinimo) || 1,
        ubicacion: ubicacion.trim().toUpperCase() || null,
        activo: true,
      });

      const nuevoProducto = resCrear.data;

      if (modo === 'SALIDA' && Number(cantidadInicial) > 0) {
        const resEscaneo = await api.post('productos/escanear/', {
          codigo: nuevoProducto.codigo,
          modo: 'SALIDA',
          cantidad: Number(cantidadInicial),
          orden_trabajo: ordenTrabajo.trim(),
        });
        onProductoCreado(resEscaneo.data.producto, true);
      } else {
        onProductoCreado(nuevoProducto, false);
      }
    } catch (err) {
      const data = err.response?.data;
      const msg =
        data?.codigo?.[0] ||
        data?.codigo_barras?.[0] ||
        data?.error ||
        data?.detail ||
        'No se pudo guardar el repuesto.';
      setError(msg);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="w98-backdrop">
      <div className="w98-window" style={{ width: '100%', maxWidth: '490px' }}>
        <div className="w98-titlebar">
          <div className="w98-titlebar-left">
            <span>Alta Rápida de Repuesto</span>
          </div>
          <button type="button" onClick={onClose} className="w98-btn" style={{ padding: '0 6px' }}>
            X
          </button>
        </div>

        <form onSubmit={handleSubmit} className="w98-window-body">
          <p style={{ marginTop: 0, marginBottom: '8px' }}>
            Código <strong>{codigoInicial}</strong> no encontrado. Complete los datos:
          </p>

          {error && (
            <div className="w98-status-err" style={{ marginBottom: '8px' }}>
              {error}
            </div>
          )}

          <div style={{ marginBottom: '8px' }}>
            <label className="w98-label">Código Interno / Manual *:</label>
            <input
              type="text"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              required
              className="w98-input"
            />
          </div>

          <div style={{ marginBottom: '8px' }}>
            <label className="w98-label">Código de Barras (opcional):</label>
            <input
              type="text"
              value={codigoBarras}
              onChange={(e) => setCodigoBarras(e.target.value)}
              className="w98-input"
            />
          </div>

          <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
            <div style={{ flex: 1 }}>
              <label className="w98-label">Marca:</label>
              <input
                type="text"
                value={marca}
                onChange={(e) => setMarca(e.target.value)}
                placeholder="Ej. MAHLE"
                className="w98-input"
              />
            </div>
            <div style={{ flex: 1 }}>
              <label className="w98-label">Ubicación:</label>
              <input
                type="text"
                value={ubicacion}
                onChange={(e) => setUbicacion(e.target.value)}
                placeholder="Ej. EST-A2"
                className="w98-input"
              />
            </div>
          </div>

          <div style={{ marginBottom: '8px' }}>
            <label className="w98-label">Detalle del Repuesto *:</label>
            <input
              type="text"
              value={detalle}
              onChange={(e) => setDetalle(e.target.value)}
              required
              autoFocus
              className="w98-input"
            />
          </div>

          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            <div style={{ flex: 1 }}>
              <label className="w98-label">Stock Mínimo:</label>
              <input
                type="number"
                min="0"
                value={stockMinimo}
                onChange={(e) => setStockMinimo(e.target.value)}
                className="w98-input"
              />
            </div>
            <div style={{ flex: 1 }}>
              <label className="w98-label">
                {modo === 'INGRESO' ? 'Stock Inicial:' : 'Cantidad Salida:'}
              </label>
              <input type="text" disabled value={cantidadInicial} className="w98-input" />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" onClick={onClose} className="w98-btn">
              Cancelar
            </button>
            <button type="submit" disabled={guardando} className="w98-btn">
              {guardando ? 'Guardando...' : 'Guardar y Aplicar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}