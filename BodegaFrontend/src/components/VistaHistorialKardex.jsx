// src/components/VistaHistorialKardex.jsx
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

export default function VistaHistorialKardex({ refreshTrigger = 0 }) {
  const [tipoFiltro, setTipoFiltro] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [movimientos, setMovimientos] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);

  const cargarMovimientos = async () => {
    setCargando(true);
    setError(null);

    try {
      const params = { page_size: 150 };
      if (tipoFiltro) {
        params.tipo = tipoFiltro;
      }

      const res = await api.get('movimientos/', { params });
      const lista = Array.isArray(res.data) ? res.data : res.data?.results || [];
      setMovimientos(lista);
    } catch (err) {
      setError(
        err.response?.data?.error ||
          err.response?.data?.detail ||
          'No se pudo cargar el historial del Kardex.'
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarMovimientos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipoFiltro, refreshTrigger]);

  const filtrados = movimientos.filter((m) => {
    if (tipoFiltro && String(m.tipo || '').toUpperCase() !== tipoFiltro) {
      return false;
    }
    const q = busqueda.trim().toLowerCase();
    if (!q) return true;

    const codigo = String(m.producto_codigo || m.producto?.codigo || '').toLowerCase();
    const detalle = String(m.producto_detalle || m.producto?.detalle || '').toLowerCase();
    const ot = String(m.orden_trabajo || '').toLowerCase();
    const obs = String(m.observacion || '').toLowerCase();
    const usr = String(m.usuario_username || m.usuario?.username || m.usuario || '').toLowerCase();

    return (
      codigo.includes(q) ||
      detalle.includes(q) ||
      ot.includes(q) ||
      obs.includes(q) ||
      usr.includes(q)
    );
  });

  const formatFecha = (iso) => {
    if (!iso) return '-';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString('es-CL');
  };

  return (
    <section className="w98-window">
      <div className="w98-titlebar">
        <span>Historial de Movimientos (Kardex)</span>
        <button
          type="button"
          onClick={cargarMovimientos}
          className="w98-btn"
          style={{ padding: '0 7px', fontSize: '11px' }}
        >
          Actualizar
        </button>
      </div>

      <div className="w98-window-body">
        <div
          style={{
            display: 'flex',
            gap: '10px',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            marginBottom: '10px',
          }}
        >
          <div style={{ flex: 2, minWidth: '220px' }}>
            <label className="w98-label">Buscar por código, detalle, OT, observación o usuario:</label>
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Ej. OT-104, 010140309, admin..."
              className="w98-input"
            />
          </div>

          <div style={{ minWidth: '150px' }}>
            <label className="w98-label">Tipo:</label>
            <select
              value={tipoFiltro}
              onChange={(e) => setTipoFiltro(e.target.value)}
              className="w98-input"
            >
              <option value="">-- Todos --</option>
              <option value="INGRESO">INGRESO</option>
              <option value="SALIDA">SALIDA</option>
              <option value="AJUSTE">AJUSTE</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="w98-status-err" style={{ marginBottom: '10px' }}>
            {error}
          </div>
        )}

        <div
          className="w98-inset"
          style={{ backgroundColor: '#ffffff', maxHeight: '360px', overflowY: 'auto' }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ backgroundColor: '#c0c0c0', textAlign: 'left' }}>
                <th style={thStyle}>Fecha</th>
                <th style={thStyle}>Tipo</th>
                <th style={thStyle}>Código</th>
                <th style={thStyle}>Detalle</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Cant.</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Ant.</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Nuevo</th>
                <th style={thStyle}>OT / Observación</th>
                <th style={thStyle}>Usuario</th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr>
                  <td colSpan="9" style={{ padding: '16px', textAlign: 'center' }}>
                    Cargando movimientos...
                  </td>
                </tr>
              ) : filtrados.length === 0 ? (
                <tr>
                  <td colSpan="9" style={{ padding: '16px', textAlign: 'center' }}>
                    No hay movimientos registrados con los filtros actuales.
                  </td>
                </tr>
              ) : (
                filtrados.map((m) => {
                  const tipo = String(m.tipo || '').toUpperCase();
                  const colorTipo =
                    tipo === 'INGRESO'
                      ? '#006400'
                      : tipo === 'SALIDA'
                      ? '#800000'
                      : '#000080';
                  const codigo = m.producto_codigo || m.producto?.codigo || '-';
                  const detalle = m.producto_detalle || m.producto?.detalle || '-';
                  const refTexto = [m.orden_trabajo ? `OT: ${m.orden_trabajo}` : '', m.observacion || '']
                    .filter(Boolean)
                    .join(' · ') || '-';
                  const usuarioTexto =
                    m.usuario_username || m.usuario?.username || m.usuario || '-';

                  return (
                    <tr key={m.id} style={{ borderBottom: '1px solid #d4d0c8' }}>
                      <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                        {formatFecha(m.creado_en || m.fecha)}
                      </td>
                      <td style={{ ...tdStyle, fontWeight: 'bold', color: colorTipo }}>
                        {tipo || '-'}
                      </td>
                      <td style={{ ...tdStyle, fontFamily: 'monospace' }}>
                        <strong>{codigo}</strong>
                      </td>
                      <td style={tdStyle}>{detalle}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 'bold' }}>
                        {m.cantidad}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'right' }}>{m.stock_anterior}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 'bold' }}>
                        {m.stock_nuevo}
                      </td>
                      <td style={tdStyle}>{refTexto}</td>
                      <td style={tdStyle}>{usuarioTexto}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}