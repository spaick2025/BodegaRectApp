// src/components/VistaAnalisisML.jsx
import { useEffect, useState } from 'react';
import api from '../services/api';

const thStyle = {
  padding: '6px 8px',
  borderBottom: '1px solid #808080',
  borderRight: '1px solid #808080',
  whiteSpace: 'nowrap',
};

const tdStyle = {
  padding: '5px 8px',
};

export default function VistaAnalisisML({ onInventarioActualizado }) {
  const [diasVentana, setDiasVentana] = useState(180);
  const [topN, setTopN] = useState(10);
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [generandoPedido, setGenerandoPedido] = useState(false);
  const [mensajeOk, setMensajeOk] = useState(null);
  const [error, setError] = useState(null);

  const cargarAnalisis = async (diasOverride, topOverride) => {
    const diasConsulta = diasOverride !== undefined ? diasOverride : diasVentana;
    const topConsulta = topOverride !== undefined ? topOverride : topN;

    setCargando(true);
    setError(null);

    try {
      const res = await api.get('analisis-ml/', {
        params: { dias: diasConsulta, top: topConsulta },
      });
      setDatos(res.data || null);
    } catch (err) {
      console.error('Error cargando análisis ML:', err);
      setDatos(null);
      setError(
        err.response?.data?.error ||
          err.response?.data?.detail ||
          'No se pudo cargar el análisis de Machine Learning.'
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarAnalisis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diasVentana, topN]);

  const productosCriticos = (datos?.top_productos || []).filter(
    (p) => p.alerta_ml === 'SIN STOCK' || p.alerta_ml === 'CRÍTICO (<= 7d)'
  );

  const handleGenerarPedidoCriticos = async () => {
    if (productosCriticos.length === 0) return;

    setGenerandoPedido(true);
    setError(null);
    setMensajeOk(null);

    try {
      const ids = productosCriticos.map((p) => p.producto_id);
      const res = await api.post('pedidos-faltantes/generar_desde_ml/', {
        producto_ids: ids,
        observacion: `Reposición crítica ML (${diasVentana}d)`,
      });
      const agregados = res.data?.items_agregados ?? ids.length;
      const pedidoId = res.data?.pedido?.id;
      setMensajeOk(
        `Pedido borrador${pedidoId ? ` #${pedidoId}` : ''} creado con ${agregados} repuesto(s) crítico(s) de alta rotación.`
      );
      if (typeof onInventarioActualizado === 'function') {
        onInventarioActualizado();
      }
    } catch (err) {
      console.error('Error generando pedido desde ML:', err);
      setError(
        err.response?.data?.error ||
          err.response?.data?.detail ||
          'No se pudo generar el pedido sugerido desde ML.'
      );
    } finally {
      setGenerandoPedido(false);
    }
  };

  const handleExportarCsv = () => {
    const lista = datos?.top_productos || [];
    if (lista.length === 0) return;

    try {
      const encabezados = [
        'Codigo',
        'Marca',
        'Detalle',
        'Unidades_Salidas',
        'Veces_Retirado',
        'Promedio_Semanal',
        'Est_Prox_Semana_ML',
        'Stock_Actual',
        'Cobertura_Estimada_Dias',
        'Estado_ML',
      ];
      const filas = lista.map((p) =>
        [
          p.codigo,
          p.marca,
          p.detalle,
          p.unidades_salidas,
          p.veces_retirado,
          p.promedio_semanal,
          p.demanda_estimada_prox_semana,
          p.stock_actual,
          p.dias_cobertura_estimados ?? '',
          p.alerta_ml,
        ]
          .map((val) => `"${String(val ?? '').replace(/"/g, '""')}"`)
          .join(';')
      );

      const csvContent = '\uFEFF' + [encabezados.join(';'), ...filas].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `analisis_ml_bodega_${diasVentana}d.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error al exportar CSV ML:', err);
      setError('No se pudo generar el archivo CSV.');
    }
  };

  const maxUnidadesDia = Math.max(
    1,
    ...(datos?.por_dia_semana || []).map((d) => Number(d.unidades) || 0)
  );

  return (
    <section className="w98-window">
      <div className="w98-titlebar">
        <span>Panel Administrador · Análisis IA / Machine Learning</span>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleExportarCsv}
            disabled={!datos?.top_productos?.length}
            className="w98-btn"
            style={{ padding: '0 7px', fontSize: '11px' }}
          >
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={handleGenerarPedidoCriticos}
            disabled={generandoPedido || productosCriticos.length === 0}
            className="w98-btn"
            style={{ padding: '0 7px', fontSize: '11px' }}
            title="Crea un borrador de pedido faltante con los repuestos críticos de mayor rotación"
          >
            {generandoPedido
              ? 'Generando...'
              : `Pedido Críticos ML (${productosCriticos.length})`}
          </button>
          <button
            type="button"
            onClick={() => cargarAnalisis()}
            disabled={cargando}
            className="w98-btn"
            style={{ padding: '0 7px', fontSize: '11px' }}
          >
            {cargando ? 'Calculando...' : 'Recalcular'}
          </button>
        </div>
      </div>

      <div className="w98-window-body">
        <div
          style={{
            display: 'flex',
            gap: '12px',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            marginBottom: '12px',
          }}
        >
          <div>
            <label className="w98-label">Período histórico:</label>
            <select
              value={diasVentana}
              onChange={(e) => setDiasVentana(Number(e.target.value))}
              className="w98-input"
            >
              <option value={30}>Últimos 30 días</option>
              <option value={90}>Últimos 90 días</option>
              <option value={180}>Últimos 180 días (6 meses)</option>
              <option value={365}>Últimos 365 días (1 año)</option>
            </select>
          </div>

          <div>
            <label className="w98-label">Top repuestos:</label>
            <select
              value={topN}
              onChange={(e) => setTopN(Number(e.target.value))}
              className="w98-input"
            >
              <option value={5}>Top 5</option>
              <option value={10}>Top 10</option>
              <option value={20}>Top 20</option>
            </select>
          </div>

          {datos && (
            <div style={{ marginLeft: 'auto', fontSize: '12px' }}>
              Salidas período: <strong>{datos.total_salidas_unidades ?? 0}</strong> unid. (
              <strong>{datos.total_eventos_salida ?? 0}</strong> mov.) · En stock 0:{' '}
              <strong style={{ color: '#800000' }}>
                {datos.resumen_catalogo?.sin_stock ?? 0}
              </strong>
            </div>
          )}
        </div>

        {mensajeOk && (
          <div className="w98-status-ok" style={{ marginBottom: '10px' }}>
            {mensajeOk}
          </div>
        )}

        {error && (
          <div className="w98-status-err" style={{ marginBottom: '10px' }}>
            {error}
          </div>
        )}

        {cargando && !datos && (
          <div
            className="w98-inset"
            style={{ padding: '16px', textAlign: 'center', backgroundColor: '#ffffff' }}
          >
            Ejecutando modelo de análisis de rotación y estacionalidad...
          </div>
        )}

        {datos && (
          <>
            {/* Indicaciones automáticas */}
            <div
              className="w98-inset"
              style={{
                backgroundColor: '#ffffe6',
                padding: '8px 10px',
                marginBottom: '12px',
              }}
            >
              <div style={{ fontWeight: 'bold', marginBottom: '4px', fontSize: '12px' }}>
                Indicaciones del Asistente ML para Administración:
              </div>
              {Array.isArray(datos.recomendaciones) && datos.recomendaciones.length > 0 ? (
                <ul style={{ margin: '4px 0 0 18px', padding: 0, fontSize: '12px' }}>
                  {datos.recomendaciones.map((rec, i) => (
                    <li key={i} style={{ marginBottom: '3px' }}>
                      {rec}
                    </li>
                  ))}
                </ul>
              ) : (
                <div style={{ fontSize: '12px' }}>Sin recomendaciones disponibles aún.</div>
              )}
            </div>

            {/* Fila 1: Día de semana y Fechas/Meses peak */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: '10px',
                marginBottom: '12px',
              }}
            >
              <div
                className="w98-inset"
                style={{ backgroundColor: '#ffffff', padding: '8px 10px' }}
              >
                <div style={{ fontWeight: 'bold', marginBottom: '8px', fontSize: '12px' }}>
                  Movimiento por Día de la Semana (Unidades Salidas)
                </div>
                {(datos.por_dia_semana || []).map((d) => {
                  const anchoPct = Math.round(
                    ((Number(d.unidades) || 0) / maxUnidadesDia) * 100
                  );
                  return (
                    <div
                      key={d.dia_num}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '78px 1fr 82px',
                        alignItems: 'center',
                        gap: '8px',
                        marginBottom: '5px',
                        fontSize: '12px',
                      }}
                    >
                      <span>{d.dia}</span>
                      <div
                        style={{
                          backgroundColor: '#d4d0c8',
                          border: '1px solid #808080',
                          height: '14px',
                        }}
                      >
                        <div
                          style={{
                            width: `${anchoPct}%`,
                            height: '100%',
                            backgroundColor: '#000080',
                          }}
                        />
                      </div>
                      <span style={{ textAlign: 'right', fontFamily: 'monospace' }}>
                        {d.unidades} ({d.porcentaje}%)
                      </span>
                    </div>
                  );
                })}
              </div>

              <div
                className="w98-inset"
                style={{ backgroundColor: '#ffffff', padding: '8px 10px' }}
              >
                <div style={{ fontWeight: 'bold', marginBottom: '6px', fontSize: '12px' }}>
                  Fechas Puntuales con Mayor Salida
                </div>
                {Array.isArray(datos.fechas_peak) && datos.fechas_peak.length > 0 ? (
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      fontSize: '12px',
                      marginBottom: '8px',
                    }}
                  >
                    <thead>
                      <tr style={{ backgroundColor: '#c0c0c0', textAlign: 'left' }}>
                        <th style={thStyle}>Fecha</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Unidades</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Mov.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {datos.fechas_peak.map((f) => (
                        <tr key={f.fecha} style={{ borderBottom: '1px solid #d4d0c8' }}>
                          <td style={{ ...tdStyle, fontFamily: 'monospace' }}>{f.fecha}</td>
                          <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 'bold' }}>
                            {f.unidades}
                          </td>
                          <td style={{ ...tdStyle, textAlign: 'right' }}>{f.movimientos}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div style={{ fontSize: '12px', marginBottom: '8px' }}>
                    Sin fechas peak registradas.
                  </div>
                )}

                {Array.isArray(datos.anomalias_fechas) &&
                  datos.anomalias_fechas.length > 0 && (
                    <div style={{ fontSize: '12px', marginBottom: '8px', color: '#800000' }}>
                      <strong>Picos atípicos (IsolationForest):</strong>{' '}
                      {datos.anomalias_fechas
                        .map((a) => `${a.fecha} (${a.unidades} unid.)`)
                        .join(' · ')}
                    </div>
                  )}

                <div style={{ fontWeight: 'bold', marginBottom: '4px', fontSize: '12px' }}>
                  Meses con Mayor Movimiento
                </div>
                {Array.isArray(datos.meses_peak) && datos.meses_peak.length > 0 ? (
                  <div style={{ fontSize: '12px' }}>
                    {datos.meses_peak.map((m) => (
                      <div key={m.mes} style={{ marginBottom: '2px' }}>
                        • <strong>{m.mes}</strong>: {m.unidades} unid. ({m.movimientos} salidas)
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: '12px' }}>Sin datos mensuales.</div>
                )}
              </div>
            </div>

            {/* Fila 2: Top Marcas y Top Órdenes de Trabajo (OT) */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: '10px',
                marginBottom: '12px',
              }}
            >
              <div
                className="w98-inset"
                style={{ backgroundColor: '#ffffff', padding: '8px 10px' }}
              >
                <div style={{ fontWeight: 'bold', marginBottom: '6px', fontSize: '12px' }}>
                  Marcas con Mayor Rotación
                </div>
                {Array.isArray(datos.top_marcas) && datos.top_marcas.length > 0 ? (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#c0c0c0', textAlign: 'left' }}>
                        <th style={thStyle}>Marca</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Unidades</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Mov.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {datos.top_marcas.slice(0, 6).map((m) => (
                        <tr key={m.marca} style={{ borderBottom: '1px solid #d4d0c8' }}>
                          <td style={tdStyle}>{m.marca}</td>
                          <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 'bold' }}>
                            {m.unidades}
                          </td>
                          <td style={{ ...tdStyle, textAlign: 'right' }}>{m.movimientos}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div style={{ fontSize: '12px' }}>Sin datos de marcas.</div>
                )}
              </div>

              <div
                className="w98-inset"
                style={{ backgroundColor: '#ffffff', padding: '8px 10px' }}
              >
                <div style={{ fontWeight: 'bold', marginBottom: '6px', fontSize: '12px' }}>
                  Órdenes de Trabajo (OT) con Mayor Retiro
                </div>
                {Array.isArray(datos.top_ots) && datos.top_ots.length > 0 ? (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#c0c0c0', textAlign: 'left' }}>
                        <th style={thStyle}>Orden de Trabajo</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Unidades</th>
                        <th style={{ ...thStyle, textAlign: 'right' }}>Mov.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {datos.top_ots.slice(0, 6).map((ot) => (
                        <tr key={ot.orden_trabajo} style={{ borderBottom: '1px solid #d4d0c8' }}>
                          <td style={{ ...tdStyle, fontFamily: 'monospace' }}>
                            {ot.orden_trabajo}
                          </td>
                          <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 'bold' }}>
                            {ot.unidades}
                          </td>
                          <td style={{ ...tdStyle, textAlign: 'right' }}>{ot.movimientos}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div style={{ fontSize: '12px' }}>
                    Sin salidas asociadas a Orden de Trabajo en este período.
                  </div>
                )}
              </div>
            </div>

            {/* Tabla principal de repuestos */}
            <div
              className="w98-inset"
              style={{
                backgroundColor: '#ffffff',
                maxHeight: '320px',
                overflowY: 'auto',
                overflowX: 'auto',
              }}
            >
              <table
                style={{
                  width: '100%',
                  minWidth: '820px',
                  borderCollapse: 'collapse',
                  fontSize: '12px',
                }}
              >
                <thead>
                  <tr style={{ backgroundColor: '#c0c0c0', textAlign: 'left' }}>
                    <th style={{ ...thStyle, minWidth: '90px' }}>Código</th>
                    <th style={{ ...thStyle, minWidth: '95px' }}>Marca</th>
                    <th style={{ ...thStyle, minWidth: '220px' }}>Detalle</th>
                    <th style={{ ...thStyle, textAlign: 'right', minWidth: '72px' }}>Salidas</th>
                    <th style={{ ...thStyle, textAlign: 'right', minWidth: '88px' }}>Prom./Sem</th>
                    <th style={{ ...thStyle, textAlign: 'right', minWidth: '125px' }}>
                      Est. Próx. Sem
                    </th>
                    <th style={{ ...thStyle, textAlign: 'right', minWidth: '82px' }}>
                      Stock Act.
                    </th>
                    <th style={{ ...thStyle, textAlign: 'right', minWidth: '105px' }}>
                      Cob. Est.
                    </th>
                    <th style={{ ...thStyle, minWidth: '120px' }}>Estado ML</th>
                  </tr>
                </thead>
                <tbody>
                  {!datos.top_productos || datos.top_productos.length === 0 ? (
                    <tr>
                      <td colSpan="9" style={{ padding: '14px', textAlign: 'center' }}>
                        No hay salidas suficientes para generar el ranking.
                      </td>
                    </tr>
                  ) : (
                    datos.top_productos.map((p) => {
                      const esCritico =
                        p.alerta_ml === 'SIN STOCK' || p.alerta_ml === 'CRÍTICO (<= 7d)';
                      return (
                        <tr
                          key={p.producto_id}
                          style={{
                            borderBottom: '1px solid #d4d0c8',
                            backgroundColor: esCritico ? '#fff2f2' : '#ffffff',
                          }}
                        >
                          <td style={{ ...tdStyle, fontFamily: 'monospace', fontWeight: 'bold' }}>
                            {p.codigo}
                          </td>
                          <td style={tdStyle}>{p.marca || '-'}</td>
                          <td style={tdStyle}>{p.detalle || '-'}</td>
                          <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 'bold' }}>
                            {p.unidades_salidas}
                          </td>
                          <td style={{ ...tdStyle, textAlign: 'right' }}>
                            {p.promedio_semanal}
                          </td>
                          <td
                            style={{
                              ...tdStyle,
                              textAlign: 'right',
                              fontWeight: 'bold',
                              color: '#000080',
                            }}
                          >
                            {p.demanda_estimada_prox_semana}
                          </td>
                          <td style={{ ...tdStyle, textAlign: 'right' }}>{p.stock_actual}</td>
                          <td style={{ ...tdStyle, textAlign: 'right' }}>
                            {p.dias_cobertura_estimados !== null &&
                            p.dias_cobertura_estimados !== undefined
                              ? `${p.dias_cobertura_estimados} d`
                              : '-'}
                          </td>
                          <td
                            style={{
                              ...tdStyle,
                              fontWeight: 'bold',
                              color: esCritico ? '#800000' : '#006400',
                            }}
                          >
                            {p.alerta_ml}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}