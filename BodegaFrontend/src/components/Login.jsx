// src/components/Login.jsx
import { useState } from 'react';
import { loginUsuario } from '../services/api';

export default function Login({ onLoginSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setCargando(true);
    try {
      const usuario = await loginUsuario(username, password);
      onLoginSuccess(usuario);
    } catch (err) {
      const detalle =
        err.response?.data?.detail ||
        'Usuario o contraseña inválidos. Verifica tus datos en Django.';
      setError(detalle);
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

        <form onSubmit={handleSubmit} className="w98-window-body">
          <p style={{ marginTop: 0, marginBottom: '10px' }}>
            Rectificadora Motores Rengo — Ingrese usuario y contraseña:
          </p>

          {error && (
            <div className="w98-status-err" style={{ marginBottom: '10px' }}>
              {error}
            </div>
          )}

          <div style={{ marginBottom: '8px' }}>
            <label className="w98-label">Usuario:</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoFocus
              className="w98-input"
            />
          </div>

          <div style={{ marginBottom: '12px' }}>
            <label className="w98-label">Contraseña:</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w98-input"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="submit" disabled={cargando} className="w98-btn">
              {cargando ? 'Validando...' : 'Aceptar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}