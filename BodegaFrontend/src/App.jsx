// src/App.jsx
import { useEffect, useState } from 'react';
import BuscadorSalidaProducto from './components/BuscadorSalidaProducto';
import EscanerBodega from './components/EscanerBodega';
import HomeMenu from './components/HomeMenu';
import Login from './components/Login';
import TomaInventario from './components/VistaTomaInventario';
import VistaConsultaStock from './components/VistaConsultaStock';
import VistaHistorialKardex from './components/VistaHistorialKardex';
import VistaPedidosFaltantes from './components/VistaPedidosFaltantes';
import api, {
  getAccessToken,
  logoutUsuario,
  obtenerUsuarioActual,
} from './services/api';

const win98 = {
  desktop: {
    minHeight: '100vh',
    backgroundColor: '#008080',
    padding: '14px',
    fontFamily: '"MS Sans Serif", "Microsoft Sans Serif", Tahoma, Arial, sans-serif',
    fontSize: '13px',
    color: '#000000',
    boxSizing: 'border-box',
  },
  center: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#008080',
    padding: '16px',
    fontFamily: '"MS Sans Serif", "Microsoft Sans Serif", Tahoma, Arial, sans-serif',
    fontSize: '13px',
    color: '#000000',
    boxSizing: 'border-box',
  },
  window: {
    maxWidth: '1120px',
    margin: '0 auto',
    backgroundColor: '#c0c0c0',
    borderTop: '2px solid #ffffff',
    borderLeft: '2px solid #ffffff',
    borderRight: '2px solid #0a0a0a',
    borderBottom: '2px solid #0a0a0a',
    boxShadow: 'inset -1px -1px 0 #808080, 2px 2px 0 rgba(0,0,0,0.35)',
    padding: '2px',
    boxSizing: 'border-box',
  },
  titlebar: {
    background: 'linear-gradient(90deg, #000080, #1084d0)',
    color: '#ffffff',
    padding: '3px 6px',
    fontWeight: 'bold',
    fontSize: '12px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    flexWrap: 'wrap',
  },
  body: {
    padding: '10px',
  },
  btn: {
    backgroundColor: '#c0c0c0',
    color: '#000000',
    fontFamily: 'inherit',
    fontSize: '11px',
    fontWeight: 'bold',
    padding: '2px 8px',
    cursor: 'pointer',
    borderTop: '2px solid #ffffff',
    borderLeft: '2px solid #ffffff',
    borderRight: '2px solid #0a0a0a',
    borderBottom: '2px solid #0a0a0a',
    boxShadow: 'inset -1px -1px 0 #808080',
  },
  statusbar: {
    marginTop: '10px',
    display: 'flex',
    justifyContent: 'space-between',
    gap: '8px',
    flexWrap: 'wrap',
  },
  statusPanel: {
    flex: 1,
    minWidth: '180px',
    padding: '3px 7px',
    fontSize: '12px',
    backgroundColor: '#c0c0c0',
    borderTop: '1px solid #808080',
    borderLeft: '1px solid #808080',
    borderRight: '1px solid #ffffff',
    borderBottom: '1px solid #ffffff',
  },
};

const MODULOS_IMPLEMENTADOS = new Set([
  'home',
  'ingreso',
  'salida',
  'toma',
  'consulta',
  'pedidos',
  'kardex',
]);

