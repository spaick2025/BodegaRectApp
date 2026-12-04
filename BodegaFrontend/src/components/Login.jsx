// src/components/Login.jsx
import { useRef, useState } from 'react';
import { loginUsuario } from '../services/api';

export default function Login({ onLoginSuccess, motivoCierre = '' }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  const inputUsuarioRef = useRef(null);
  const inputPasswordRef = useRef(null);

  const handleLimpiar = () => {
    setUsername('');
    setPassword('');
    setError('');
    if (inputUsuarioRef.current) {
      inputUsuarioRef.current.focus();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const usuarioLimpio = username.trim();

    if (!usuarioLimpio && !password) {
      setError('Debe ingresar su usuario y contraseña.');
      inputUsuarioRef.current?.focus();
      return;
    }

    if (!usuarioLimpio) {
      setError('Por favor, ingrese su nombre de usuario.');
      inputUsuarioRef.current?.focus();
      return;
    }

    if (!password) {
      setError('Por favor, ingrese su contraseña.');
      inputPasswordRef.current?.focus();
      return;
    }

    setError('');
    setCargando(true);

    try {
      const usuario = await loginUsuario(usuarioLimpio, password);
      onLoginSuccess(usuario);
    } catch (err) {
      console.error('Error al iniciar sesión:', err);
      if (!err.response) {
        setError(
          'No hay conexión con el servidor de bodega. Verifica que el backend esté activo.'
        );
      } else if (err.response.status === 401) {
        setError('Usuario o contraseña incorrectos.');
      } else {
        const detalle =
          err.response?.data?.error ||
          err.response?.data?.detail ||
          'No se pudo iniciar sesión. Verifica tus datos.';
        setError(detalle);
      }
      setPassword('');
      inputPasswordRef.current?.focus();
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="w98-desktop-center">
      <div className="w98-window" style={{ width: '100%', maxWidth: '370px' }}>
        <div className="w98-titlebar">
          <div className="w98-titlebar-left">
            <span>Iniciar sesión en Bodega</span>
          </div>
          <span>[?]</span>
        </div>

        <form onSubmit={handleSubmit} noValidate className="w98-window-body">
          <p style={{ marginTop: 0, marginBottom: '10px' }}>
            Rectificadora Motores Rengo — Ingrese usuario y contraseña:
          </p>

          {motivoCierre && !error && (
            <div
              className="w98-inset"
              style={{
                backgroundColor: '#ffffe6',
                color: '#000000',
                padding: '6px 8px',
                marginBottom: '10px',
                fontSize: '12px',
              }}
            >
              {motivoCierre}
            </div>
          )}

          {error && (
            <div className="w98-status-err" style={{ marginBottom: '10px' }}>
              {error}
            </div>
          )}

          <div style={{ marginBottom: '8px' }}>
            <label className="w98-label">Usuario:</label>
            <input
              ref={inputUsuarioRef}
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (error) setError('');
              }}
              disabled={cargando}
              autoComplete="username"
              autoFocus
              className="w98-input"
            />
          </div>

          <div style={{ marginBottom: '12px' }}>
            <label className="w98-label">Contraseña:</label>
            <input
              ref={inputPasswordRef}
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError('');
              }}
              disabled={cargando}
              autoComplete="current-password"
              className="w98-input"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button
              type="button"
              onClick={handleLimpiar}
              disabled={cargando}
              className="w98-btn"
            >
              Limpiar
            </button>
            <button type="submit" disabled={cargando} className="w98-btn">
              {cargando ? 'Validando...' : 'Aceptar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}