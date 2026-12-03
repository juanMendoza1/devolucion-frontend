import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '../api/axios';
import type { LoginCredentials, AuthResponse } from '../types/auth';

export default function Login() {
  const navigate = useNavigate();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');

  const loginMutation = useMutation({
    mutationFn: async (credentials: LoginCredentials) => {
      const response = await api.post<AuthResponse>('/auth/login', credentials);
      return response.data;
    },
    onSuccess: (data) => {
      localStorage.setItem('jwt_token', data.token);
      toast.success(data.message || 'Bienvenido al sistema');
      navigate('/');
    },
    onError: () => {
      toast.error('Credenciales incorrectas');
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!login || !password) {
      toast.error('Por favor completa los campos');
      return;
    }
    loginMutation.mutate({ login, password });
  };

  return (
    <div className="min-h-screen flex bg-fondo">
      {/* Panel de marca */}
      <div className="hidden lg:flex w-[40%] max-w-lg bg-petroleo-900 text-petroleo-100 flex-col justify-between p-12">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-verde-300">Reliquidación de</p>
          <p className="text-3xl font-bold text-white leading-tight">Devoluciones</p>
          <div className="mt-4 h-1 w-14 rounded-full bg-verde-400" />
        </div>

        <p className="text-lg font-semibold text-white leading-snug max-w-sm">
          Reliquidación y control de devoluciones del servicio de aseo.
        </p>

        <p className="text-xs text-petroleo-300/70">Acceso restringido a personal autorizado.</p>
      </div>

      {/* Formulario */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="lg:hidden mb-8 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-verde-600">Reliquidación de</p>
            <p className="text-2xl font-bold text-petroleo-900">Devoluciones</p>
          </div>

          <div className="card shadow-elevada">
            <div className="card-body p-8">
              <h1 className="page-title">Iniciar sesión</h1>

              <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
                <div>
                  <label htmlFor="login" className="label">Usuario</label>
                  <input
                    id="login"
                    type="text"
                    value={login}
                    onChange={(e) => setLogin(e.target.value)}
                    className="input"
                    placeholder="Usuario"
                    autoComplete="username"
                  />
                </div>

                <div>
                  <label htmlFor="password" className="label">Contraseña</label>
                  <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input"
                    placeholder="••••••••"
                    autoComplete="current-password"
                  />
                </div>

                <div className="pt-2">
                  <button type="submit" disabled={loginMutation.isPending} className="btn-primary w-full py-2.5">
                    {loginMutation.isPending ? (
                      <>
                        <span className="spinner" />
                        Validando...
                      </>
                    ) : (
                      'Iniciar sesión'
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
