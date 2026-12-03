import { useMemo } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { jwtDecode } from 'jwt-decode';

const secciones = [
  {
    titulo: 'Datos',
    items: [
      { path: '/', label: 'Panel general' },
      { path: '/importar', label: 'Importaciones' },
      { path: '/visor', label: 'Visor de facturas' },
    ],
  },
  {
    titulo: 'Parametrización',
    items: [
      { path: '/aprovechadores', label: 'Aprovechadores' },
      { path: '/tarifas', label: 'Tarifas' },
      { path: '/tasas-interes', label: 'Tasas de interés' },
    ],
  },
  {
    titulo: 'Liquidación',
    items: [
      { path: '/reliquidacion', label: 'Reliquidación' },
      { path: '/consolidados', label: 'Consolidados' },
      { path: '/ajustes', label: 'Ajustes' },
      { path: '/novedades', label: 'Novedades' },
    ],
  },
  {
    titulo: 'Seguimiento',
    items: [
      { path: '/control', label: 'Control de devoluciones' },
      { path: '/reportes', label: 'Reportes' },
    ],
  },
];

const titulos: Record<string, [string, string]> = Object.fromEntries(
  secciones.flatMap((s) => s.items.map((i) => [i.path, [s.titulo, i.label]]))
);

/** Usuario de la sesión (login guardado en el token). */
function usuarioSesion(): string {
  try {
    const token = localStorage.getItem('jwt_token');
    return token ? (jwtDecode<{ sub?: string }>(token).sub ?? '') : '';
  } catch {
    return '';
  }
}

export default function MainLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const usuario = useMemo(usuarioSesion, []);
  const [seccion, pagina] = titulos[location.pathname] ?? ['', ''];

  const handleLogout = () => {
    localStorage.removeItem('jwt_token');
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-fondo flex text-slate-800">
      <aside className="w-60 shrink-0 bg-petroleo-900 text-petroleo-100 flex flex-col justify-between">
        <div>
          <div className="px-6 pt-7 pb-6 border-b border-white/10">
            <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-verde-300">Reliquidación de</p>
            <p className="text-base font-bold text-white leading-tight">Devoluciones</p>
          </div>

          <nav className="px-3 py-5 space-y-5">
            {secciones.map((s) => (
              <div key={s.titulo}>
                <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-petroleo-300/70">{s.titulo}</p>
                <div className="space-y-0.5">
                  {s.items.map((item) => {
                    const activo = location.pathname === item.path;
                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        className={`block rounded-md px-3 py-2 text-sm transition-colors border-l-[3px] ${
                          activo
                            ? 'bg-white/10 text-white font-semibold border-verde-400'
                            : 'border-transparent text-petroleo-200 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="p-3 border-t border-white/10">
          <button
            onClick={handleLogout}
            className="w-full rounded-md px-3 py-2 text-left text-sm text-petroleo-200 hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      <main className="flex-1 flex flex-col h-screen overflow-hidden">
        <header className="h-14 shrink-0 bg-white border-b border-borde flex items-center justify-between px-8">
          <p className="text-sm text-slate-400">
            {seccion && <>{seccion} <span className="mx-1.5">/</span></>}
            <span className="font-semibold text-petroleo-800">{pagina}</span>
          </p>
          {usuario && (
            <div className="flex items-center gap-2.5">
              <span className="text-sm font-semibold text-petroleo-900">{usuario}</span>
              <span className="h-8 w-8 rounded-full bg-petroleo-700 text-white text-[11px] font-bold flex items-center justify-center uppercase">
                {usuario.slice(0, 2)}
              </span>
            </div>
          )}
        </header>

        <div className="flex-1 overflow-auto px-8 py-7">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
