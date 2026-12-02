// src/components/HomeMenu.jsx
const MODULOS = [
  {
    id: 'ingreso',
    titulo: 'Ingresar productos',
    descripcion: 'Escáner de entrada, suma de stock y alta rápida de repuestos nuevos.',
  },
  {
    id: 'salida',
    titulo: 'Registrar salida',
    descripcion: 'Buscar repuesto, indicar cantidad y Orden de Trabajo (OT) para descontar.',
  },
  {
    id: 'toma',
    titulo: 'Toma de inventario',
    descripcion: 'Conteo físico, comparación con stock en sistema y cierre con ajuste.',
  },
  {
    id: 'consulta',
    titulo: 'Consulta de stock',
    descripcion: 'Búsqueda por código, marca, detalle, ubicación y alertas de stock mínimo.',
  },
  {
    id: 'pedidos',
    titulo: 'Pedidos bajo mínimo',
    descripcion: 'Generar sugeridos de reposición y registrar recepción de mercadería.',
  },
  {
    id: 'kardex',
    titulo: 'Historial (Kardex)',
    descripcion: 'Revisar ingresos, salidas por OT y ajustes realizados por cada usuario.',
  },
];

export default function HomeMenu({ onSeleccionarModulo, totalProductos }) {
  return (
    <div>
      <p style={{ marginTop: 0, marginBottom: '12px' }}>
        Seleccione una operación de bodega ({totalProductos ?? '...'} repuestos registrados):
      </p>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
          gap: '10px',
        }}
      >
        {MODULOS.map((mod) => (
          <button
            key={mod.id}
            type="button"
            onClick={() => onSeleccionarModulo(mod.id)}
            style={{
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
            }}
          >
            <div style={{ fontWeight: 'bold', fontSize: '13px', marginBottom: '4px' }}>
              ▶ {mod.titulo}
            </div>
            <div style={{ fontSize: '12px', color: '#222222' }}>{mod.descripcion}</div>
          </button>
        ))}
      </div>
    </div>
  );
}