// src/App.jsx
import { useCallback, useEffect, useRef, useState } from 'react';
import BootScreen from './components/BootScreen';
import BuscadorSalidaProducto from './components/BuscadorSalidaProducto';
import EscanerBodega from './components/EscanerBodega';
import HomeMenu from './components/HomeMenu';
import Login from './components/Login';
import TomaInventario from './components/VistaTomaInventario';
import VistaAnalisisML from './components/VistaAnalisisML';
import VistaConsultaStock from './components/VistaConsultaStock';
import VistaHistorialKardex from './components/VistaHistorialKardex';
import VistaPedidosFaltantes from './components/VistaPedidosFaltantes';
import api, {
  getAccessToken,
  logoutUsuario,
  obtenerUsuarioActual,
} from './services/api';

const TIEMPO_INACTIVIDAD_MS = 5 * 60 * 1000; // 5 minutos
const SEGUNDOS_AVISO = 30; // 30 segundos para responder

const win98 = {
  desktop: {
    minHeight: '100vh',
    backgroundColor: '#008080',
    padding: '14px',
    fontFamily: '"MS Sans Serif", "Microsoft Sans Serif", Tahoma, Arial, sans-serif',
    fontSize: '13px',
    color: '#000000',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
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
    width: '100%',
    maxWidth: '1120px',
    backgroundColor: '#c0c0c0',
    borderTop: '2px solid #ffffff',
    borderLeft: '2px solid #ffffff',
    borderRight: '2px solid #0a0a0a',
    borderBottom: '2px solid #0a0a0a',
    boxShadow: 'inset -1px -1px 0 #808080, 3px 3px 0 rgba(0,0,0,0.35)',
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
  menubar: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    gap: '2px',
    padding: '2px 4px',
    backgroundColor: '#c0c0c0',
    borderBottom: '1px solid #808080',
    boxShadow: 'inset 0 -1px 0 #ffffff',
    fontSize: '12px',
    userSelect: 'none',
  },
  menuTrigger: {
    padding: '2px 7px',
    cursor: 'pointer',
    border: '1px solid transparent',
  },
  menuTriggerActive: {
    padding: '2px 7px',
    cursor: 'pointer',
    backgroundColor: '#000080',
    color: '#ffffff',
    border: '1px solid #000080',
  },
  menuDropdown: {
    position: 'absolute',
    top: '100%',
    left: 0,
    minWidth: '215px',
    backgroundColor: '#c0c0c0',
    color: '#000000',
    borderTop: '2px solid #ffffff',
    borderLeft: '2px solid #ffffff',
    borderRight: '2px solid #0a0a0a',
    borderBottom: '2px solid #0a0a0a',
    boxShadow: 'inset -1px -1px 0 #808080, 2px 2px 0 rgba(0,0,0,0.3)',
    padding: '2px',
    zIndex: 200,
  },
  menuItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '14px',
    padding: '4px 10px',
    fontSize: '12px',
    cursor: 'pointer',
  },
  menuDivider: {
    height: '1px',
    backgroundColor: '#808080',
    borderBottom: '1px solid #ffffff',
    margin: '3px 2px',
  },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '4px',
    padding: '4px 6px',
    backgroundColor: '#c0c0c0',
    borderBottom: '1px solid #808080',
    boxShadow: 'inset 0 -1px 0 #ffffff',
  },
  toolBtn: (activo) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '2px 7px',
    fontSize: '11px',
    fontFamily: 'inherit',
    fontWeight: activo ? 'bold' : 'normal',
    color: '#000000',
    backgroundColor: activo ? '#dcd8d0' : '#c0c0c0',
    cursor: 'pointer',
    borderTop: activo ? '1px solid #0a0a0a' : '1px solid #ffffff',
    borderLeft: activo ? '1px solid #0a0a0a' : '1px solid #ffffff',
    borderRight: activo ? '1px solid #ffffff' : '1px solid #808080',
    borderBottom: activo ? '1px solid #ffffff' : '1px solid #808080',
    boxShadow: activo ? 'inset 1px 1px 0 #808080' : 'none',
  }),
  toolSep: {
    width: '1px',
    height: '18px',
    backgroundColor: '#808080',
    borderRight: '1px solid #ffffff',
    margin: '0 2px',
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
    gap: '6px',
    flexWrap: 'wrap',
  },
  statusPanel: {
    flex: 1,
    minWidth: '150px',
    padding: '3px 7px',
    fontSize: '12px',
    backgroundColor: '#c0c0c0',
    borderTop: '1px solid #808080',
    borderLeft: '1px solid #808080',
    borderRight: '1px solid #ffffff',
    borderBottom: '1px solid #ffffff',
  },
  modalBackdrop: {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '16px',
    zIndex: 9999,
  },
  modalBox: {
    width: '100%',
    maxWidth: '400px',
    backgroundColor: '#c0c0c0',
    borderTop: '2px solid #ffffff',
    borderLeft: '2px solid #ffffff',
    borderRight: '2px solid #0a0a0a',
    borderBottom: '2px solid #0a0a0a',
    boxShadow: 'inset -1px -1px 0 #808080, 3px 3px 0 rgba(0,0,0,0.45)',
    padding: '2px',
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
  'analisis_ml',
]);

