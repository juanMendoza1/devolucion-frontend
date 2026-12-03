import { Fragment, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { reliquidacionApi } from '../../api/reliquidacion';
import type { DevolucionMaestro, DesgloseMes } from '../../types/reliquidacion';
import { fmtFecha, fmtNumero, fmtPct, fmtValor, periodo } from '../../utils/formato';

export default function ModuloConsolidados() {
  const [seleccionado, setSeleccionado] = useState<number | null>(null);
  const [filtro, setFiltro] = useState('');
  const { data: consolidados = [], isLoading, isError } = useQuery({
    queryKey: ['consolidados'],
    queryFn: reliquidacionApi.getConsolidados,
  });

  useEffect(() => {
    if (seleccionado === null && consolidados.length > 0) setSeleccionado(consolidados[0].id);
  }, [consolidados, seleccionado]);

  const visibles = consolidados.filter((c) => c.nombreDevolucion.toLowerCase().includes(filtro.trim().toLowerCase()));
  const elegido = consolidados.find((c) => c.id === seleccionado);
  const granTotal = consolidados.reduce((s, c) => s + Number(c.totalDevolucion || 0), 0);

  return (
    <div className="max-w-7xl space-y-5">
      <div className="page-header">
        <div>
          <h1 className="page-title">Consolidados</h1>
          <p className="page-subtitle">Devoluciones calculadas y su detalle mensual por tarifa.</p>
        </div>
      </div>

      {isLoading ? (
        <div className="card empty-state"><span className="spinner mr-2" /> Cargando consolidados...</div>
      ) : isError ? (
        <div className="card empty-state text-red-600">No se pudieron cargar los consolidados.</div>
      ) : consolidados.length === 0 ? (
        <div className="card empty-state">Sin devoluciones calculadas.</div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[20rem_minmax(0,1fr)] gap-5 items-start">
          <div className="card overflow-hidden">
            <div className="card-header">
              <div>
                <p className="card-title">Devoluciones</p>
                <p className="card-hint">{consolidados.length} · {fmtValor(granTotal)}</p>
              </div>
            </div>
            {consolidados.length > 5 && (
              <div className="px-4 py-3 border-b border-borde">
                <input className="input py-1.5" placeholder="Buscar" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
              </div>
            )}
            <ul className="divide-y divide-borde max-h-[70vh] overflow-auto">
              {visibles.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => setSeleccionado(c.id)}
                    className={`w-full text-left px-5 py-3 cursor-pointer transition-colors border-l-[3px] ${seleccionado === c.id ? 'bg-petroleo-50 border-petroleo-600' : 'hover:bg-fondo border-transparent'}`}
                  >
                    <div className="flex justify-between gap-2">
                      <span className="text-sm font-semibold text-petroleo-900 truncate">{c.nombreDevolucion}</span>
                      {c.esDemo && <span className="badge-off">prueba</span>}
                    </div>
                    <div className="mt-1 flex justify-between text-xs text-slate-500 tabular-nums">
                      <span>#{c.id} · {fmtNumero(c.cantidadRegistros)} usuarios</span>
                      <span className="font-semibold text-petroleo-800">{fmtValor(c.totalDevolucion)}</span>
                    </div>
                  </button>
                </li>
              ))}
              {visibles.length === 0 && <li className="empty-state">Sin coincidencias.</li>}
            </ul>
          </div>

          {elegido ? <DetalleConsolidado maestro={elegido} /> : <div className="card empty-state">Seleccione una devolución.</div>}
        </div>
      )}
    </div>
  );
}

interface GrupoTarifa {
  jobId: string;
  concepto: string;
  inicio: DesgloseMes;
  fin: DesgloseMes;
  usuarios: number;
  capital: number;
  intereses: number;
  total: number;
  meses: DesgloseMes[];
}

