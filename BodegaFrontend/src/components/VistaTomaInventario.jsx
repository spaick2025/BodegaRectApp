// src/components/VistaTomaInventario.jsx
import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import api from '../services/api';

const ENCABEZADOS_IGNORAR = new Set([
  'CODIGO',
  'CÓDIGO',
  'CODE',
  'SKU',
  'BARCODE',
  'SERIE',
  'CANTIDAD',
  'FISICO',
  'FÍSICO',
]);

const OPCIONES_TOMA = [
  {
    id: 'carga',
    titulo: 'Carga de archivo',
    descripcion: 'Seleccionar ubicación, subir Excel/CSV con series o cantidades y comparar.',
  },
  {
    id: 'diferencias',
    titulo: 'Verificar diferencias',
    descripcion: 'Revisar repuestos con diferencia, editar conteos o exportar/imprimir reporte.',
  },
  {
    id: 'actualizar',
    titulo: 'Actualizar bodega',
    descripcion: 'Aplicar los conteos verificados al stock real y registrar ajuste en el Kardex.',
  },
];

const estiloTarjetaBoton = {
  textAlign: 'left',
  padding: '10px',
  backgroundColor: '#c0c0c0',
  color: '#000000',
  cursor: 'pointer',
  borderTop: '2px solid #ffffff',
  borderLeft: '2px solid #ffffff',
  borderRight: '2px solid #0a0a0a',
  borderBottom: '2px solid #0a0a0a',
  boxShadow: 'inset -1px -1px 0 #808080',
  fontFamily: 'inherit',
};

const thStyle = {
  padding: '6px 8px',
  borderBottom: '1px solid #808080',
  borderRight: '1px solid #808080',
};

const tdStyle = {
  padding: '5px 8px',
};

const normalizarCodigoExcel = (raw) => {
  const limpio = String(raw ?? '').trim().toUpperCase();
  if (!limpio) return '';
  if (/^\d{7,8}$/.test(limpio)) {
    return limpio.padStart(9, '0');
  }
  return limpio;
};