function evaluarEsAdmin(userData) {
  if (!userData) return false;
  if (userData.es_admin || userData.is_staff || userData.is_superuser) {
    return true;
  }
  const grupos = Array.isArray(userData.groups) ? userData.groups : [];
  return grupos.some((g) => {
    const nombre = String(g || '').trim().toUpperCase();
    return nombre === 'ADMIN' || nombre === 'ADMINISTRADOR';
  });
}

function formatearHoraWin98(fecha) {
  try {
    const d = fecha instanceof Date ? fecha : new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  } catch {
    return '';
  }
}

export default function App() {
  const [usuario, setUsuario] = useState(null);
  const [verificandoSesion, setVerificandoSesion] = useState(true);
  const [mostrandoBoot, setMostrandoBoot] = useState(false);
  const [totalProductos, setTotalProductos] = useState(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [moduloActivo, setModuloActivo] = useState('home');
  const [sincronizandoDrive, setSincronizandoDrive] = useState(false);
  const [avisoDrive, setAvisoDrive] = useState(null);
  const [ultimaSyncDrive, setUltimaSyncDrive] = useState(null);
  const [menuAbierto, setMenuAbierto] = useState(null);
  const [motivoCierre, setMotivoCierre] = useState('');
  const [horaActual, setHoraActual] = useState(() => formatearHoraWin98(new Date()));

  const [mostrarAvisoInactividad, setMostrarAvisoInactividad] = useState(false);
  const [segundosRestantes, setSegundosRestantes] = useState(SEGUNDOS_AVISO);

  const timerInactividadRef = useRef(null);
  const intervaloCuentaRef = useRef(null);
  const mostrarAvisoRef = useRef(false);
  const menuRef = useRef(null);

  const esAdmin = evaluarEsAdmin(usuario);

  useEffect(() => {
    mostrarAvisoRef.current = mostrarAvisoInactividad;
  }, [mostrarAvisoInactividad]);

  useEffect(() => {
    const idReloj = setInterval(() => {
      setHoraActual(formatearHoraWin98(new Date()));
    }, 15000);
    return () => clearInterval(idReloj);
  }, []);

  useEffect(() => {
    if (!menuAbierto) return;
    const cerrarMenuFuera = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuAbierto(null);
      }
    };
    window.addEventListener('mousedown', cerrarMenuFuera);
    return () => window.removeEventListener('mousedown', cerrarMenuFuera);
  }, [menuAbierto]);

  const limpiarTimersInactividad = useCallback(() => {
    if (timerInactividadRef.current) {
      clearTimeout(timerInactividadRef.current);
      timerInactividadRef.current = null;
    }
    if (intervaloCuentaRef.current) {
      clearInterval(intervaloCuentaRef.current);
      intervaloCuentaRef.current = null;
    }
  }, []);

  const handleLogout = useCallback(
    (motivo = '') => {
      try {
        limpiarTimersInactividad();
        setMostrarAvisoInactividad(false);
        setSegundosRestantes(SEGUNDOS_AVISO);
        setMenuAbierto(null);
        setMostrandoBoot(false);
        setMotivoCierre(typeof motivo === 'string' ? motivo : '');
        logoutUsuario();
        setUsuario(null);
        setTotalProductos(null);
        setModuloActivo('home');
        setAvisoDrive(null);
      } catch (err) {
        console.error('Error al cerrar sesión:', err);
      }
    },
    [limpiarTimersInactividad]
  );

  const iniciarTemporizadorInactividad = useCallback(() => {
    limpiarTimersInactividad();
    timerInactividadRef.current = setTimeout(() => {
      setSegundosRestantes(SEGUNDOS_AVISO);
      setMostrarAvisoInactividad(true);
    }, TIEMPO_INACTIVIDAD_MS);
  }, [limpiarTimersInactividad]);

  const continuarSesion = useCallback(() => {
    setMostrarAvisoInactividad(false);
    setSegundosRestantes(SEGUNDOS_AVISO);
    iniciarTemporizadorInactividad();
  }, [iniciarTemporizadorInactividad]);

  // Cuenta regresiva de 30 segundos cuando se abre el aviso
  useEffect(() => {
    if (!mostrarAvisoInactividad || !usuario) {
      if (intervaloCuentaRef.current) {
        clearInterval(intervaloCuentaRef.current);
        intervaloCuentaRef.current = null;
      }
      return;
    }

    intervaloCuentaRef.current = setInterval(() => {
      setSegundosRestantes((prev) => {
        if (prev <= 1) {
          clearInterval(intervaloCuentaRef.current);
          intervaloCuentaRef.current = null;
          handleLogout('Sesión cerrada automáticamente tras 5 minutos de inactividad.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (intervaloCuentaRef.current) {
        clearInterval(intervaloCuentaRef.current);
        intervaloCuentaRef.current = null;
      }
    };
  }, [mostrarAvisoInactividad, usuario, handleLogout]);

  // Escucha actividad del usuario solo mientras el modal de 30s NO esté visible
  useEffect(() => {
    if (!usuario) {
      limpiarTimersInactividad();
      setMostrarAvisoInactividad(false);
      return;
    }

    iniciarTemporizadorInactividad();

    const registrarActividad = () => {
      if (!mostrarAvisoRef.current) {
        iniciarTemporizadorInactividad();
      }
    };

    const eventos = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    eventos.forEach((ev) => window.addEventListener(ev, registrarActividad, { passive: true }));

    return () => {
      eventos.forEach((ev) => window.removeEventListener(ev, registrarActividad));
      limpiarTimersInactividad();
    };
  }, [usuario, iniciarTemporizadorInactividad, limpiarTimersInactividad]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setVerificandoSesion(false);
      return;
    }

    let activo = true;
    const validarSesion = async () => {
      try {
        const userData = await obtenerUsuarioActual();
        if (activo) {
          setUsuario(userData);
        }
      } catch (err) {
        console.warn('Sesión no válida o expirada:', err);
        logoutUsuario();
        if (activo) {
          setUsuario(null);
        }
      } finally {
        if (activo) {
          setVerificandoSesion(false);
        }
      }
    };

    validarSesion();
    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    if (!usuario) return;

    let activo = true;
    const cargarTotalProductos = async () => {
      try {
        const res = await api.get('productos/', { params: { page_size: 1 } });
        if (activo && typeof res.data?.count === 'number') {
          setTotalProductos(res.data.count);
        }
      } catch (err) {
        console.warn('No se pudo actualizar el contador de productos:', err);
      }
    };

    cargarTotalProductos();
    return () => {
      activo = false;
    };
  }, [usuario, refreshTrigger]);

  const dispararRefresco = () => {
    setRefreshTrigger((prev) => prev + 1);
  };

  const irAModulo = (idModulo) => {
    setMenuAbierto(null);
    setModuloActivo(idModulo);
  };

  const handleSincronizarDrive = async () => {
    setMenuAbierto(null);
    setSincronizandoDrive(true);
    setAvisoDrive(null);
    try {
      const res = await api.post('productos/sincronizar_drive/');
      setUltimaSyncDrive(formatearHoraWin98(new Date()));
      setAvisoDrive({
        ok: true,
        texto:
          res.data?.mensaje ||
          'Stock actualizado en Google Drive para consultabodega.netlify.app.',
      });
    } catch (err) {
      console.error('Error al sincronizar con Drive:', err);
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
        <div style={{ ...win98.window, maxWidth: '320px', padding: '14px 22px', textAlign: 'center' }}>
          Cargando sesión...
        </div>
      </div>
    );
  }

  if (!usuario) {
    return (
      <Login
        motivoCierre={motivoCierre}
        onLoginSuccess={(userData) => {
          setUsuario(userData);
          setModuloActivo('home');
          setMotivoCierre('');
          setMostrarAvisoInactividad(false);
          setSegundosRestantes(SEGUNDOS_AVISO);
          setMostrandoBoot(true);
        }}
      />
    );
  }

  if (mostrandoBoot) {
    return (
      <BootScreen
        usuario={usuario}
        esAdmin={esAdmin}
        onTerminar={() => setMostrandoBoot(false)}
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
                onClick={() => irAModulo('home')}
                style={win98.btn}
              >
                Inicio
              </button>
            )}
            <button type="button" onClick={() => handleLogout('')} style={win98.btn}>
              Cerrar sesión
            </button>
          </div>
        </header>

        {/* Barra de menú desplegable estilo Win98 */}
        <nav ref={menuRef} style={win98.menubar} aria-label="Menú principal">
          <div style={{ position: 'relative' }}>
            <span
              style={menuAbierto === 'archivo' ? win98.menuTriggerActive : win98.menuTrigger}
              onClick={() => setMenuAbierto(menuAbierto === 'archivo' ? null : 'archivo')}
            >
              Archivo
            </span>
            {menuAbierto === 'archivo' && (
              <div style={win98.menuDropdown}>
                <div style={win98.menuItem} onClick={() => irAModulo('home')}>
                  <span>Menú Principal</span>
                  <span style={{ color: '#555555' }}>Inicio</span>
                </div>
                <div style={win98.menuItem} onClick={handleSincronizarDrive}>
                  <span>Sincronizar Drive / Web</span>
                  <span style={{ color: '#555555' }}>CSV</span>
                </div>
                <div style={win98.menuDivider} />
                <div style={win98.menuItem} onClick={() => handleLogout('')}>
                  <span>Cerrar sesión</span>
                  <span style={{ color: '#555555' }}>Salir</span>
                </div>
              </div>
            )}
          </div>

          <div style={{ position: 'relative' }}>
            <span
              style={menuAbierto === 'operaciones' ? win98.menuTriggerActive : win98.menuTrigger}
              onClick={() =>
                setMenuAbierto(menuAbierto === 'operaciones' ? null : 'operaciones')
              }
            >
              Operaciones
            </span>
            {menuAbierto === 'operaciones' && (
              <div style={win98.menuDropdown}>
                <div style={win98.menuItem} onClick={() => irAModulo('ingreso')}>
                  <span>📥 Ingresar productos</span>
                  <span style={{ fontFamily: 'monospace' }}>[1]</span>
                </div>
                <div style={win98.menuItem} onClick={() => irAModulo('salida')}>
                  <span>📤 Registrar salida (OT)</span>
                  <span style={{ fontFamily: 'monospace' }}>[2]</span>
                </div>
                <div style={win98.menuItem} onClick={() => irAModulo('toma')}>
                  <span>📋 Toma de inventario</span>
                  <span style={{ fontFamily: 'monospace' }}>[3]</span>
                </div>
                <div style={win98.menuItem} onClick={() => irAModulo('pedidos')}>
                  <span>📦 Pedidos bajo mínimo</span>
                  <span style={{ fontFamily: 'monospace' }}>[5]</span>
                </div>
              </div>
            )}
          </div>

          <div style={{ position: 'relative' }}>
            <span
              style={menuAbierto === 'consultas' ? win98.menuTriggerActive : win98.menuTrigger}
              onClick={() => setMenuAbierto(menuAbierto === 'consultas' ? null : 'consultas')}
            >
              Consultas
            </span>
            {menuAbierto === 'consultas' && (
              <div style={win98.menuDropdown}>
                <div style={win98.menuItem} onClick={() => irAModulo('consulta')}>
                  <span>🔎 Consulta de stock</span>
                  <span style={{ fontFamily: 'monospace' }}>[4]</span>
                </div>
                <div style={win98.menuItem} onClick={() => irAModulo('kardex')}>
                  <span>📑 Historial (Kardex)</span>
                  <span style={{ fontFamily: 'monospace' }}>[6]</span>
                </div>
              </div>
            )}
          </div>

          {esAdmin && (
            <div style={{ position: 'relative' }}>
              <span
                style={menuAbierto === 'admin' ? win98.menuTriggerActive : win98.menuTrigger}
                onClick={() => setMenuAbierto(menuAbierto === 'admin' ? null : 'admin')}
              >
                Administración
              </span>
              {menuAbierto === 'admin' && (
                <div style={win98.menuDropdown}>
                  <div style={win98.menuItem} onClick={() => irAModulo('analisis_ml')}>
                    <span>📈 Análisis IA / ML</span>
                    <span style={{ fontFamily: 'monospace' }}>[7]</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Barra de herramientas rápida */}
        <div style={win98.toolbar} role="toolbar" aria-label="Accesos rápidos">
          <button
            type="button"
            onClick={() => irAModulo('home')}
            style={win98.toolBtn(moduloActivo === 'home')}
          >
            🏠 Inicio
          </button>
          <span style={win98.toolSep} />
          <button
            type="button"
            onClick={() => irAModulo('ingreso')}
            style={win98.toolBtn(moduloActivo === 'ingreso')}
          >
            📥 Ingreso
          </button>
          <button
            type="button"
            onClick={() => irAModulo('salida')}
            style={win98.toolBtn(moduloActivo === 'salida')}
          >
            📤 Salida
          </button>
          <button
            type="button"
            onClick={() => irAModulo('consulta')}
            style={win98.toolBtn(moduloActivo === 'consulta')}
          >
            🔎 Stock
          </button>
          <button
            type="button"
            onClick={() => irAModulo('pedidos')}
            style={win98.toolBtn(moduloActivo === 'pedidos')}
          >
            📦 Pedidos
          </button>
          <button
            type="button"
            onClick={() => irAModulo('kardex')}
            style={win98.toolBtn(moduloActivo === 'kardex')}
          >
            📑 Kardex
          </button>
          {esAdmin && (
            <>
              <span style={win98.toolSep} />
              <button
                type="button"
                onClick={() => irAModulo('analisis_ml')}
                style={win98.toolBtn(moduloActivo === 'analisis_ml')}
              >
                📈 IA / ML
              </button>
            </>
          )}
        </div>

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
              onSeleccionarModulo={irAModulo}
              totalProductos={totalProductos}
              esAdmin={esAdmin}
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

          {moduloActivo === 'analisis_ml' &&
            (esAdmin ? (
              <VistaAnalisisML onInventarioActualizado={dispararRefresco} />
            ) : (
              <div
                style={{
                  padding: '10px',
                  backgroundColor: '#fff2f2',
                  border: '1px solid #800000',
                  color: '#800000',
                }}
              >
                <p style={{ marginTop: 0, fontWeight: 'bold' }}>
                  Acceso restringido: el módulo de Análisis IA / ML es exclusivo para el rol Administrador.
                </p>
                <button
                  type="button"
                  onClick={() => irAModulo('home')}
                  style={win98.btn}
                >
                  Volver a Inicio
                </button>
              </div>
            ))}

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
                onClick={() => irAModulo('home')}
                style={win98.btn}
              >
                Volver a Inicio
              </button>
            </div>
          )}

          <div style={win98.statusbar}>
            <div style={win98.statusPanel}>
              Operador: <strong>{usuario.username}</strong>{' '}
              {esAdmin && <span style={{ color: '#800000' }}>(Admin)</span>}
            </div>
            <div style={win98.statusPanel}>
              Repuestos en BD: <strong>{totalProductos !== null ? totalProductos : '...'}</strong>
            </div>
            <div style={win98.statusPanel}>
              Web/Drive:{' '}
              <strong style={{ color: ultimaSyncDrive ? '#006400' : '#333333' }}>
                {sincronizandoDrive
                  ? 'Sincronizando...'
                  : ultimaSyncDrive
                  ? `Sync ${ultimaSyncDrive}`
                  : 'Listo'}
              </strong>
            </div>
            <div style={{ ...win98.statusPanel, flex: '0 0 auto', fontFamily: 'monospace' }}>
              {horaActual}
            </div>
          </div>
        </main>
      </div>

      {mostrarAvisoInactividad && (
        <div style={win98.modalBackdrop} role="dialog" aria-modal="true">
          <div style={win98.modalBox}>
            <div style={win98.titlebar}>
              <span>Aviso de inactividad</span>
            </div>
            <div style={{ padding: '12px' }}>
              <p style={{ marginTop: 0, marginBottom: '8px', lineHeight: 1.4 }}>
                Han pasado <strong>5 minutos</strong> sin actividad en el sistema.
              </p>
              <p style={{ marginTop: 0, marginBottom: '14px', lineHeight: 1.4 }}>
                La sesión se cerrará automáticamente en{' '}
                <strong style={{ color: '#800000', fontSize: '14px' }}>
                  {segundosRestantes} segundo{segundosRestantes === 1 ? '' : 's'}
                </strong>{' '}
                si no respondes.
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  autoFocus
                  onClick={continuarSesion}
                  style={win98.btn}
                >
                  Continuar sesión
                </button>
                <button
                  type="button"
                  onClick={() => handleLogout('')}
                  style={win98.btn}
                >
                  Cerrar ahora
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}