// src/components/TablaProductos.jsx
import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';

export default function TablaProductos({ refreshTrigger, onTotalCargado }) {
  const [productos, setProductos] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [soloBajoStock, setSoloBajoStock] = useState(false);
  const [cargando, setCargando] = useState(false);

  const cargarProductos = useCallback(async () => {
    setCargando(true);
    try {
      const params = { page_size: 30 };
      if (busqueda.trim()) params.q = busqueda.trim();
      if (soloBajoStock) params.bajo_stock = 'true';

      const res = await api.get('productos/', { params });
      const lista = Array.isArray(res.data) ? res.data : res.data?.results || [];
      setProductos(lista);
      if (typeof res.data?.count === 'number') {
        onTotalCargado?.(res.data.count);
      }
    } catch (err) {
      console.error('Error cargando productos:', err);
    } finally {
      setCargando(false);
    }
  }, [busqueda, soloBajoStock, onTotalCargado]);

  useEffect(() => {
    const timer = setTimeout(() => {
      cargarProductos();
    }, 200);
    return () => clearTimeout(timer);
  }, [cargarProductos, refreshTrigger]);

  return (
    <section style={styles.card}>
      <div style={styles.toolbar}>
        <input
          type="text"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por código, código de barras, marca, detalle o ubicación..."
          style={styles.searchInput}
        />

        <label style={styles.checkLabel}>
          <input
            type="checkbox"
            checked={soloBajoStock}
            onChange={(e) => setSoloBajoStock(e.target.checked)}
          />
          Solo stock bajo mínimo
        </label>
      </div>

      <div style={styles.tableWrap}>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Código</th>
              <th style={styles.th}>Cód. Barras</th>
              <th style={styles.th}>Marca</th>
              <th style={styles.th}>Detalle</th>
              <th style={styles.th}>Ubicación</th>
              <th style={{ ...styles.th, textAlign: 'right' }}>Stock</th>
              <th style={{ ...styles.th, textAlign: 'right' }}>Mín.</th>
            </tr>
          </thead>
          <tbody>
            {cargando ? (
              <tr>
                <td colSpan="7" style={styles.tdCenter}>
                  Cargando repuestos...
                </td>
              </tr>
            ) : productos.length === 0 ? (
              <tr>
                <td colSpan="7" style={styles.tdCenter}>
                  No se encontraron repuestos con ese filtro.
                </td>
              </tr>
            ) : (
              productos.map((p) => (
                <tr
                  key={p.id}
                  style={{
                    backgroundColor: p.bajo_stock ? '#fef2f2' : 'transparent',
                  }}
                >
                  <td style={styles.tdMono}><strong>{p.codigo}</strong></td>
                  <td style={styles.tdMono}>{p.codigo_barras || '—'}</td>
                  <td style={styles.td}>{p.marca}</td>
                  <td style={styles.td}>{p.detalle}</td>
                  <td style={styles.td}>{p.ubicacion || '—'}</td>
                  <td
                    style={{
                      ...styles.td,
                      textAlign: 'right',
                      fontWeight: 700,
                      color: p.bajo_stock ? '#b91c1c' : '#0f172a',
                    }}
                  >
                    {p.stock_actual}
                  </td>
                  <td style={{ ...styles.td, textAlign: 'right' }}>{p.stock_minimo}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const styles = {
  card: {
    backgroundColor: '#ffffff',
    padding: '20px',
    borderRadius: '10px',
    boxShadow: '0 2px 10px rgba(15, 23, 42, 0.05)',
  },
  toolbar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '12px',
    marginBottom: '14px',
  },
  searchInput: {
    flex: 1,
    minWidth: '240px',
    padding: '10px 12px',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    fontSize: '0.92rem',
  },
  checkLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '0.88rem',
    fontWeight: 600,
    color: '#334155',
    cursor: 'pointer',
  },
  tableWrap: {
    overflowX: 'auto',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '0.88rem',
  },
  th: {
    textAlign: 'left',
    padding: '10px',
    borderBottom: '2px solid #e2e8f0',
    color: '#475569',
    fontWeight: 600,
  },
  td: {
    padding: '9px 10px',
    borderBottom: '1px solid #f1f5f9',
    color: '#1e293b',
  },
  tdMono: {
    padding: '9px 10px',
    borderBottom: '1px solid #f1f5f9',
    fontFamily: 'monospace',
    fontSize: '0.85rem',
  },
  tdCenter: {
    padding: '20px',
    textAlign: 'center',
    color: '#64748b',
  },
};