export default function VistaTomaInventario({ onInventarioActualizado }) {
  const [pasoActivo, setPasoActivo] = useState('menu');

  const [ubicaciones, setUbicaciones] = useState([]);
  const [ubicacion, setUbicacion] = useState('');
  const [tituloToma, setTituloToma] = useState('');

  const [archivo, setArchivo] = useState(null);
  const [tomaActual, setTomaActual] = useState(null);
  const [noEncontrados, setNoEncontrados] = useState([]);

  const [soloDiferencias, setSoloDiferencias] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [actualizando, setActualizando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  useEffect(() => {
    api
      .get('productos/ubicaciones/')
      .then((res) => {
        if (Array.isArray(res.data?.ubicaciones)) {
          setUbicaciones(res.data.ubicaciones);
          return;
        }
      })
      .catch(() => {});

    api
      .get('productos/', { params: { page_size: 2000 } })
      .then((res) => {
        const lista = Array.isArray(res.data) ? res.data : res.data?.results || [];
        const setUb = new Set();
        lista.forEach((p) => {
          if (p.ubicacion && String(p.ubicacion).trim()) {
            setUb.add(String(p.ubicacion).trim().toUpperCase());
          }
        });
        if (setUb.size > 0) {
          setUbicaciones((prev) => Array.from(new Set([...prev, ...setUb])).sort());
        }
      })
      .catch(() => {});
  }, []);

  const extraerConteosDesdeArchivo = async (file) => {
    const buffer = await file.arrayBuffer();
    const libro = XLSX.read(buffer, { type: 'array' });
    const primeraHoja = libro.SheetNames[0];
    const hoja = libro.Sheets[primeraHoja];
    const filas = XLSX.utils.sheet_to_json(hoja, { header: 1, defval: '' });

    const mapa = new Map();

    for (const fila of filas) {
      if (!Array.isArray(fila) || fila.length === 0) continue;
      const raw = String(fila[0] ?? '').trim().toUpperCase();
      if (!raw || ENCABEZADOS_IGNORAR.has(raw)) continue;

      const codigoNormalizado = normalizarCodigoExcel(raw);
      if (!codigoNormalizado) continue;

      let cantidad = 1;
      if (fila.length > 1 && String(fila[1] ?? '').trim() !== '') {
        const parsed = Number(String(fila[1]).trim().replace(',', '.'));
        if (!Number.isNaN(parsed) && parsed >= 0) {
          cantidad = Math.floor(parsed);
        }
      }

      mapa.set(codigoNormalizado, (mapa.get(codigoNormalizado) || 0) + cantidad);
    }

    return Array.from(mapa.entries()).map(([codigo, stock_fisico]) => ({
      codigo,
      stock_fisico,
    }));
  };

  const enviarConteoConVariantes = async (tomaId, codigo, stockFisico) => {
    const candidatos = Array.from(
      new Set([
        codigo,
        codigo.replace(/^0+/, ''),
        /^\d+$/.test(codigo) ? codigo.padStart(9, '0') : codigo,
      ])
    ).filter(Boolean);

    let ultimoError = null;
    for (const cand of candidatos) {
      try {
        return await api.post(`tomas/${tomaId}/registrar_conteo/`, {
          codigo: cand,
          stock_fisico: stockFisico,
        });
      } catch (err) {
        if (err.response?.status === 404) {
          ultimoError = err;
          continue;
        }
        throw err;
      }
    }
    throw ultimoError;
  };

  const handleCargarArchivo = async (e) => {
    e.preventDefault();
    if (!archivo) {
      setMensaje({ tipo: 'error', texto: 'Seleccione un archivo Excel (.xlsx, .xlsm) o CSV.' });
      return;
    }

    setProcesando(true);
    setMensaje(null);
    setNoEncontrados([]);

    try {
      const conteos = await extraerConteosDesdeArchivo(archivo);
      if (conteos.length === 0) {
        setMensaje({ tipo: 'error', texto: 'El archivo no contiene códigos válidos.' });
        setProcesando(false);
        return;
      }

      let toma = tomaActual;
      if (!toma || toma.estado === 'CERRADA') {
        const tituloFinal =
          tituloToma.trim() ||
          (ubicacion
            ? `Toma ${ubicacion} - ${archivo.name}`
            : `Toma - ${archivo.name}`);

        const resCrear = await api.post('tomas/', {
          titulo: tituloFinal,
        });
        toma = resCrear.data;
      }

      const faltantes = [];
      let tomaActualizada = toma;

      for (const item of conteos) {
        try {
          const resConteo = await enviarConteoConVariantes(
            toma.id,
            item.codigo,
            item.stock_fisico
          );
          tomaActualizada = resConteo.data;
        } catch (err) {
          if (err.response?.status === 404) {
            faltantes.push(item);
          } else {
            throw err;
          }
        }
      }

      setTomaActual(tomaActualizada);
      setNoEncontrados(faltantes);

      const detalles = tomaActualizada.detalles || [];
      const difs = detalles.filter((d) => Number(d.diferencia) !== 0).length;

      setMensaje({
        tipo: 'ok',
        texto: `Toma #${tomaActualizada.id} cargada: ${detalles.length} repuesto(s) comparados, ${difs} con diferencia.`,
      });
      setPasoActivo('diferencias');
    } catch (err) {
      const texto =
        err.response?.data?.error ||
        err.response?.data?.detail ||
        'Error al procesar el archivo de conteo.';
      setMensaje({ tipo: 'error', texto });
    } finally {
      setProcesando(false);
    }
  };

  const handleEditarFisico = async (detalle, nuevoValor) => {
    if (!tomaActual || tomaActual.estado === 'CERRADA') return;
    const valor = Math.max(0, Number(nuevoValor) || 0);
    const codigo = detalle.producto_codigo || detalle.codigo || detalle.producto?.codigo;
    if (!codigo) return;

    try {
      const res = await enviarConteoConVariantes(tomaActual.id, codigo, valor);
      setTomaActual(res.data);
    } catch (err) {
      setMensaje({
        tipo: 'error',
        texto: err.response?.data?.error || 'No se pudo actualizar el conteo físico.',
      });
    }
  };

  const handleActualizarBodega = async () => {
    if (!tomaActual || tomaActual.estado === 'CERRADA') return;

    const ok = window.confirm(
      '¿Actualizar la bodega y cerrar esta toma con los datos verificados?'
    );
    if (!ok) return;

    setActualizando(true);
    setMensaje(null);

    try {
      const res = await api.post(`tomas/${tomaActual.id}/cerrar/`);
      setTomaActual(res.data);
      setMensaje({
        tipo: 'ok',
        texto: `Bodega actualizada con Toma #${res.data.id}. Ajustes registrados en el Kardex.`,
      });
      onInventarioActualizado?.();
    } catch (err) {
      const texto =
        err.response?.data?.error ||
        err.response?.data?.detail ||
        'Error al actualizar la bodega.';
      setMensaje({ tipo: 'error', texto });
    } finally {
      setActualizando(false);
    }
  };

  const handleReiniciarToma = () => {
    setTomaActual(null);
    setArchivo(null);
    setTituloToma('');
    setNoEncontrados([]);
    setMensaje(null);
    setPasoActivo('carga');
  };

  const detallesRaw = tomaActual?.detalles || [];

  const obtenerFilasDiferencias = () => {
    return detallesRaw
      .filter((det) => {
        const ub = (det.producto_ubicacion || det.ubicacion || det.producto?.ubicacion || '')
          .toString()
          .toUpperCase();
        if (ubicacion && ub !== ubicacion) return false;
        return Number(det.diferencia) !== 0;
      })
      .map((det) => {
        const diff = Number(det.diferencia) || 0;
        return {
          Codigo: det.producto_codigo || det.codigo || det.producto?.codigo || '-',
          Ubicacion: det.producto_ubicacion || det.ubicacion || det.producto?.ubicacion || '-',
          Marca: det.producto_marca || det.marca || det.producto?.marca || '-',
          Detalle: det.producto_detalle || det.detalle || det.producto?.detalle || '-',
          Stock_Sistema: Number(det.stock_sistema) || 0,
          Conteo_Fisico: Number(det.stock_fisico) || 0,
          Diferencia: diff,
        };
      });
  };

  const handleExportarXLS = () => {
    const filas = obtenerFilasDiferencias();
    if (filas.length === 0) {
      setMensaje({ tipo: 'error', texto: 'No hay diferencias para exportar a XLS.' });
      return;
    }

    const hoja = XLSX.utils.json_to_sheet(filas);
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, 'Diferencias');
    XLSX.writeFile(libro, `diferencias_toma_${tomaActual?.id || 'bodega'}.xlsx`);
  };

  const abrirVistaReporte = (modoTitulo) => {
    const filas = obtenerFilasDiferencias();
    if (filas.length === 0) {
      setMensaje({ tipo: 'error', texto: 'No hay diferencias para generar el reporte.' });
      return;
    }

    const ventana = window.open('', '_blank', 'width=900,height=650');
    if (!ventana) {
      setMensaje({
        tipo: 'error',
        texto: 'Permita las ventanas emergentes para imprimir o guardar en PDF.',
      });
      return;
    }

    const filasHtml = filas
      .map(
        (f) => `
        <tr>
          <td>${f.Codigo}</td>
          <td>${f.Ubicacion}</td>
          <td>${f.Marca}</td>
          <td>${f.Detalle}</td>
          <td style="text-align:right">${f.Stock_Sistema}</td>
          <td style="text-align:right">${f.Conteo_Fisico}</td>
          <td style="text-align:right;font-weight:bold;color:${
            f.Diferencia > 0 ? '#006400' : '#800000'
          }">${f.Diferencia > 0 ? `+${f.Diferencia}` : f.Diferencia}</td>
        </tr>`
      )
      .join('');

    ventana.document.write(`
      <!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8" />
        <title>${modoTitulo} - Toma #${tomaActual?.id || ''}</title>
        <style>
          body { font-family: Arial, sans-serif; font-size: 12px; margin: 24px; color: #000; }
          h2 { margin: 0 0 4px 0; }
          p { margin: 0 0 14px 0; color: #444; }
          table { width: 100%; border-collapse: collapse; }
          th, td { border: 1px solid #666; padding: 6px 8px; }
          th { background: #e6e6e6; text-align: left; }
          @media print { .no-print { display: none; } }
        </style>
      </head>
      <body>
        <div class="no-print" style="margin-bottom:12px;">
          <button onclick="window.print()">Imprimir / Guardar como PDF</button>
        </div>
        <h2>Bodega Rectificadora Motores Rengo — Diferencias de Toma #${tomaActual?.id || ''}</h2>
        <p>Ubicación: <strong>${ubicacion || 'Todas'}</strong> · Fecha: ${new Date().toLocaleString('es-CL')}</p>
        <table>
          <thead>
            <tr>
              <th>Código</th>
              <th>Ubicación</th>
              <th>Marca</th>
              <th>Detalle</th>
              <th style="text-align:right">Sistema</th>
              <th style="text-align:right">Físico</th>
              <th style="text-align:right">Diferencia</th>
            </tr>
          </thead>
          <tbody>${filasHtml}</tbody>
        </table>
      </body>
      </html>
    `);
    ventana.document.close();
    ventana.focus();
    setTimeout(() => ventana.print(), 250);
  };

  const detallesFiltrados = detallesRaw.filter((d) => {
    const ub = (d.producto_ubicacion || d.ubicacion || d.producto?.ubicacion || '')
      .toString()
      .toUpperCase();
    if (ubicacion && ub !== ubicacion) return false;
    if (soloDiferencias && Number(d.diferencia) === 0) return false;
    return true;
  });

  const totalDiferencias = detallesRaw.filter((d) => Number(d.diferencia) !== 0).length;

  return (
    <div>
      {mensaje && (
        <div
          className={mensaje.tipo === 'ok' ? 'w98-status-ok' : 'w98-status-err'}
          style={{ marginBottom: '12px' }}
        >
          {mensaje.texto}
        </div>
      )}

      {pasoActivo === 'menu' && (
        <section className="w98-window">
          <div className="w98-titlebar">
            <span>
              Toma de Inventario
              {tomaActual ? ` — Toma #${tomaActual.id} (${tomaActual.estado})` : ''}
            </span>
            {tomaActual && (
              <button
                type="button"
                onClick={handleReiniciarToma}
                className="w98-btn"
                style={{ padding: '0 7px', fontSize: '11px' }}
              >
                Nueva Toma
              </button>
            )}
          </div>

          <div className="w98-window-body">
            <p style={{ marginTop: 0, marginBottom: '12px' }}>
              Seleccione una opción de toma de inventario
              {tomaActual
                ? ` (${detallesRaw.length} leídos · ${totalDiferencias} con diferencia):`
                : ':'}
            </p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
                gap: '10px',
              }}
            >
              {OPCIONES_TOMA.map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => setPasoActivo(op.id)}
                  style={estiloTarjetaBoton}
                >
                  <div style={{ fontWeight: 'bold', fontSize: '13px', marginBottom: '4px' }}>
                    ▶ {op.titulo}
                  </div>
                  <div style={{ fontSize: '12px', color: '#222222' }}>{op.descripcion}</div>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {pasoActivo === 'carga' && (
        <section className="w98-window">
          <div className="w98-titlebar">
            <span>1. Carga de Archivo (Toma por Ubicación)</span>
            <button
              type="button"
              onClick={() => setPasoActivo('menu')}
              className="w98-btn"
              style={{ padding: '0 7px', fontSize: '11px' }}
            >
              ◀ Opciones de Toma
            </button>
          </div>

          <form onSubmit={handleCargarArchivo} className="w98-window-body">
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
              <div style={{ flex: 1, minWidth: '190px' }}>
                <label className="w98-label">Ubicación:</label>
                <select
                  value={ubicacion}
                  onChange={(e) => setUbicacion(e.target.value)}
                  className="w98-input"
                >
                  <option value="">-- Todas las ubicaciones --</option>
                  {ubicaciones.map((ub) => (
                    <option key={ub} value={ub}>
                      {ub}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ flex: 1, minWidth: '210px' }}>
                <label className="w98-label">Título / Observación:</label>
                <input
                  type="text"
                  value={tituloToma}
                  onChange={(e) => setTituloToma(e.target.value)}
                  placeholder="Ej. Conteo Estante A - Diciembre"
                  className="w98-input"
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div style={{ flex: 1, minWidth: '220px' }}>
                <label className="w98-label">Archivo Excel / CSV (.xlsx, .xlsm, .csv):</label>
                <input
                  type="file"
                  accept=".xlsx,.xlsm,.csv"
                  onChange={(e) => setArchivo(e.target.files?.[0] || null)}
                  className="w98-input"
                />
              </div>

              <button type="submit" disabled={procesando} className="w98-btn">
                {procesando ? 'Cargando...' : 'Cargar y Comparar'}
              </button>
            </div>
          </form>
        </section>
      )}

      {pasoActivo === 'diferencias' && (
        <section className="w98-window">
          <div className="w98-titlebar">
            <span>
              2. Verificar Diferencias
              {tomaActual ? ` — Toma #${tomaActual.id} (${tomaActual.estado})` : ''}
            </span>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => abrirVistaReporte('Impresión Diferencias')}
                className="w98-btn"
                style={{ padding: '0 7px', fontSize: '11px' }}
              >
                Imprimir
              </button>
              <button
                type="button"
                onClick={handleExportarXLS}
                className="w98-btn"
                style={{ padding: '0 7px', fontSize: '11px' }}
              >
                XLS
              </button>
              <button
                type="button"
                onClick={() => abrirVistaReporte('PDF Diferencias')}
                className="w98-btn"
                style={{ padding: '0 7px', fontSize: '11px' }}
              >
                PDF
              </button>
              {tomaActual && tomaActual.estado !== 'CERRADA' && (
                <button
                  type="button"
                  onClick={() => setPasoActivo('actualizar')}
                  className="w98-btn"
                  style={{ padding: '0 7px', fontSize: '11px' }}
                >
                  Actualizar Bodega ▶
                </button>
              )}
              <button
                type="button"
                onClick={() => setPasoActivo('menu')}
                className="w98-btn"
                style={{ padding: '0 7px', fontSize: '11px' }}
              >
                ◀ Opciones de Toma
              </button>
            </div>
          </div>

          <div className="w98-window-body">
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
              <div>
                Leídos: <strong>{detallesRaw.length}</strong> · Con diferencia:{' '}
                <strong style={{ color: '#800000' }}>{totalDiferencias}</strong>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={soloDiferencias}
                  onChange={(e) => setSoloDiferencias(e.target.checked)}
                />
                Mostrar solo productos con diferencia
              </label>
            </div>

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
                    <th style={{ ...thStyle, textAlign: 'right' }}>Sistema</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Físico</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Diferencia</th>
                  </tr>
                </thead>
                <tbody>
                  {!tomaActual ? (
                    <tr>
                      <td colSpan="7" style={{ padding: '14px', textAlign: 'center', color: '#444' }}>
                        Aún no se ha cargado un archivo de toma. Use la opción "Carga de archivo".
                      </td>
                    </tr>
                  ) : detallesFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan="7" style={{ padding: '14px', textAlign: 'center' }}>
                        No hay productos con diferencia para mostrar.
                      </td>
                    </tr>
                  ) : (
                    detallesFiltrados.map((det) => {
                      const codigo =
                        det.producto_codigo || det.codigo || det.producto?.codigo || '-';
                      const ub =
                        det.producto_ubicacion || det.ubicacion || det.producto?.ubicacion || '-';
                      const marca =
                        det.producto_marca || det.marca || det.producto?.marca || '-';
                      const detalleTexto =
                        det.producto_detalle || det.detalle || det.producto?.detalle || '-';
                      const diff = Number(det.diferencia) || 0;
                      const colorDiff =
                        diff > 0 ? '#006400' : diff < 0 ? '#800000' : '#000000';

                      return (
                        <tr key={det.id} style={{ borderBottom: '1px solid #d4d0c8' }}>
                          <td style={{ ...tdStyle, fontFamily: 'monospace' }}>
                            <strong>{codigo}</strong>
                          </td>
                          <td style={tdStyle}>{ub}</td>
                          <td style={tdStyle}>{marca}</td>
                          <td style={tdStyle}>{detalleTexto}</td>
                          <td style={{ ...tdStyle, textAlign: 'right' }}>{det.stock_sistema}</td>
                          <td style={{ ...tdStyle, textAlign: 'right' }}>
                            {tomaActual.estado === 'CERRADA' ? (
                              <strong>{det.stock_fisico}</strong>
                            ) : (
                              <input
                                type="number"
                                min="0"
                                defaultValue={det.stock_fisico}
                                onBlur={(e) => handleEditarFisico(det, e.target.value)}
                                style={{ width: '66px', textAlign: 'right', padding: '2px 4px' }}
                              />
                            )}
                          </td>
                          <td
                            style={{
                              ...tdStyle,
                              textAlign: 'right',
                              fontWeight: 'bold',
                              color: colorDiff,
                            }}
                          >
                            {diff > 0 ? `+${diff}` : diff}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {noEncontrados.length > 0 && (
              <div className="w98-status-err" style={{ marginTop: '10px' }}>
                <strong>Códigos en el archivo no encontrados en BD ({noEncontrados.length}):</strong>{' '}
                {noEncontrados.map((n) => `${n.codigo} (${n.stock_fisico})`).join(', ')}
              </div>
            )}
          </div>
        </section>
      )}

      {pasoActivo === 'actualizar' && (
        <section className="w98-window">
          <div className="w98-titlebar">
            <span>
              3. Actualizar Bodega
              {tomaActual ? ` — Toma #${tomaActual.id} (${tomaActual.estado})` : ''}
            </span>
            <button
              type="button"
              onClick={() => setPasoActivo('menu')}
              className="w98-btn"
              style={{ padding: '0 7px', fontSize: '11px' }}
            >
              ◀ Opciones de Toma
            </button>
          </div>

          <div className="w98-window-body">
            <p style={{ marginTop: 0 }}>
              {!tomaActual
                ? 'Primero debe cargar y comparar un archivo de toma de inventario.'
                : tomaActual.estado === 'CERRADA'
                ? 'Esta toma ya fue contabilizada y el stock de bodega está actualizado.'
                : `Se aplicarán los conteos verificados de la Toma #${tomaActual.id} (${totalDiferencias} repuesto(s) con diferencia) al stock actual de la bodega y quedará registrado en el Kardex.`}
            </p>

            <button
              type="button"
              onClick={handleActualizarBodega}
              disabled={!tomaActual || actualizando || tomaActual.estado === 'CERRADA'}
              className="w98-btn"
              style={{
                padding: '5px 14px',
                backgroundColor:
                  !tomaActual || tomaActual.estado === 'CERRADA' ? '#c0c0c0' : '#008000',
                color: !tomaActual || tomaActual.estado === 'CERRADA' ? '#666666' : '#ffffff',
              }}
            >
              {actualizando
                ? 'Actualizando bodega...'
                : tomaActual?.estado === 'CERRADA'
                ? 'Bodega Actualizada'
                : 'Actualizar Bodega'}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}