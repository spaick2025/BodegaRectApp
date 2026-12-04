// src/components/VistaConsultaStock.jsx
import { useEffect, useMemo, useRef, useState } from 'react';
import api from '../services/api';

const STOPWORDS_RESALTADO = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas',
  'y', 'o', 'en', 'con', 'por', 'para', 'a', 'al',
]);

const thStyle = {
  padding: '6px 8px',
  borderBottom: '1px solid #808080',
  borderRight: '1px solid #808080',
  userSelect: 'none',
};

const tdStyle = {
  padding: '5px 8px',
};

function escaparRegex(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function TextoResaltado({ texto, terminos }) {
  const valor = texto ? String(texto) : '-';
  if (valor === '-' || !terminos || terminos.length === 0) {
    return valor;
  }

  const patron = new RegExp(`(${terminos.map(escaparRegex).join('|')})`, 'gi');
  const partes = valor.split(patron);

  return partes.map((parte, idx) => {
    const coincide = terminos.some(
      (t) => t.toLowerCase() === parte.toLowerCase()
    );
    return coincide ? (
      <mark
        key={idx}
        style={{
          backgroundColor: '#ffff99',
          color: '#000000',
          padding: '0 1px',
        }}
      >
        {parte}
      </mark>
    ) : (
      parte
    );
  });
}

export default function VistaConsultaStock({ refreshTrigger = 0 }) {
  const [busqueda, setBusqueda] = useState('');
  const [ubicacionFiltro, setUbicacionFiltro] = useState('');
  const [soloBajoStock, setSoloBajoStock] = useState(false);

  const [ubicaciones, setUbicaciones] = useState([]);
  const [productos, setProductos] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [paginaActual, setPaginaActual] = useState(1);
  const [tieneSiguiente, setTieneSiguiente] = useState(false);
  const [tieneAnterior, setTieneAnterior] = useState(false);

  const [ordenCampo, setOrdenCampo] = useState('detalle');
  const [ordenAsc, setOrdenAsc] = useState(true);
  const [codigoCopiado, setCodigoCopiado] = useState('');

  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);

  const inputBusquedaRef = useRef(null);
  const abortControllerRef = useRef(null);

  const terminosResaltado = useMemo(() => {
    const limpios = busqueda
      .trim()
      .split(/\s+/)
      .map((p) => p.replace(/^[^\w]+|[^\w]+$/g, '').trim())
      .filter(Boolean);

    const utiles = limpios.filter(
      (p) => !STOPWORDS_RESALTADO.has(p.toLowerCase())
    );
    return utiles.length > 0 ? utiles : limpios;
  }, [busqueda]);

  const cargarUbicaciones = async () => {
    try {
      const res = await api.get('productos/ubicaciones/');
      if (Array.isArray(res.data?.ubicaciones)) {
        setUbicaciones(res.data.ubicaciones);
        return;
      }
    } catch (err) {
      console.warn('Fallo en productos/ubicaciones/, usando respaldo:', err);
    }

    try {
      const resFallback = await api.get('productos/', {
        params: { page_size: 2000 },
      });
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
    } catch (errFallback) {
      console.error('Error cargando ubicaciones de respaldo:', errFallback);
    }
  };

  useEffect(() => {
    cargarUbicaciones();
  }, [refreshTrigger]);

  const consultarStock = async (overrides = {}) => {
    const textoActual =
      overrides.busqueda !== undefined ? overrides.busqueda : busqueda;
    const ubicacionActual =
      overrides.ubicacionFiltro !== undefined
        ? overrides.ubicacionFiltro
        : ubicacionFiltro;
    const bajoStockActual =
      overrides.soloBajoStock !== undefined
        ? overrides.soloBajoStock
        : soloBajoStock;
    const paginaObjetivo =
      overrides.pagina !== undefined ? overrides.pagina : paginaActual;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setCargando(true);
    setError(null);

    try {
      const params = {
        page_size: 100,
        page: paginaObjetivo,
      };
      if (String(textoActual).trim()) {
        params.q = String(textoActual).trim();
      }
      if (String(ubicacionActual).trim()) {
        params.ubicacion = String(ubicacionActual).trim();
      }
      if (bajoStockActual) {
        params.bajo_stock = 'true';
      }

      const res = await api.get('productos/', {
        params,
        signal: controller.signal,
      });

      const esPaginado = !Array.isArray(res.data) && Array.isArray(res.data?.results);
      const lista = esPaginado
        ? res.data.results
        : Array.isArray(res.data)
          ? res.data
          : [];

      setProductos(lista);
      setTotalCount(
        typeof res.data?.count === 'number' ? res.data.count : lista.length
      );
      setTieneSiguiente(Boolean(esPaginado && res.data?.next));
      setTieneAnterior(Boolean(esPaginado && res.data?.previous));
      setPaginaActual(paginaObjetivo);
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') {
        return;
      }
      console.error('Error consultando stock:', err);
      setProductos([]);
      setTotalCount(0);
      setTieneSiguiente(false);
      setTieneAnterior(false);
      setError(
        err.response?.data?.error ||
          err.response?.data?.detail ||
          'No se pudo consultar el stock en el servidor.'
      );
    } finally {
      if (!controller.signal.aborted) {
        setCargando(false);
      }
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      consultarStock({ pagina: 1 });
    }, 250);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busqueda, soloBajoStock, ubicacionFiltro, refreshTrigger]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const handleBuscarSubmit = (e) => {
    e.preventDefault();
    consultarStock({ pagina: 1 });
  };

  const handleLimpiar = () => {
    setBusqueda('');
    setUbicacionFiltro('');
    setSoloBajoStock(false);
    setPaginaActual(1);
    consultarStock({
      busqueda: '',
      ubicacionFiltro: '',
      soloBajoStock: false,
      pagina: 1,
    });
    if (inputBusquedaRef.current) {
      inputBusquedaRef.current.focus();
    }
  };

  const handleKeyDownBusqueda = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (busqueda) {
        setBusqueda('');
      }
    }
  };

  const handleCopiarCodigo = async (codigo) => {
    if (!codigo) return;
    try {
      await navigator.clipboard.writeText(String(codigo));
      setCodigoCopiado(String(codigo));
      setTimeout(() => {
        setCodigoCopiado((prev) => (prev === String(codigo) ? '' : prev));
      }, 1400);
    } catch (err) {
      console.warn('No se pudo copiar al portapapeles:', err);
    }
  };

  const handleOrdenar = (campo) => {
    if (ordenCampo === campo) {
      setOrdenAsc((prev) => !prev);
    } else {
      setOrdenCampo(campo);
      setOrdenAsc(true);
    }
  };

  const productosOrdenados = useMemo(() => {
    const copia = [...productos];
    copia.sort((a, b) => {
      let valA;
      let valB;

      if (ordenCampo === 'stock_actual' || ordenCampo === 'stock_minimo') {
        valA = Number(a[ordenCampo]) || 0;
        valB = Number(b[ordenCampo]) || 0;
        return ordenAsc ? valA - valB : valB - valA;
      }

      valA = String(a[ordenCampo] || '').toUpperCase();
      valB = String(b[ordenCampo] || '').toUpperCase();
      const cmp = valA.localeCompare(valB, 'es', { numeric: true });
      return ordenAsc ? cmp : -cmp;
    });
    return copia;
  }, [productos, ordenCampo, ordenAsc]);

  const indicadorOrden = (campo) => {
    if (ordenCampo !== campo) return '';
    return ordenAsc ? ' ▲' : ' ▼';
  };

  const cantidadSinStock = productos.filter(
    (p) => (Number(p.stock_actual) || 0) <= 0
  ).length;

  const cantidadBajoMinimo = productos.filter((p) => {
    const actual = Number(p.stock_actual) || 0;
    const minimo = Number(p.stock_minimo) || 0;
    return actual > 0 && actual <= minimo;
  }).length;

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
              Buscar por código, código de barras, marca o detalle (ESC limpia):
            </label>
            <input
              ref={inputBusquedaRef}
              type="text"
              autoFocus
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              onKeyDown={handleKeyDownBusqueda}
              placeholder="Ej. anillos hyundai d4bh, bomba, 001211057K..."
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
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={soloBajoStock}
              onChange={(e) => setSoloBajoStock(e.target.checked)}
            />
            Mostrar solo repuestos con stock bajo o igual al mínimo
          </label>

          <div>
            Mostrando: <strong>{productos.length}</strong> de{' '}
            <strong>{totalCount}</strong> · Sin stock:{' '}
            <strong style={{ color: '#800000' }}>{cantidadSinStock}</strong> ·
            Bajo mínimo:{' '}
            <strong style={{ color: '#994d00' }}>{cantidadBajoMinimo}</strong>
          </div>
        </div>

        {error && (
          <div className="w98-status-err" style={{ marginBottom: '10px' }}>
            {error}
          </div>
        )}

        <div
          className="w98-inset"
          style={{
            backgroundColor: '#ffffff',
            maxHeight: '360px',
            overflowY: 'auto',
          }}
        >
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '12px',
            }}
          >
            <thead>
              <tr style={{ backgroundColor: '#c0c0c0', textAlign: 'left' }}>
                <th
                  style={{ ...thStyle, cursor: 'pointer' }}
                  onClick={() => handleOrdenar('codigo')}
                  title="Ordenar por código"
                >
                  Código{indicadorOrden('codigo')}
                </th>
                <th style={thStyle}>Cód. Barras</th>
                <th
                  style={{ ...thStyle, cursor: 'pointer' }}
                  onClick={() => handleOrdenar('ubicacion')}
                  title="Ordenar por ubicación"
                >
                  Ubicación{indicadorOrden('ubicacion')}
                </th>
                <th
                  style={{ ...thStyle, cursor: 'pointer' }}
                  onClick={() => handleOrdenar('marca')}
                  title="Ordenar por marca"
                >
                  Marca{indicadorOrden('marca')}
                </th>
                <th
                  style={{ ...thStyle, cursor: 'pointer' }}
                  onClick={() => handleOrdenar('detalle')}
                  title="Ordenar por detalle"
                >
                  Detalle{indicadorOrden('detalle')}
                </th>
                <th
                  style={{ ...thStyle, textAlign: 'right', cursor: 'pointer' }}
                  onClick={() => handleOrdenar('stock_actual')}
                  title="Ordenar por stock actual"
                >
                  Stock{indicadorOrden('stock_actual')}
                </th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Mínimo</th>
                <th style={thStyle}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <tr>
                  <td
                    colSpan="8"
                    style={{ padding: '16px', textAlign: 'center' }}
                  >
                    Consultando inventario...
                  </td>
                </tr>
              ) : productosOrdenados.length === 0 ? (
                <tr>
                  <td
                    colSpan="8"
                    style={{ padding: '16px', textAlign: 'center' }}
                  >
                    No se encontraron repuestos con los criterios seleccionados.
                  </td>
                </tr>
              ) : (
                productosOrdenados.map((prod) => {
                  const stockActual = Number(prod.stock_actual) || 0;
                  const stockMinimo = Number(prod.stock_minimo) || 0;
                  const sinStock = stockActual <= 0;
                  const bajoMinimo = !sinStock && stockActual <= stockMinimo;

                  const filaBg = sinStock
                    ? '#ffe6e6'
                    : bajoMinimo
                      ? '#fff6e5'
                      : '#ffffff';

                  const textoEstado = sinStock
                    ? 'SIN STOCK'
                    : bajoMinimo
                      ? 'BAJO MÍNIMO'
                      : 'OK';

                  const colorEstado = sinStock
                    ? '#800000'
                    : bajoMinimo
                      ? '#994d00'
                      : '#006400';

                  return (
                    <tr
                      key={prod.id}
                      style={{
                        borderBottom: '1px solid #d4d0c8',
                        backgroundColor: filaBg,
                      }}
                    >
                      <td style={{ ...tdStyle, fontFamily: 'monospace' }}>
                        <span
                          onClick={() => handleCopiarCodigo(prod.codigo)}
                          title="Clic para copiar código"
                          style={{
                            cursor: 'pointer',
                            textDecoration: 'underline dotted',
                          }}
                        >
                          <strong>
                            <TextoResaltado
                              texto={prod.codigo}
                              terminos={terminosResaltado}
                            />
                          </strong>
                        </span>
                        {codigoCopiado === String(prod.codigo) && (
                          <span
                            style={{
                              marginLeft: '6px',
                              fontSize: '10px',
                              backgroundColor: '#000080',
                              color: '#ffffff',
                              padding: '1px 4px',
                            }}
                          >
                            Copiado
                          </span>
                        )}
                      </td>
                      <td style={{ ...tdStyle, fontFamily: 'monospace' }}>
                        <TextoResaltado
                          texto={prod.codigo_barras}
                          terminos={terminosResaltado}
                        />
                      </td>
                      <td style={tdStyle}>
                        <TextoResaltado
                          texto={prod.ubicacion}
                          terminos={terminosResaltado}
                        />
                      </td>
                      <td style={tdStyle}>
                        <TextoResaltado
                          texto={prod.marca}
                          terminos={terminosResaltado}
                        />
                      </td>
                      <td style={tdStyle}>
                        <TextoResaltado
                          texto={prod.detalle}
                          terminos={terminosResaltado}
                        />
                      </td>
                      <td
                        style={{
                          ...tdStyle,
                          textAlign: 'right',
                          fontWeight: 'bold',
                          color: colorEstado,
                        }}
                      >
                        {stockActual}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'right' }}>
                        {stockMinimo}
                      </td>
                      <td
                        style={{
                          ...tdStyle,
                          fontWeight: 'bold',
                          color: colorEstado,
                        }}
                      >
                        {textoEstado}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {(tieneAnterior || tieneSiguiente) && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'center',
              gap: '8px',
              marginTop: '8px',
            }}
          >
            <button
              type="button"
              className="w98-btn"
              disabled={!tieneAnterior || cargando}
              onClick={() => consultarStock({ pagina: paginaActual - 1 })}
            >
              ◀ Anterior
            </button>
            <span style={{ fontSize: '12px' }}>
              Página <strong>{paginaActual}</strong>
            </span>
            <button
              type="button"
              className="w98-btn"
              disabled={!tieneSiguiente || cargando}
              onClick={() => consultarStock({ pagina: paginaActual + 1 })}
            >
              Siguiente ▶
            </button>
          </div>
        )}
      </div>
    </section>
  );
}