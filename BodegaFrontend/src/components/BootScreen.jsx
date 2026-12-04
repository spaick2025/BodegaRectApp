// src/components/BootScreen.jsx
import { useEffect, useState } from 'react';

const PASOS_BOOT = [
  'Iniciando subsistema de bodega...',
  'Verificando perfil de operador y permisos...',
  'Sincronizando parámetros de catálogo y stock...',
  'Preparando entorno de escritorio...',
];

const LOGO_WEBP_SRC = '/logo-rectificadora.webp';

export default function BootScreen({ usuario, esAdmin = false, onTerminar }) {
  const [pasoIdx, setPasoIdx] = useState(0);
  const [progreso, setProgreso] = useState(15);
  const [errorLogo, setErrorLogo] = useState(false);

  useEffect(() => {
    const pasosTimer = setInterval(() => {
      setPasoIdx((prev) => (prev < PASOS_BOOT.length - 1 ? prev + 1 : prev));
    }, 550);

    const barraTimer = setInterval(() => {
      setProgreso((prev) => (prev < 100 ? Math.min(100, prev + 14) : 100));
    }, 260);

    const finTimer = setTimeout(() => {
      if (typeof onTerminar === 'function') {
        onTerminar();
      }
    }, 2300);

    return () => {
      clearInterval(pasosTimer);
      clearInterval(barraTimer);
      clearTimeout(finTimer);
    };
  }, [onTerminar]);

  useEffect(() => {
    const alPresionarTecla = (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        if (typeof onTerminar === 'function') {
          onTerminar();
        }
      }
    };
    window.addEventListener('keydown', alPresionarTecla);
    return () => window.removeEventListener('keydown', alPresionarTecla);
  }, [onTerminar]);

  const bloquesTotal = 20;
  const bloquesActivos = Math.round((progreso / 100) * bloquesTotal);

  return (
    <div
      onClick={() => typeof onTerminar === 'function' && onTerminar()}
      title="Clic o presiona Enter para continuar al menú"
      style={{
        minHeight: '100vh',
        width: '100%',
        backgroundColor: '#000000',
        color: '#ffffff',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '28px 32px',
        boxSizing: 'border-box',
        fontFamily: '"MS Sans Serif", "Microsoft Sans Serif", Tahoma, Arial, sans-serif',
        cursor: 'pointer',
        userSelect: 'none',
      }}
    >
      <style>{`
        @keyframes rmrLogoEntradaPulso {
          0% {
            opacity: 0;
            transform: scale(0.88);
          }
          30% {
            opacity: 1;
            transform: scale(1.03);
          }
          55% {
            transform: scale(1);
          }
          78% {
            transform: scale(1.035);
          }
          100% {
            opacity: 1;
            transform: scale(1);
          }
        }

        .rmr-logo-animado {
          animation: rmrLogoEntradaPulso 1.8s ease-out forwards;
          will-change: transform, opacity;
        }
      `}</style>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '12px',
          color: '#b8c4d0',
          borderBottom: '1px solid #2b3440',
          paddingBottom: '8px',
        }}
      >
        <span>RMR BIOS / WMS KERNEL · RENGO, CHILE</span>
        <span>
          OPERADOR: <strong style={{ color: '#ffffff' }}>{usuario?.username || 'OPERADOR'}</strong>
          {esAdmin && <span style={{ color: '#ffcc00' }}> [ADMIN]</span>}
        </span>
      </div>

      <div
        style={{
          maxWidth: '580px',
          width: '100%',
          margin: '0 auto',
          backgroundColor: '#c0c0c0',
          color: '#000000',
          borderTop: '3px solid #ffffff',
          borderLeft: '3px solid #ffffff',
          borderRight: '3px solid #0a0a0a',
          borderBottom: '3px solid #0a0a0a',
          boxShadow: 'inset -1px -1px 0 #808080, 0 0 0 2px #000080',
          padding: '3px',
        }}
      >
        <div
          style={{
            background: 'linear-gradient(90deg, #000080, #1084d0)',
            color: '#ffffff',
            padding: '4px 8px',
            fontWeight: 'bold',
            fontSize: '12px',
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <span>Rectificadora Motores Rengo</span>
          <span>v98.2</span>
        </div>

        <div
          style={{
            padding: '22px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: '20px',
            flexWrap: 'wrap',
            backgroundColor: '#c0c0c0',
          }}
        >
          <div
            className="rmr-logo-animado"
            style={{
              width: '108px',
              height: '108px',
              backgroundColor: '#ffffff',
              borderTop: '2px solid #808080',
              borderLeft: '2px solid #808080',
              borderRight: '2px solid #ffffff',
              borderBottom: '2px solid #ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '4px',
              boxSizing: 'border-box',
              flexShrink: 0,
            }}
          >
            {!errorLogo ? (
              <img
                src={LOGO_WEBP_SRC}
                alt="Logo Rectificadora Motores Rengo"
                onError={() => setErrorLogo(true)}
                style={{
                  maxWidth: '100%',
                  maxHeight: '100%',
                  objectFit: 'contain',
                  display: 'block',
                }}
              />
            ) : (
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  backgroundColor: '#000080',
                  color: '#ffcc00',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 'bold',
                  fontSize: '20px',
                }}
              >
                RMR
              </div>
            )}
          </div>

          <div style={{ flex: 1, minWidth: '220px' }}>
            <div
              style={{
                fontSize: '20px',
                fontWeight: 'bold',
                color: '#000000',
                lineHeight: 1.2,
              }}
            >
              RECTIFICADORA
              <span
                style={{
                  display: 'block',
                  color: '#000080',
                  fontSize: '22px',
                }}
              >
                MOTORES RENGO
              </span>
            </div>
            <div
              style={{
                marginTop: '6px',
                fontSize: '12px',
                color: '#222222',
                borderTop: '1px solid #808080',
                paddingTop: '6px',
              }}
            >
              Control de Bodega, Stock, Órdenes de Trabajo y Sincronización
            </div>
          </div>
        </div>

        <div style={{ padding: '0 20px 18px 20px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '11px',
              marginBottom: '5px',
              color: '#111111',
            }}
          >
            <span>{PASOS_BOOT[pasoIdx]}</span>
            <span style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>{progreso}%</span>
          </div>

          <div
            style={{
              backgroundColor: '#ffffff',
              borderTop: '2px solid #808080',
              borderLeft: '2px solid #808080',
              borderRight: '2px solid #ffffff',
              borderBottom: '2px solid #ffffff',
              padding: '2px',
              display: 'grid',
              gridTemplateColumns: `repeat(${bloquesTotal}, 1fr)`,
              gap: '2px',
              height: '16px',
              boxSizing: 'border-box',
            }}
          >
            {Array.from({ length: bloquesTotal }).map((_, i) => (
              <div
                key={i}
                style={{
                  backgroundColor: i < bloquesActivos ? '#000080' : 'transparent',
                }}
              />
            ))}
          </div>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '11px',
          color: '#9aa7b4',
          borderTop: '1px solid #2b3440',
          paddingTop: '8px',
        }}
      >
        <span>Rectificadora de Motores · Rengo</span>
        <span>Presiona Enter o haz clic para omitir</span>
      </div>
    </div>
  );
}