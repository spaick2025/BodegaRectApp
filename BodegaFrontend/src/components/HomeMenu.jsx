// src/components/HomeMenu.jsx
import { useEffect, useState } from 'react';
import api from '../services/api';

const MODULOS = [
  {
    id: 'ingreso',
    atajo: '1',
    titulo: 'Ingresar productos',
    icono: '📥',
    soloAdmin: false,
    descripcion: 'Escáner de entrada, suma de stock y alta rápida de repuestos nuevos.',
  },
  {
    id: 'salida',
    atajo: '2',
    titulo: 'Registrar salida',
    icono: '📤',
    soloAdmin: false,
    descripcion: 'Buscar repuesto, indicar cantidad y Orden de Trabajo (OT) para descontar.',
  },
  {
    id: 'toma',
    atajo: '3',
    titulo: 'Toma de inventario',
    icono: '📋',
    soloAdmin: false,
    descripcion: 'Conteo físico, comparación con stock en sistema y cierre con ajuste.',
  },
  {
    id: 'consulta',
    atajo: '4',
    titulo: 'Consulta de stock',
    icono: '🔎',
    soloAdmin: false,
    descripcion: 'Búsqueda por código, marca, detalle, ubicación y alertas de stock mínimo.',
  },
  {
    id: 'pedidos',
    atajo: '5',
    titulo: 'Pedidos bajo mínimo',
    icono: '📦',
    soloAdmin: false,
    descripcion: 'Generar sugeridos de reposición y registrar recepción de mercadería.',
  },
  {
    id: 'kardex',
    atajo: '6',
    titulo: 'Historial (Kardex)',
    icono: '📑',
    soloAdmin: false,
    descripcion: 'Revisar ingresos, salidas por OT y ajustes realizados por cada usuario.',
  },
  {
    id: 'analisis_ml',
    atajo: '7',
    titulo: 'Análisis IA / ML',
    icono: '📈',
    soloAdmin: true,
    descripcion: 'Productos que más salen, días/fechas peak y proyección de demanda con ML.',
  },
];

export default function HomeMenu({
  onSeleccionarModulo,
  totalProductos,
  esAdmin = false,
}) {
  const [botonActivo, setBotonActivo] = useState(null);
  const [totalBajoMinimo, setTotalBajoMinimo] = useState(null);

  const modulosVisibles = MODULOS.filter((mod) => !mod.soloAdmin || esAdmin);

  useEffect(() => {
    let cancelado = false;

    const cargarResumenBajoMinimo = async () => {
      try {
        const res = await api.get('productos/', {
          params: { bajo_stock: 'true', page_size: 1 },
        });
        if (!cancelado && typeof res.data?.count === 'number') {
          setTotalBajoMinimo(res.data.count);
        }
      } catch {
        // Si no responde o no está paginado, se omite la insignia sin afectar el menú
      }
    };

    cargarResumenBajoMinimo();
    return () => {
      cancelado = true;
    };
  }, [totalProductos]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = e.target?.tagName?.toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        return;
      }
      if (e.ctrlKey || e.altKey || e.metaKey) {
        return;
      }

      const modulo = modulosVisibles.find((m) => m.atajo === e.key);
      if (modulo) {
        e.preventDefault();
        onSeleccionarModulo(modulo.id);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onSeleccionarModulo, modulosVisibles]);

  const textoAtajos = esAdmin ? 'teclas [1] a [7]' : 'teclas [1] a [6]';

  return (
    <div>
      <div
        className="w98-inset"
        style={{
          backgroundColor: '#d4d0c8',
          padding: '6px 10px',
          marginBottom: '12px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px',
          fontSize: '12px',
        }}
      >
        <span>
          Seleccione una operación de bodega (
          <strong>{totalProductos ?? '...'}</strong> repuestos registrados) ·{' '}
          <span style={{ color: '#333333' }}>Atajos: {textoAtajos}</span>
        </span>

        {typeof totalBajoMinimo === 'number' && totalBajoMinimo > 0 && (
          <span
            onClick={() => onSeleccionarModulo('pedidos')}
            title="Ir a Pedidos bajo mínimo"
            style={{
              cursor: 'pointer',
              backgroundColor: '#ffe6e6',
              color: '#800000',
              border: '1px solid #800000',
              padding: '1px 6px',
              fontWeight: 'bold',
            }}
          >
            ⚠ {totalBajoMinimo} ítem(s) en stock 0 o bajo mínimo
          </span>
        )}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(240px, 1fr))',
          gap: '12px',
        }}
      >
        {modulosVisibles.map((mod) => {
          const presionado = botonActivo === mod.id;

          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => onSeleccionarModulo(mod.id)}
              onMouseDown={() => setBotonActivo(mod.id)}
              onMouseUp={() => setBotonActivo(null)}
              onMouseLeave={() => setBotonActivo(null)}
              style={{
                textAlign: 'left',
                padding: presionado ? '13px 11px 11px 13px' : '12px',
                backgroundColor: mod.soloAdmin ? '#c8c4bc' : '#c0c0c0',
                color: '#000000',
                cursor: 'pointer',
                borderTop: presionado ? '2px solid #0a0a0a' : '2px solid #ffffff',
                borderLeft: presionado ? '2px solid #0a0a0a' : '2px solid #ffffff',
                borderRight: presionado ? '2px solid #ffffff' : '2px solid #0a0a0a',
                borderBottom: presionado ? '2px solid #ffffff' : '2px solid #0a0a0a',
                boxShadow: presionado
                  ? 'inset 1px 1px 0 #808080'
                  : 'inset -1px -1px 0 #808080',
                fontFamily: 'inherit',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                minHeight: '104px',
              }}
            >
              <div
                style={{
                  fontWeight: 'bold',
                  fontSize: '13px',
                  marginBottom: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                }}
              >
                <span>
                  <span
                    style={{
                      display: 'inline-block',
                      backgroundColor: mod.soloAdmin ? '#800000' : '#000080',
                      color: '#ffffff',
                      fontSize: '11px',
                      padding: '0 4px',
                      marginRight: '6px',
                      fontFamily: 'monospace',
                    }}
                  >
                    {mod.atajo}
                  </span>
                  {mod.icono} {mod.titulo}
                </span>

                {mod.id === 'pedidos' &&
                  typeof totalBajoMinimo === 'number' &&
                  totalBajoMinimo > 0 && (
                    <span
                      style={{
                        backgroundColor: '#800000',
                        color: '#ffffff',
                        fontSize: '11px',
                        padding: '0 5px',
                      }}
                    >
                      {totalBajoMinimo}
                    </span>
                  )}
              </div>

              <div style={{ fontSize: '12px', color: '#222222', lineHeight: 1.35 }}>
                {mod.descripcion}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}