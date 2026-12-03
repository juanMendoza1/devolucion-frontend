import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { reliquidacionApi } from '../../api/reliquidacion';
import {
  TIPOS_NOVEDAD, finalizarRetirado, getNovedades, getResumenNovedadesLiquidacion, revertirFinalizacion,
  type Novedad, type TipoNovedad,
} from '../../api/novedades';
import { descargarNovedades } from '../../api/reportes';
import { useDebounce } from '../../hooks/useDebounce';
import { confirmar } from '../../utils/confirmar';
import { MESES, fmtNumero, fmtValor, mensajeError, periodo } from '../../utils/formato';

const TAMANO = 25;
const BADGE: Record<TipoNovedad, string> = { RETIRADO: 'badge-warn', DXD: 'badge-off', SIN_TARIFA: 'badge-error' };

export default function ModuloNovedades() {
  const queryClient = useQueryClient();
  const [maestroId, setMaestroId] = useState<number | null>(null);
  const [tipo, setTipo] = useState<'' | TipoNovedad>('');
  const [jobId, setJobId] = useState('');
  const [codigo, setCodigo] = useState('');
  const [page, setPage] = useState(0);
  const [aFinalizar, setAFinalizar] = useState<Novedad | null>(null);
  const codigoDebounced = useDebounce(codigo, 400);

  useEffect(() => setPage(0), [maestroId, tipo, jobId, codigoDebounced]);

  const { data: devoluciones = [], isLoading: cargandoDevoluciones } = useQuery({
    queryKey: ['consolidados-novedades'],
    queryFn: reliquidacionApi.getConsolidados,
  });
  const produccion = devoluciones.filter((d) => !d.esDemo);

  const { data: resumen } = useQuery({
    queryKey: ['novedades-resumen', maestroId],
    queryFn: () => getResumenNovedadesLiquidacion(maestroId!),
    enabled: maestroId !== null,
  });

  const { data: pagina, isFetching, isError } = useQuery({
    queryKey: ['novedades', maestroId, tipo, jobId, codigoDebounced, page],
    queryFn: () => getNovedades(maestroId!, { tipo, jobId, codigo: codigoDebounced, page, size: TAMANO }),
    enabled: maestroId !== null,
    placeholderData: (prev) => prev,
  });

  const refrescar = () => {
    queryClient.invalidateQueries({ queryKey: ['novedades'] });
    queryClient.invalidateQueries({ queryKey: ['novedades-resumen'] });
  };

  const revertir = useMutation({
    mutationFn: revertirFinalizacion,
    onSuccess: (d: any) => { toast.success(d?.mensaje || 'Finalización retirada.'); refrescar(); },
    onError: (e) => toast.error(mensajeError(e, 'No se pudo retirar la finalización.')),
  });

  const descarga = useMutation({
    mutationFn: (id: number) => descargarNovedades(id),
    onSuccess: (nombre) => toast.success(`Descargado: ${nombre}`),
    onError: () => toast.error('No se pudo generar el Excel.'),
  });

  const conteo = (t: TipoNovedad) => resumen?.tipos.find((x) => x.tipo === t);
  const retirados = conteo('RETIRADO');

  const pedirRevertir = async (n: Novedad) => {
    const ok = await confirmar({
      titulo: `¿Quitar la finalización de ${n.codigoDataease}?`,
      detalle: 'Los intereses se recuperan al reliquidar nuevamente la tarifa.',
      textoConfirmar: 'Quitar',
      peligroso: true,
    });
    if (ok && n.finalizacion) revertir.mutate(n.finalizacion.id);
  };

  return (
    <div className="max-w-7xl space-y-5">
      <div className="page-header">
        <div>
          <h1 className="page-title">Novedades de liquidación</h1>
          <p className="page-subtitle">Retirados, desocupados y usuarios sin tarifa de cada devolución.</p>
        </div>
        <div className="flex items-end gap-3">
          <div className="w-80">
            <label className="label" htmlFor="nov-devolucion">Devolución</label>
            <select
              id="nov-devolucion"
              className="input cursor-pointer"
              value={maestroId ?? ''}
              onChange={(e) => { setMaestroId(e.target.value ? Number(e.target.value) : null); setJobId(''); }}
              disabled={cargandoDevoluciones}
            >
              <option value="">{cargandoDevoluciones ? 'Cargando...' : 'Seleccione'}</option>
              {produccion.map((d) => <option key={d.id} value={d.id}>{d.nombreDevolucion}</option>)}
            </select>
          </div>
          {maestroId !== null && (
            <button className="btn-secondary" disabled={descarga.isPending} onClick={() => descarga.mutate(maestroId)}>
              {descarga.isPending && <span className="spinner" />} Excel
            </button>
          )}
        </div>
      </div>

      {maestroId === null ? (
        <div className="card empty-state">Seleccione una devolución.</div>
      ) : (
        <div className="card overflow-hidden">
          <div className="stat-strip grid-cols-2 md:grid-cols-4">
            <div className="stat">
              <p className="stat-label">Retirados</p>
              <p className="stat-value">{fmtNumero(retirados?.usuarios ?? 0)}</p>
              <p className="text-[11px] text-slate-500">
                {fmtNumero(retirados?.con_interes ?? 0)} causan interés · {fmtNumero(retirados?.finalizados ?? 0)} finalizados
              </p>
            </div>
            <div className="stat">
              <p className="stat-label">Desocupados (DXD)</p>
              <p className="stat-value">{fmtNumero(conteo('DXD')?.usuarios ?? 0)}</p>
              <p className="text-[11px] text-slate-500">Liquidados con capital 0</p>
            </div>
            <div className="stat">
              <p className="stat-label">Sin tarifa</p>
              <p className="stat-value">{fmtNumero(conteo('SIN_TARIFA')?.usuarios ?? 0)}</p>
              <p className="text-[11px] text-slate-500">No se reliquidan</p>
            </div>
            <div className="stat">
              <p className="stat-label">Tarifas</p>
              <p className="stat-value">{fmtNumero(resumen?.tarifas.length ?? 0)}</p>
            </div>
          </div>

          <div className="px-5 py-3 border-b border-borde flex flex-wrap items-center gap-3">
            <div className="segmented">
              {(['', 'RETIRADO', 'DXD', 'SIN_TARIFA'] as const).map((t) => (
                <button key={t || 'todos'} className={`segmented-item ${tipo === t ? 'segmented-item-active' : ''}`} onClick={() => setTipo(t)}>
                  {t ? TIPOS_NOVEDAD[t] : 'Todas'}
                </button>
              ))}
            </div>
            <select className="input w-64 py-1.5 cursor-pointer" value={jobId} onChange={(e) => setJobId(e.target.value)} aria-label="Tarifa">
              <option value="">Todas las tarifas</option>
              {resumen?.tarifas.map((t) => <option key={t.job_id} value={t.job_id}>{t.nombre_tarifa}</option>)}
            </select>
            <input
              className="input w-56 py-1.5"
              placeholder="Código Dataease"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              aria-label="Código Dataease"
            />
            {isFetching && <span className="spinner text-petroleo-500" />}
          </div>

          <div className="overflow-x-auto">
            <table className="table-base whitespace-nowrap">
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th>Código</th>
                  <th>Tarifa</th>
                  <th>Mes base</th>
                  <th>Detalle</th>
                  <th className="text-right">Capital</th>
                  <th className="text-right">Intereses</th>
                  <th>Estado</th>
                  <th className="text-right"></th>
                </tr>
              </thead>
              <tbody>
                {isError ? (
                  <tr><td colSpan={9} className="empty-state text-red-600">No fue posible consultar las novedades.</td></tr>
                ) : !pagina || pagina.content.length === 0 ? (
                  <tr><td colSpan={9} className="empty-state">{isFetching ? 'Consultando...' : 'Sin novedades para este filtro.'}</td></tr>
                ) : (
                  pagina.content.map((n) => (
                    <tr key={n.id}>
                      <td><span className={BADGE[n.tipo]}>{TIPOS_NOVEDAD[n.tipo]}</span></td>
                      <td className="font-mono font-semibold text-petroleo-900">{n.codigoDataease}</td>
                      <td className="text-xs">{n.tarifa}</td>
                      <td className="tabular-nums text-xs">{periodo(n.mesBase, n.anioBase)}</td>
                      <td className="text-xs text-slate-600"><div className="max-w-[15rem] truncate" title={n.motivo}>{n.motivo}</div></td>
                      <td className="text-right tabular-nums text-xs">{n.capital === null ? '-' : fmtValor(n.capital)}</td>
                      <td className="text-right tabular-nums text-xs">{n.tipo === 'RETIRADO' ? fmtValor(n.intereses ?? 0) : '-'}</td>
                      <td>
                        {n.tipo !== 'RETIRADO' ? (
                          <span className="text-xs text-slate-400">{n.tipo === 'SIN_TARIFA' ? 'No liquidado' : 'En liquidación'}</span>
                        ) : n.finalizacion ? (
                          <span className="badge-ok" title={`${n.finalizacion.usuario}${n.finalizacion.observacion ? ': ' + n.finalizacion.observacion : ''}`}>
                            Finalizado {periodo(n.finalizacion.mes, n.finalizacion.anio)}
                          </span>
                        ) : n.empezoAPagar ? (
                          <span className="badge-info">Causa interés</span>
                        ) : (
                          <span className="badge-off">Sin interés</span>
                        )}
                      </td>
                      <td className="text-right">
                        {n.tipo === 'RETIRADO' && (n.finalizacion ? (
                          <button className="btn-link text-xs text-red-600 hover:text-red-700" onClick={() => pedirRevertir(n)} disabled={revertir.isPending}>
                            Quitar
                          </button>
                        ) : (
                          <button className="btn-link text-xs" onClick={() => setAFinalizar(n)}>Finalizar</button>
                        ))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {pagina && pagina.totalElements > 0 && (
            <div className="px-5 py-3 flex items-center justify-between text-sm text-slate-500 border-t border-borde">
              <span className="tabular-nums">
                {fmtNumero(page * TAMANO + 1)}-{fmtNumero(Math.min((page + 1) * TAMANO, pagina.totalElements))} de {fmtNumero(pagina.totalElements)}
              </span>
              <div className="flex gap-2">
                <button className="btn-secondary btn-sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Anterior</button>
                <button className="btn-secondary btn-sm" disabled={page + 1 >= pagina.totalPages} onClick={() => setPage((p) => p + 1)}>Siguiente</button>
              </div>
            </div>
          )}
        </div>
      )}

      {aFinalizar && maestroId !== null && (
        <ModalFinalizar
          maestroId={maestroId}
          novedad={aFinalizar}
          onCerrar={() => setAFinalizar(null)}
          onListo={() => { setAFinalizar(null); refrescar(); }}
        />
      )}
    </div>
  );
}

/** Confirma la finalización de un retirado: no causa interés después del periodo elegido. */
function ModalFinalizar({ maestroId, novedad, onCerrar, onListo }: {
  maestroId: number; novedad: Novedad; onCerrar: () => void; onListo: () => void;
}) {
  const ultimo = novedad.ultimoPeriodo;
  const [mes, setMes] = useState(ultimo?.mes ?? novedad.mesBase);
  const [anio, setAnio] = useState(ultimo?.ano ?? novedad.anioBase);
  const [observacion, setObservacion] = useState('');

  const finalizar = useMutation({
    mutationFn: () => finalizarRetirado(maestroId, { jobId: novedad.jobId, codigoDataease: novedad.codigoDataease, mes, anio, observacion }),
    onSuccess: (d: any) => {
      toast.success(`Finalizado. ${d?.mesesSinInteres ?? 0} mes(es) quedaron sin interés.`);
      onListo();
    },
    onError: (e) => toast.error(mensajeError(e, 'No se pudo finalizar.')),
  });

  return (
    <div className="modal-backdrop">
      <div className="modal max-w-md">
        <div className="card-header bg-petroleo-50">
          <div>
            <p className="card-title">Finalizar retirado {novedad.codigoDataease}</p>
            <p className="card-hint">{novedad.tarifa}</p>
          </div>
        </div>
        <div className="card-body space-y-4 text-sm">
          <p className="text-slate-600">
            Deja de causar interés después del periodo final. Sigue en la liquidación con lo causado hasta ese mes.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="fin-mes">Mes final</label>
              <select id="fin-mes" className="input cursor-pointer" value={mes} onChange={(e) => setMes(Number(e.target.value))}>
                {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="fin-anio">Año</label>
              <input id="fin-anio" type="number" className="input tabular-nums" value={anio} onChange={(e) => setAnio(Number(e.target.value))} />
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Periodos liquidados: {periodo(novedad.mesBase, novedad.anioBase)} a {periodo(ultimo?.mes, ultimo?.ano)}.
          </p>
          <div>
            <label className="label" htmlFor="fin-obs">Observación</label>
            <input id="fin-obs" className="input" value={observacion} maxLength={500} onChange={(e) => setObservacion(e.target.value)} />
          </div>
        </div>
        <div className="px-5 py-3 border-t border-borde flex justify-end gap-2">
          <button className="btn-secondary" onClick={onCerrar} disabled={finalizar.isPending}>Cancelar</button>
          <button className="btn-primary" onClick={() => finalizar.mutate()} disabled={finalizar.isPending}>
            {finalizar.isPending && <span className="spinner" />} Confirmar
          </button>
        </div>
      </div>
    </div>
  );
}