export default function App() {
  const [usuario, setUsuario] = useState(null);
  const [verificandoSesion, setVerificandoSesion] = useState(true);
  const [totalProductos, setTotalProductos] = useState(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [moduloActivo, setModuloActivo] = useState('home');
  const [sincronizandoDrive, setSincronizandoDrive] = useState(false);
  const [avisoDrive, setAvisoDrive] = useState(null);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setVerificandoSesion(false);
      return;
    }

    obtenerUsuarioActual()
      .then((userData) => setUsuario(userData))
      .catch(() => {
        logoutUsuario();
        setUsuario(null);
      })
      .finally(() => setVerificandoSesion(false));
  }, []);

  useEffect(() => {
    if (!usuario) return;
    api
      .get('productos/', { params: { page_size: 1 } })
      .then((res) => {
        if (typeof res.data?.count === 'number') {
          setTotalProductos(res.data.count);
        }
      })
      .catch(() => {});
  }, [usuario, refreshTrigger]);

  const handleLogout = () => {
    logoutUsuario();
    setUsuario(null);
    setTotalProductos(null);
    setModuloActivo('home');
    setAvisoDrive(null);
  };

  const dispararRefresco = () => {
    setRefreshTrigger((prev) => prev + 1);
  };

  const handleSincronizarDrive = async () => {
    setSincronizandoDrive(true);
    setAvisoDrive(null);
    try {
      const res = await api.post('productos/sincronizar_drive/');
      setAvisoDrive({
        ok: true,
        texto:
          res.data?.mensaje ||
          'Stock actualizado en Google Drive para consultabodega.netlify.app.',
      });
    } catch (err) {
      setAvisoDrive({
        ok: false,
        texto:
          err.response?.data?.error ||
          err.response?.data?.detail ||
          'No se pudo actualizar el archivo en Google Drive.',
      });
    } finally {
      setSincronizandoDrive(false);
    }
  };

  if (verificandoSesion) {
    return (
      <div style={win98.center}>
        <div style={{ ...win98.window, padding: '14px 22px' }}>Cargando sesión...</div>
      </div>
    );
  }

  if (!usuario) {
    return (
      <Login
        onLoginSuccess={(userData) => {
          setUsuario(userData);
          setModuloActivo('home');
        }}
      />
    );
  }

  return (
    <div style={win98.desktop}>
      <div style={win98.window}>
        <header style={win98.titlebar}>
          <span>Bodega Rectificadora Motores Rengo</span>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleSincronizarDrive}
              disabled={sincronizandoDrive}
              style={win98.btn}
              title="Sincroniza el stock actual hacia Google Drive"
            >
              {sincronizandoDrive ? 'Actualizando Web...' : 'Actualizar Web'}
            </button>
            {moduloActivo !== 'home' && (
              <button
                type="button"
                onClick={() => setModuloActivo('home')}
                style={win98.btn}
              >
                Inicio
              </button>
            )}
            <button type="button" onClick={handleLogout} style={win98.btn}>
              Cerrar sesión
            </button>
          </div>
        </header>

        <main style={win98.body}>
          {avisoDrive && (
            <div
              style={{
                marginBottom: '10px',
                padding: '6px 10px',
                fontSize: '12px',
                fontWeight: 'bold',
                backgroundColor: avisoDrive.ok ? '#e6f4ea' : '#fce8e6',
                color: avisoDrive.ok ? '#137333' : '#c5221f',
                border: `1px solid ${avisoDrive.ok ? '#137333' : '#c5221f'}`,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <span>{avisoDrive.texto}</span>
              <button
                type="button"
                onClick={() => setAvisoDrive(null)}
                style={{ ...win98.btn, padding: '0 6px' }}
              >
                X
              </button>
            </div>
          )}

          {moduloActivo === 'home' && (
            <HomeMenu
              onSeleccionarModulo={setModuloActivo}
              totalProductos={totalProductos}
            />
          )}

          {moduloActivo === 'ingreso' && (
            <EscanerBodega onMovimientoCompletado={dispararRefresco} />
          )}

          {moduloActivo === 'salida' && (
            <BuscadorSalidaProducto
              refreshTrigger={refreshTrigger}
              onMovimientoCompletado={dispararRefresco}
            />
          )}

          {moduloActivo === 'toma' && (
            <TomaInventario onInventarioActualizado={dispararRefresco} />
          )}

          {moduloActivo === 'consulta' && (
            <VistaConsultaStock refreshTrigger={refreshTrigger} />
          )}

          {moduloActivo === 'pedidos' && (
            <VistaPedidosFaltantes onInventarioActualizado={dispararRefresco} />
          )}

          {moduloActivo === 'kardex' && (
            <VistaHistorialKardex refreshTrigger={refreshTrigger} />
          )}

          {!MODULOS_IMPLEMENTADOS.has(moduloActivo) && (
            <div
              style={{
                padding: '10px',
                backgroundColor: '#ffffff',
                border: '1px solid #808080',
              }}
            >
              <p style={{ marginTop: 0 }}>
                Módulo <strong>{moduloActivo}</strong> listo para implementar.
              </p>
              <button
                type="button"
                onClick={() => setModuloActivo('home')}
                style={win98.btn}
              >
                Volver a Inicio
              </button>
            </div>
          )}

          <div style={win98.statusbar}>
            <div style={win98.statusPanel}>
              Operador: <strong>{usuario.username}</strong>
            </div>
            <div style={win98.statusPanel}>
              Repuestos en BD: <strong>{totalProductos !== null ? totalProductos : '...'}</strong>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}