function DetalleConsolidado({ maestro }: { maestro: DevolucionMaestro }) {
  const [abiertos, setAbiertos] = useState<string[]>([]);
  const { data: meses = [], isLoading, isError } = useQuery({
    queryKey: ['consolidado-detalle', maestro.id],
    queryFn: () => reliquidacionApi.getDesgloseMaestro(maestro.id),
  });

  useEffect(() => setAbiertos([]), [maestro.id]);

  const grupos = useMemo<GrupoTarifa[]>(() => {
    const porJob = new Map<string, DesgloseMes[]>();
    meses.forEach((m: DesgloseMes) => porJob.set(m.jobId, [...(porJob.get(m.jobId) ?? []), m]));
    return [...porJob.entries()].map(([jobId, filas]) => ({
      jobId,
      concepto: filas[0].concepto,
      inicio: filas[0],
      fin: filas[filas.length - 1],
      usuarios: Math.max(...filas.map((f) => f.usuarios || 0)),
      capital: filas.reduce((s, f) => s + (f.capital || 0), 0),
      intereses: filas.reduce((s, f) => s + (f.intereses || 0), 0),
      total: filas.reduce((s, f) => s + (f.total || 0), 0),
      meses: filas,
    }));
  }, [meses]);

  const total = Number(maestro.totalDevolucion) || grupos.reduce((s, g) => s + g.total, 0);
  const alternar = (jobId: string) =>
    setAbiertos((prev) => (prev.includes(jobId) ? prev.filter((j) => j !== jobId) : [...prev, jobId]));

  return (
    <div className="space-y-5 min-w-0">
      <div className="card overflow-hidden">
        <div className="card-header">
          <div>
            <p className="card-title">{maestro.nombreDevolucion}</p>
            <p className="card-hint">
              #{maestro.id} · calculada {fmtFecha(maestro.fechaCalculo)}{maestro.usuario ? ` por ${maestro.usuario}` : ''}
            </p>
          </div>
        </div>
        <div className="stat-strip grid-cols-2 lg:grid-cols-4 border-b-0">
          <div className="stat">
            <p className="stat-label">Usuarios</p>
            <p className="stat-value text-sm">{fmtNumero(maestro.cantidadRegistros)}</p>
            <p className="text-[11px] text-slate-500">{fmtNumero(maestro.cantidadTarifas)} tarifa(s)</p>
          </div>
          <div className="stat"><p className="stat-label">Capital</p><p className="stat-value text-sm">{fmtValor(maestro.totalCapital)}</p></div>
          <div className="stat"><p className="stat-label">Intereses</p><p className="stat-value text-sm">{fmtValor(maestro.totalIntereses)}</p></div>
          <div className="stat bg-verde-50/60"><p className="stat-label">Total</p><p className="stat-value text-sm">{fmtValor(maestro.totalDevolucion)}</p></div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="card-header">
          <div>
            <p className="card-title">Detalle por tarifa</p>
            <p className="card-hint">Seleccione una tarifa para ver sus meses.</p>
          </div>
          {grupos.length > 1 && (
            <button className="btn-link text-xs" onClick={() => setAbiertos(abiertos.length ? [] : grupos.map((g) => g.jobId))}>
              {abiertos.length ? 'Cerrar todas' : 'Abrir todas'}
            </button>
          )}
        </div>

        {isLoading ? (
          <div className="empty-state"><span className="spinner mr-2" /> Cargando detalle...</div>
        ) : isError ? (
          <div className="empty-state text-red-600">No se pudo cargar el detalle.</div>
        ) : grupos.length === 0 ? (
          <div className="empty-state">Sin meses registrados.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base whitespace-nowrap text-[13px]">
              <thead>
                <tr>
                  <th>Tarifa</th>
                  <th className="text-right">Usuarios</th>
                  <th className="text-right">Capital</th>
                  <th className="text-right">Intereses</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {grupos.map((g) => {
                  const abierto = abiertos.includes(g.jobId);
                  const part = total ? (g.total / total) * 100 : 0;
                  return (
                    <Fragment key={g.jobId}>
                      <tr onClick={() => alternar(g.jobId)} className={`cursor-pointer ${abierto ? 'bg-petroleo-50 hover:bg-petroleo-50' : ''}`}>
                        <td>
                          <p className="font-semibold text-petroleo-900">{g.concepto} · {periodo(g.inicio.mes, g.inicio.anio)}</p>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {periodo(g.inicio.mes, g.inicio.anio)} a {periodo(g.fin.mes, g.fin.anio)} · {g.meses.length} meses · <span className="text-petroleo-600 font-semibold">{abierto ? 'ocultar' : 'ver meses'}</span>
                          </p>
                        </td>
                        <td className="text-right tabular-nums">{fmtNumero(g.usuarios)}</td>
                        <td className="text-right tabular-nums text-slate-600">{fmtValor(g.capital)}</td>
                        <td className="text-right tabular-nums text-slate-600">{fmtValor(g.intereses)}</td>
                        <td className="text-right">
                          <p className="tabular-nums font-bold text-petroleo-900">{fmtValor(g.total)}</p>
                          <div className="mt-1 flex items-center justify-end gap-2">
                            <div className="h-1 w-20 rounded-full bg-petroleo-100 overflow-hidden">
                              <div className="h-1 rounded-full bg-petroleo-500" style={{ width: `${Math.min(100, Math.abs(part))}%` }} />
                            </div>
                            <span className="text-[11px] tabular-nums text-slate-500">{fmtPct(part, 1)}</span>
                          </div>
                        </td>
                      </tr>
                      {abierto && (
                        <tr className="hover:bg-transparent">
                          <td colSpan={5} className="p-0 bg-fondo">
                            <table className="table-base text-xs">
                              <thead>
                                <tr>
                                  <th className="pl-10">Periodo</th>
                                  <th className="text-right">Usuarios</th>
                                  <th className="text-right">Capital</th>
                                  <th className="text-right">Interés del mes</th>
                                  <th className="text-right">Acumulado</th>
                                </tr>
                              </thead>
                              <tbody>
                                {g.meses.map((m) => (
                                  <tr key={`${m.anio}-${m.mes}`}>
                                    <td className="pl-10 font-semibold tabular-nums">{periodo(m.mes, m.anio)}</td>
                                    <td className="text-right tabular-nums text-slate-500">{fmtNumero(m.usuarios)}</td>
                                    <td className="text-right tabular-nums text-slate-500">{fmtValor(m.capital || 0)}</td>
                                    <td className="text-right tabular-nums text-slate-500">{fmtValor(m.intereses || 0)}</td>
                                    <td className="text-right tabular-nums font-semibold text-petroleo-900">{fmtValor(m.total || 0)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-petroleo-50 text-petroleo-900 border-t-2 border-petroleo-200">
                  <td colSpan={2} className="font-semibold text-xs uppercase tracking-widest text-petroleo-700">Total consolidado</td>
                  <td className="text-right tabular-nums">{fmtValor(grupos.reduce((s, g) => s + g.capital, 0))}</td>
                  <td className="text-right tabular-nums">{fmtValor(grupos.reduce((s, g) => s + g.intereses, 0))}</td>
                  <td className="text-right tabular-nums font-bold">{fmtValor(grupos.reduce((s, g) => s + g.total, 0))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
