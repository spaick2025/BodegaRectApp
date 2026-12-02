// src/components/EscanerBodega.jsx
import { useEffect, useRef, useState } from 'react';
import api from '../services/api';

export default function EscanerBodega({ onMovimientoCompletado }) {
  const [codigo, setCodigo] = useState('');
  const [observacion, setObservacion] = useState('');

  // Producto encontrado pendiente de confirmar cuántas unidades agregar
  const [productoPendiente, setProductoPendiente] = useState(null);
  const [cantidadAgregar, setCantidadAgregar] = useState(1);

  const [procesando, setProcesando] = useState(false);
  const [mensaje, setMensaje] = useState(null);
  const [ultimoProducto, setUltimoProducto] = useState(null);

  // Alta rápida si el código escaneado no existe
  const [mostrarAltaRapida, setMostrarAltaRapida] = useState(false);
  const [nuevoProducto, setNuevoProducto] = useState({
    codigo: '',
    codigo_barras: '',
    marca: '',
    detalle: '',
    ubicacion: '',
    stock_actual: 1,
    stock_minimo: 1,
  });

  const inputCodigoRef = useRef(null);
  const inputCantidadRef = useRef(null);

  useEffect(() => {
    inputCodigoRef.current?.focus();
  }, []);

  useEffect(() => {
    if (productoPendiente) {
      setTimeout(() => {
        inputCantidadRef.current?.focus();
        inputCantidadRef.current?.select();
      }, 50);
    }
  }, [productoPendiente]);

  const enfocarEscaner = () => {
    setTimeout(() => {
      inputCodigoRef.current?.focus();
    }, 60);
  };

  const ejecutarIngresoEnBackend = async (codigoObjetivo, cantNum) => {
    setProcesando(true);
    setMensaje(null);

    try {
      const res = await api.post('productos/escanear/', {
        codigo: codigoObjetivo,
        modo: 'INGRESO',
        cantidad: cantNum,
        observacion: observacion.trim(),
      });

      if (res.data?.error) {
        setMensaje({ tipo: 'error', texto: res.data.error });
        return;
      }

      const prod = res.data.producto;
      setUltimoProducto(prod);
      setProductoPendiente(null);
      setCodigo('');
      setCantidadAgregar(1);
      setMensaje({
        tipo: 'ok',
        texto: `Ingreso registrado: +${cantNum} en ${prod.codigo} (${prod.detalle}) — Stock actual: ${prod.stock_actual}`,
      });
      onMovimientoCompletado?.();
      enfocarEscaner();
    } catch (err) {
      const texto =
        err.response?.data?.error ||
        err.response?.data?.detail ||
        'Error al registrar el ingreso.';
      setMensaje({ tipo: 'error', texto });
    } finally {
      setProcesando(false);
    }
  };

  const handleConsultarCodigo = async (e) => {
    e.preventDefault();
    const codigoLimpio = codigo.trim();

    if (!codigoLimpio) {
      setMensaje({ tipo: 'error', texto: 'Escanee o ingrese un código válido.' });
      enfocarEscaner();
      return;
    }

    setProcesando(true);
    setMensaje(null);
    setMostrarAltaRapida(false);
    setProductoPendiente(null);

    try {
      const res = await api.get('productos/', {
        params: { q: codigoLimpio, page_size: 20 },
      });
      const lista = Array.isArray(res.data) ? res.data : res.data?.results || [];

      const limpioUpper = codigoLimpio.toUpperCase();
      const sinCeros = limpioUpper.replace(/^0+/, '');

      const exacto = lista.find((p) => {
        const c = String(p.codigo || '').trim().toUpperCase();
        const b = String(p.codigo_barras || '').trim().toUpperCase();
        return (
          c === limpioUpper ||
          b === limpioUpper ||
          (sinCeros && (c.replace(/^0+/, '') === sinCeros || b.replace(/^0+/, '') === sinCeros))
        );
      });

      if (!exacto) {
        setNuevoProducto({
          codigo: limpioUpper,
          codigo_barras: codigoLimpio,
          marca: '',
          detalle: '',
          ubicacion: '',
          stock_actual: 1,
          stock_minimo: 1,
        });
        setMostrarAltaRapida(true);
        setMensaje({
          tipo: 'error',
          texto: `El código '${codigoLimpio}' no está registrado. Complete el alta rápida.`,
        });
        return;
      }

      setProductoPendiente(exacto);
      setCantidadAgregar(1);
    } catch (err) {
      const texto =
        err.response?.data?.error ||
        err.response?.data?.detail ||
        'Error al consultar el código en bodega.';
      setMensaje({ tipo: 'error', texto });
      enfocarEscaner();
    } finally {
      setProcesando(false);
    }
  };

  const handleConfirmarCantidad = async (e) => {
    e.preventDefault();
    if (!productoPendiente) return;

    const cantNum = Math.floor(Number(cantidadAgregar) || 0);
    if (cantNum <= 0) {
      setMensaje({
        tipo: 'error',
        texto: 'Indique cuántas unidades desea agregar (mayor a 0).',
      });
      inputCantidadRef.current?.focus();
      return;
    }

    await ejecutarIngresoEnBackend(productoPendiente.codigo, cantNum);
  };

  const handleCancelarPendiente = () => {
    setProductoPendiente(null);
    setCantidadAgregar(1);
    setMensaje(null);
    enfocarEscaner();
  };

  const handleGuardarNuevoProducto = async (e) => {
    e.preventDefault();
    if (!nuevoProducto.codigo.trim() || !nuevoProducto.detalle.trim()) {
      setMensaje({
        tipo: 'error',
        texto: 'Debe ingresar al menos el código y el detalle del repuesto.',
      });
      return;
    }

    setProcesando(true);
    setMensaje(null);

    try {
      const payload = {
        codigo: nuevoProducto.codigo.trim().toUpperCase(),
        codigo_barras: nuevoProducto.codigo_barras.trim() || null,
        marca: nuevoProducto.marca.trim().toUpperCase() || 'GENERICO',
        detalle: nuevoProducto.detalle.trim().toUpperCase(),
        ubicacion: nuevoProducto.ubicacion.trim().toUpperCase() || null,
        stock_actual: Math.max(0, Number(nuevoProducto.stock_actual) || 0),
        stock_minimo: Math.max(0, Number(nuevoProducto.stock_minimo) || 1),
        activo: true,
      };

      const res = await api.post('productos/', payload);
      setUltimoProducto(res.data);
      setMostrarAltaRapida(false);
      setCodigo('');
      setCantidadAgregar(1);
      setMensaje({
        tipo: 'ok',
        texto: `Repuesto creado: ${res.data.codigo} (${res.data.detalle}) — Stock actual: ${res.data.stock_actual}`,
      });
      onMovimientoCompletado?.();
      enfocarEscaner();
    } catch (err) {
      const texto =
        err.response?.data?.error ||
        err.response?.data?.detail ||
        JSON.stringify(err.response?.data || 'No se pudo crear el repuesto.');
      setMensaje({ tipo: 'error', texto });
    } finally {
      setProcesando(false);
    }
  };

  const cantPreview = Math.max(0, Math.floor(Number(cantidadAgregar) || 0));

  return (
    <div>
      <section className="w98-window">
        <div className="w98-titlebar">
          <span>Escáner de Bodega — Ingreso de Repuestos</span>
        </div>

        <form onSubmit={handleConsultarCodigo} className="w98-window-body">
          <div
            style={{
              display: 'flex',
              gap: '10px',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              marginBottom: '10px',
            }}
          >
            <div style={{ flex: 3, minWidth: '240px' }}>
              <label className="w98-label">Código Interno o Código de Barras:</label>
              <input
                ref={inputCodigoRef}
                type="text"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                placeholder="Escanee o escriba y presione Enter..."
                className="w98-input"
              />
            </div>

            <button type="submit" disabled={procesando} className="w98-btn">
              {procesando ? 'Buscando...' : 'Buscar Código'}
            </button>
          </div>

          <div>
            <label className="w98-label">Observación / Guía o Factura (opcional):</label>
            <input
              type="text"
              value={observacion}
              onChange={(e) => setObservacion(e.target.value)}
              placeholder="Ej. Guía despacho #1234"
              className="w98-input"
            />
          </div>
        </form>
      </section>

      {/* PREGUNTAR CUÁNTAS UNIDADES AGREGAR AL REPUESTO EXISTENTE */}
      {productoPendiente && (
        <section className="w98-window" style={{ marginTop: '12px' }}>
          <div className="w98-titlebar">
            <span>Repuesto Encontrado — ¿Cuántas unidades desea agregar?</span>
            <button
              type="button"
              onClick={handleCancelarPendiente}
              className="w98-btn"
              style={{ padding: '0 7px', fontSize: '11px' }}
            >
              Cancelar
            </button>
          </div>

          <form onSubmit={handleConfirmarCantidad} className="w98-window-body">
            <div
              style={{
                display: 'flex',
                gap: '16px',
                flexWrap: 'wrap',
                fontSize: '12px',
                marginBottom: '10px',
              }}
            >
              <div>
                Código: <strong>{productoPendiente.codigo}</strong>
              </div>
              <div>
                Ubicación: <strong>{productoPendiente.ubicacion || '-'}</strong>
              </div>
              <div>
                Marca: <strong>{productoPendiente.marca || '-'}</strong>
              </div>
              <div>
                Detalle: <strong>{productoPendiente.detalle}</strong>
              </div>
              <div>
                Stock Actual: <strong>{productoPendiente.stock_actual}</strong>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                gap: '10px',
                flexWrap: 'wrap',
                alignItems: 'flex-end',
              }}
            >
              <div style={{ width: '150px' }}>
                <label className="w98-label">Cantidad a agregar:</label>
                <input
                  ref={inputCantidadRef}
                  type="number"
                  min="1"
                  value={cantidadAgregar}
                  onChange={(e) => setCantidadAgregar(e.target.value)}
                  className="w98-input"
                  style={{ textAlign: 'right', fontWeight: 'bold' }}
                />
              </div>

              <div style={{ paddingBottom: '5px', fontSize: '12px' }}>
                Nuevo stock estimado:{' '}
                <strong style={{ color: '#006400' }}>
                  {(Number(productoPendiente.stock_actual) || 0) + cantPreview}
                </strong>
              </div>

              <button type="submit" disabled={procesando} className="w98-btn">
                {procesando ? 'Guardando...' : 'Confirmar Ingreso'}
              </button>
            </div>
          </form>
        </section>
      )}

      {mensaje && (
        <div
          className={mensaje.tipo === 'ok' ? 'w98-status-ok' : 'w98-status-err'}
          style={{ marginTop: '12px' }}
        >
          {mensaje.texto}
        </div>
      )}

      {ultimoProducto && !mostrarAltaRapida && !productoPendiente && (
        <section className="w98-window" style={{ marginTop: '12px' }}>
          <div className="w98-titlebar">
            <span>Último Repuesto Ingresado</span>
          </div>
          <div className="w98-window-body">
            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '12px' }}>
              <div>
                Código: <strong>{ultimoProducto.codigo}</strong>
              </div>
              <div>
                Ubicación: <strong>{ultimoProducto.ubicacion || '-'}</strong>
              </div>
              <div>
                Marca: <strong>{ultimoProducto.marca || '-'}</strong>
              </div>
              <div>
                Detalle: <strong>{ultimoProducto.detalle}</strong>
              </div>
              <div>
                Stock Actual: <strong style={{ color: '#006400' }}>{ultimoProducto.stock_actual}</strong>
              </div>
            </div>
          </div>
        </section>
      )}

      {mostrarAltaRapida && (
        <section className="w98-window" style={{ marginTop: '12px' }}>
          <div className="w98-titlebar">
            <span>Alta Rápida de Repuesto Nuevo</span>
            <button
              type="button"
              onClick={() => {
                setMostrarAltaRapida(false);
                enfocarEscaner();
              }}
              className="w98-btn"
              style={{ padding: '0 7px', fontSize: '11px' }}
            >
              Cancelar
            </button>
          </div>

          <form onSubmit={handleGuardarNuevoProducto} className="w98-window-body">
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
              <div style={{ flex: 1, minWidth: '140px' }}>
                <label className="w98-label">Código Interno *:</label>
                <input
                  type="text"
                  value={nuevoProducto.codigo}
                  onChange={(e) =>
                    setNuevoProducto({ ...nuevoProducto, codigo: e.target.value })
                  }
                  required
                  className="w98-input"
                />
              </div>

              <div style={{ flex: 1, minWidth: '150px' }}>
                <label className="w98-label">Código de Barras:</label>
                <input
                  type="text"
                  value={nuevoProducto.codigo_barras}
                  onChange={(e) =>
                    setNuevoProducto({ ...nuevoProducto, codigo_barras: e.target.value })
                  }
                  className="w98-input"
                />
              </div>

              <div style={{ flex: 1, minWidth: '120px' }}>
                <label className="w98-label">Ubicación:</label>
                <input
                  type="text"
                  value={nuevoProducto.ubicacion}
                  onChange={(e) =>
                    setNuevoProducto({ ...nuevoProducto, ubicacion: e.target.value })
                  }
                  placeholder="Ej. 7-C"
                  className="w98-input"
                />
              </div>

              <div style={{ flex: 1, minWidth: '140px' }}>
                <label className="w98-label">Marca:</label>
                <input
                  type="text"
                  value={nuevoProducto.marca}
                  onChange={(e) =>
                    setNuevoProducto({ ...nuevoProducto, marca: e.target.value })
                  }
                  placeholder="Ej. GMB, MAHLE"
                  className="w98-input"
                />
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                gap: '10px',
                flexWrap: 'wrap',
                alignItems: 'flex-end',
              }}
            >
              <div style={{ flex: 3, minWidth: '220px' }}>
                <label className="w98-label">Detalle / Descripción *:</label>
                <input
                  type="text"
                  value={nuevoProducto.detalle}
                  onChange={(e) =>
                    setNuevoProducto({ ...nuevoProducto, detalle: e.target.value })
                  }
                  required
                  className="w98-input"
                />
              </div>

              <div style={{ width: '95px' }}>
                <label className="w98-label">Stock Inicial:</label>
                <input
                  type="number"
                  min="0"
                  value={nuevoProducto.stock_actual}
                  onChange={(e) =>
                    setNuevoProducto({ ...nuevoProducto, stock_actual: e.target.value })
                  }
                  className="w98-input"
                  style={{ textAlign: 'right' }}
                />
              </div>

              <div style={{ width: '95px' }}>
                <label className="w98-label">Stock Mín.:</label>
                <input
                  type="number"
                  min="0"
                  value={nuevoProducto.stock_minimo}
                  onChange={(e) =>
                    setNuevoProducto({ ...nuevoProducto, stock_minimo: e.target.value })
                  }
                  className="w98-input"
                  style={{ textAlign: 'right' }}
                />
              </div>

              <button type="submit" disabled={procesando} className="w98-btn">
                {procesando ? 'Guardando...' : 'Crear e Ingresar'}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}