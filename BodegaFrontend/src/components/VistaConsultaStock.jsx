// src/components/VistaConsultaStock.jsx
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

export default function VistaConsultaStock({ refreshTrigger = 0 }) {
  const [busqueda, setBusqueda] = useState('');
  const [ubicacionFiltro, setUbicacionFiltro] = useState('');
  const [soloBajoStock, setSoloBajoStock] = useState(false);

  const [ubicaciones, setUbicaciones] = useState([]);
  const [productos, setProductos] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);

  const cargarUbicaciones = async () => {
    try {
      const res = await api.get('productos/ubicaciones/');
      if (Array.isArray(res.data?.ubicaciones)) {
        setUbicaciones(res.data.ubicaciones);
        return;
      }
    } catch {
      // Respaldo si el endpoint aún no responde o requiere más registros
    }

    try {
      const resFallback = await api.get('productos/', { params: { page_size: 2000 } });
      const lista = Array.isArray(resFallback.data)
        ? resFallback.data
        : resFallback.data?.results || [];
      const setUb = new Set();
      lista.forEach((p) => {
        if (p.ubicacion && String(p.ubicacion).trim()) {
          setUb.add(String(p.ubicacion).trim().toUpperCase());
        }
      });
      setUbicaciones(Array.from(setUb).sort());
    } catch {
      // No bloquear la consulta de stock si falla la carga del catálogo de ubicaciones
    }
  };

  useEffect(() => {
    cargarUbicaciones();
  }, [refreshTrigger]);

  const consultarStock = async () => {
    setCargando(true);
    setError(null);

    try {
      const params = { page_size: 100 };
      if (busqueda.trim()) {
        params.q = busqueda.trim();
      }
      if (ubicacionFiltro.trim()) {
        params.ubicacion = ubicacionFiltro.trim();
      }
      if (soloBajoStock) {
        params.bajo_stock = 'true';
      }

      const res = await api.get('productos/', { params });
      const lista = Array.isArray(res.data) ? res.data : res.data?.results || [];

      setProductos(lista);
      setTotalCount(typeof res.data?.count === 'number' ? res.data.count : lista.length);
    } catch (err) {
      setError(
        err.response?.data?.error ||
          err.response?.data?.detail ||
          'No se pudo consultar el stock en el servidor.'
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    consultarStock();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soloBajoStock, ubicacionFiltro, refreshTrigger]);

  const handleBuscarSubmit = (e) => {
    e.preventDefault();
    consultarStock();
  };

  const handleLimpiar = () => {
    setBusqueda('');
    setUbicacionFiltro('');
    setSoloBajoStock(false);
  };

  const cantidadBajoMinimo = productos.filter(
    (p) => Number(p.stock_actual) <= Number(p.stock_minimo)
  ).length;

  return (
    <section className="w98-window">
      <div className="w98-titlebar">
        <span>Consulta de Stock en Bodega</span>
        <button
          type="button"
          onClick={handleLimpiar}
          className="w98-btn"
          style={{ padding: '0 7px', fontSize: '11px' }}
        >
          Limpiar Filtros
        </button>
      </div>

      <div className="w98-window-body">
        <form
          onSubmit={handleBuscarSubmit}
          style={{
            display: 'flex',
            gap: '10px',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            marginBottom: '10px',
          }}
        >
          <div style={{ flex: 2, minWidth: '220px' }}>
            <label className="w98-label">
              Buscar por código, código de barras, marca o detalle:
            </label>
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Ej. bomba, piston, 9954588..."
              className="w98-input"
            />
          </div>

          <div style={{ flex: 1, minWidth: '170px' }}>
            <label className="w98-label">Ubicación:</label>
            <select
              value={ubicacionFiltro}
              onChange={(e) => setUbicacionFiltro(e.target.value)}
              className="w98-input"
            >
              <option value="">-- Todas --</option>
              {ubicaciones.map((ub) => (
                <option key={ub} value={ub}>
                  {ub}
                </option>
              ))}
            </select>
          </div>

          <button type="submit" disabled={cargando} className="w98-btn">
            {cargando ? 'Buscando...' : 'Buscar'}
          </button>
        </form>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px',
            marginBottom: '10px',
          }}
        >
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={soloBajoStock}
              onChange={(e) => setSoloBajoStock(e.target.checked)}
            />
            Mostrar solo repuestos con stock bajo o igual al mínimo
          </label>

          <div>
            Mostrando: <strong>{productos.length}</strong> (Total coincidencia:{' '}
            <strong>{totalCount}</strong>) · Bajo mínimo:{' '}
            <strong style={{ color: '#800000' }}>{cantidadBajoMinimo}</strong>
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
                <th style={thStyle}>Código</th>
                <th style={thStyle}>Cód. Barras</th>
                <th style={thStyle}>Ubicación</th>
                <th style={thStyle}>Marca</th>
                <th style={thStyle}>Detalle</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Stock</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Mínimo</th>
                <th style={thStyle}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr>
                  <td colSpan="8" style={{ padding: '16px', textAlign: 'center' }}>
                    Consultando inventario...
                  </td>
                </tr>
              ) : productos.length === 0 ? (
                <tr>
                  <td colSpan="8" style={{ padding: '16px', textAlign: 'center' }}>
                    No se encontraron repuestos con los criterios seleccionados.
                  </td>
                </tr>
              ) : (
                productos.map((prod) => {
                  const stockActual = Number(prod.stock_actual) || 0;
                  const stockMinimo = Number(prod.stock_minimo) || 0;
                  const esBajo = stockActual <= stockMinimo;

                  return (
                    <tr
                      key={prod.id}
                      style={{
                        borderBottom: '1px solid #d4d0c8',
                        backgroundColor: esBajo ? '#fff2f2' : '#ffffff',
                      }}
                    >
                      <td style={{ ...tdStyle, fontFamily: 'monospace' }}>
                        <strong>{prod.codigo}</strong>
                      </td>
                      <td style={{ ...tdStyle, fontFamily: 'monospace' }}>
                        {prod.codigo_barras || '-'}
                      </td>
                      <td style={tdStyle}>{prod.ubicacion || '-'}</td>
                      <td style={tdStyle}>{prod.marca || '-'}</td>
                      <td style={tdStyle}>{prod.detalle || '-'}</td>
                      <td
                        style={{
                          ...tdStyle,
                          textAlign: 'right',
                          fontWeight: 'bold',
                          color: esBajo ? '#800000' : '#000000',
                        }}
                      >
                        {stockActual}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'right' }}>{stockMinimo}</td>
                      <td
                        style={{
                          ...tdStyle,
                          fontWeight: 'bold',
                          color: esBajo ? '#800000' : '#006400',
                        }}
                      >
                        {esBajo ? 'BAJO MÍNIMO' : 'OK'}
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
  );
}