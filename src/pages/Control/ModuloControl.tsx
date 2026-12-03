import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { controlApi, type ControlDevolucion, type MovimientoControl, type PlanModo } from '../../api/control';
import { confirmar } from '../../utils/confirmar';
import { MESES, fmtFecha, fmtNumero, fmtPct, fmtTasa, fmtValor, mensajeError, periodo } from '../../utils/formato';

const PLANES: Record<PlanModo, string> = { UNICO: 'Valor total', PORCENTAJE: 'Porcentajes', VALOR: 'Valores', CUOTAS: 'Cuotas' };
const ESTADO_CONTROL: Record<ControlDevolucion['estado'], [string, string]> = {
  ABIERTA: ['Abierta', 'badge-info'],
  FINALIZADA: ['Finalizada', 'badge-ok'],
};

const describirPlan = (modo: PlanModo, valores: string | null) =>
  modo === 'PORCENTAJE' ? `Porcentajes ${valores?.split(',').join(' / ')}`
    : modo === 'VALOR' ? `Valores ${valores?.split(',').map((v) => fmtValor(v)).join(' / ')}`
      : modo === 'CUOTAS' ? `${valores} cuotas mensuales`
        : 'Valor total en una porción';

export default function ModuloControl() {
  const [seleccionado, setSeleccionado] = useState<number | null>(null);
  const { data: controles = [], isLoading } = useQuery({ queryKey: ['controles'], queryFn: controlApi.listar });

  useEffect(() => {
    if (seleccionado === null && controles.length > 0) setSeleccionado(controles[0].id);
  }, [controles, seleccionado]);

  return (
    <div className="max-w-7xl space-y-5">
      <div className="page-header">
        <div>
          <h1 className="page-title">Control de devoluciones</h1>
          <p className="page-subtitle">Envío al sistema de liquidación por porciones, con intereses del saldo. No modifica la devolución reliquidada.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[20rem_minmax(0,1fr)] gap-5 items-start">
        <div className="space-y-5">
          <SeleccionarDevolucion onAbierto={setSeleccionado} />

          <div className="card overflow-hidden">
            <div className="card-header">
              <p className="card-title">Controles</p>
              <span className="text-xs text-slate-400">{controles.length}</span>
            </div>
            {isLoading ? (
              <div className="empty-state"><span className="spinner mr-2" /> Cargando...</div>
            ) : controles.length === 0 ? (
              <div className="empty-state">Sin controles.</div>
            ) : (
              <ul className="divide-y divide-borde">
                {controles.map((c) => {
                  const [texto, badge] = ESTADO_CONTROL[c.estado];
                  return (
                    <li key={c.id}>
                      <button
                        onClick={() => setSeleccionado(c.id)}
                        className={`w-full text-left px-5 py-3 cursor-pointer transition-colors border-l-[3px] ${seleccionado === c.id ? 'bg-petroleo-50 border-petroleo-600' : 'hover:bg-fondo border-transparent'}`}
                      >
                        <div className="flex justify-between gap-2">
                          <span className="text-sm font-semibold text-petroleo-900 truncate">{c.nombre}</span>
                          <span className={badge}>{texto}</span>
                        </div>
                        <div className="mt-1 flex justify-between text-xs text-slate-500 tabular-nums">
                          <span>#{c.id} · {periodo(c.mesActual, c.anioActual)}</span>
                          <span>Saldo {fmtValor(c.saldo)}</span>
                        </div>
                        {Number(c.porcionesEnviadas) > 0 && <p className="mt-1 text-[11px] font-semibold text-amber-700">Porción enviada sin confirmar</p>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {seleccionado === null ? (
          <div className="card empty-state">Seleccione una devolución para abrir su control.</div>
        ) : (
          <DetalleControl id={seleccionado} onEliminado={() => setSeleccionado(null)} />
        )}
      </div>
    </div>
  );
}

/** Modo y valores del fraccionamiento (se usa al abrir y al cambiar el plan). */
function CampoPlan({ modo, valores, onModo, onValores, idPrefijo }: {
  modo: PlanModo; valores: string; onModo: (m: PlanModo) => void; onValores: (v: string) => void; idPrefijo: string;
}) {
  const lista = valores.split(/[,;\s]+/).filter(Boolean);
  // 30.000.000 = treinta millones (puntos de miles); 1500.5 = decimal
  const suma = lista.reduce((s, v) => s + (Number(/^\d{1,3}(\.\d{3})+$/.test(v) ? v.replace(/\./g, '') : v) || 0), 0);
  return (
    <div className="space-y-3">
      <div className="segmented grid grid-cols-4 w-full">
        {(Object.keys(PLANES) as PlanModo[]).map((m) => (
          <button key={m} type="button" className={`segmented-item px-1 ${modo === m ? 'segmented-item-active' : ''}`} onClick={() => onModo(m)}>
            {PLANES[m]}
          </button>
        ))}
      </div>
      {modo === 'UNICO' && <p className="text-xs text-slate-500">Todo el saldo en una porción.</p>}
      {modo === 'PORCENTAJE' && (
        <div>
          <label className="label" htmlFor={`${idPrefijo}-pct`}>Porcentajes del consolidado, en orden</label>
          <input id={`${idPrefijo}-pct`} className="input font-mono" placeholder="60,20,20" value={valores} onChange={(e) => onValores(e.target.value)} />
          <p className={`mt-1 text-xs ${suma === 100 ? 'text-slate-500' : 'text-amber-700'}`}>
            Suma {suma.toLocaleString('es-CO')} %. La última porción lleva todo el saldo con sus intereses.
          </p>
        </div>
      )}
      {modo === 'VALOR' && (
        <div>
          <label className="label" htmlFor={`${idPrefijo}-val`}>Valor de cada porción, en orden</label>
          <input id={`${idPrefijo}-val`} className="input font-mono" placeholder="30000000,10000000" value={valores} onChange={(e) => onValores(e.target.value)} />
          <p className="mt-1 text-xs text-slate-500">
            {lista.length} porción(es) · {fmtValor(suma)}. La última lleva todo el saldo con sus intereses.
          </p>
        </div>
      )}
      {modo === 'CUOTAS' && (
        <div>
          <label className="label" htmlFor={`${idPrefijo}-cuotas`}>Número de cuotas mensuales</label>
          <input id={`${idPrefijo}-cuotas`} type="number" min={1} max={120} className="input w-32 tabular-nums" value={valores} onChange={(e) => onValores(e.target.value)} />
          <p className="mt-1 text-xs text-slate-500">Cada mes: saldo / cuotas restantes.</p>
        </div>
      )}
    </div>
  );
}

function SeleccionarDevolucion({ onAbierto }: { onAbierto: (id: number) => void }) {
  const queryClient = useQueryClient();
  const { data: disponibles = [] } = useQuery({ queryKey: ['control-disponibles'], queryFn: controlApi.disponibles });
  const [maestroId, setMaestroId] = useState<number | ''>('');
  const [mes, setMes] = useState(1);
  const [anio, setAnio] = useState(new Date().getFullYear());
  const [modo, setModo] = useState<PlanModo>('UNICO');
  const [valores, setValores] = useState('');

  const elegida = disponibles.find((d) => d.id === maestroId);
  useEffect(() => {
    if (elegida?.periodoSugerido) { setMes(elegida.periodoSugerido.mes); setAnio(elegida.periodoSugerido.ano); }
  }, [elegida]);

  const abrir = useMutation({
    mutationFn: () => controlApi.abrir({ maestroId: Number(maestroId), mes, anio, planModo: modo, planValores: modo === 'UNICO' ? undefined : valores }),
    onSuccess: (c) => {
      toast.success('Control abierto.');
      setMaestroId('');
      setModo('UNICO');
      setValores('');
      queryClient.invalidateQueries({ queryKey: ['controles'] });
      queryClient.invalidateQueries({ queryKey: ['control-disponibles'] });
      onAbierto(c.id);
    },
    onError: (e) => toast.error(mensajeError(e, 'No se pudo abrir el control.'), { duration: 7000 }),
  });

  return (
    <div className="card">
      <div className="card-header"><p className="card-title">Seleccionar devolución</p></div>
      <div className="card-body space-y-4">
        <select className="input cursor-pointer" aria-label="Devolución" value={maestroId}
          onChange={(e) => setMaestroId(e.target.value ? Number(e.target.value) : '')}>
          <option value="">{disponibles.length === 0 ? 'Todas tienen control vigente' : 'Seleccione'}</option>
          {disponibles.map((d) => <option key={d.id} value={d.id}>{d.nombreDevolucion}</option>)}
        </select>

        {elegida && (
          <>
            <dl className="rounded-lg border border-borde divide-y divide-borde text-sm">
              {[
                ['Usuarios', fmtNumero(elegida.usuarios)],
                ['Capital', fmtValor(elegida.totalCapital)],
                ['Intereses', fmtValor(elegida.totalIntereses)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between px-3 py-2"><dt className="text-slate-500">{k}</dt><dd className="tabular-nums">{v}</dd></div>
              ))}
              <div className="flex justify-between px-3 py-2 bg-petroleo-50">
                <dt className="font-semibold text-petroleo-900">Consolidado</dt>
                <dd className="font-bold tabular-nums text-petroleo-900">{fmtValor(elegida.totalDevolucion)}</dd>
              </div>
            </dl>
            <p className="text-xs text-slate-500">Liquidada hasta {periodo(elegida.ultimoPeriodo?.mes, elegida.ultimoPeriodo?.ano)}.</p>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label" htmlFor="ctl-mes">Primer envío</label>
                <select id="ctl-mes" className="input cursor-pointer" value={mes} onChange={(e) => setMes(Number(e.target.value))}>
                  {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="ctl-anio">Año</label>
                <input id="ctl-anio" type="number" className="input tabular-nums" value={anio} onChange={(e) => setAnio(Number(e.target.value))} />
              </div>
            </div>

            <div>
              <p className="label">Forma de envío</p>
              <CampoPlan modo={modo} valores={valores} idPrefijo="abrir"
                onModo={(m) => { setModo(m); setValores(''); }} onValores={setValores} />
            </div>
          </>
        )}

        <button className="btn-primary w-full" disabled={!maestroId || abrir.isPending} onClick={() => abrir.mutate()}>
          {abrir.isPending && <span className="spinner" />} {abrir.isPending ? 'Copiando devolución...' : 'Abrir control'}
        </button>
      </div>
    </div>
  );
}

function DetalleControl({ id, onEliminado }: { id: number; onEliminado: () => void }) {
  const queryClient = useQueryClient();
  const { data: c, isLoading } = useQuery({ queryKey: ['control', id], queryFn: () => controlApi.detalle(id) });

  const actualizar = (nuevo: ControlDevolucion) => {
    queryClient.setQueryData(['control', id], nuevo);
    queryClient.invalidateQueries({ queryKey: ['controles'] });
    queryClient.invalidateQueries({ queryKey: ['control-disponibles'] });
  };
  const alFallar = (e: any) => toast.error(mensajeError(e, 'No se pudo completar la acción.'), { duration: 7000 });

  const generar = useMutation({
    mutationFn: () => controlApi.generarPorcion(id),
    onSuccess: (d) => { actualizar(d); toast.success('Porción generada.'); },
    onError: alFallar,
  });
  const avanzar = useMutation({
    mutationFn: () => controlApi.avanzar(id),
    onSuccess: (d) => { actualizar(d); toast.success('Interés del mes calculado.'); },
    onError: alFallar,
  });
  const aplicar = useMutation({
    mutationFn: (movId: number) => controlApi.aplicar(id, movId),
    onSuccess: (d) => { actualizar(d); toast.success(d.estado === 'FINALIZADA' ? 'Devolución finalizada.' : 'Porción aplicada.'); },
    onError: alFallar,
  });
  const noAplicada = useMutation({
    mutationFn: (movId: number) => controlApi.noAplicada(id, movId),
    onSuccess: (d) => { actualizar(d); toast.success('Porción marcada como no aplicada.'); },
    onError: alFallar,
  });
  const eliminar = useMutation({
    mutationFn: () => controlApi.eliminar(id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['control', id] });
      queryClient.invalidateQueries({ queryKey: ['controles'] });
      queryClient.invalidateQueries({ queryKey: ['control-disponibles'] });
      toast.success('Control eliminado.');
      onEliminado();
    },
    onError: alFallar,
  });
  const descarga = useMutation({
    mutationFn: (fn: () => Promise<string>) => fn(),
    onSuccess: (nombre) => toast.success(`Descargado: ${nombre}`),
    onError: () => toast.error('No se pudo generar el Excel.'),
  });

  if (isLoading || !c) return <div className="card empty-state"><span className="spinner mr-2" /> Cargando control...</div>;

  const abierta = c.estado === 'ABIERTA';
  const [textoEstado, badgeEstado] = ESTADO_CONTROL[c.estado];
  const enviada = c.movimientos?.find((m) => m.tipo === 'PORCION' && m.estado === 'ENVIADA');
  const aplicadaEnMes = c.movimientos?.some((m) => m.tipo === 'PORCION' && m.estado === 'APLICADA' && m.mes === c.mesActual && m.anio === c.anioActual);
  const sig = c.siguientePorcion;
  const siguienteMes = c.mesActual === 12 ? { mes: 1, anio: c.anioActual + 1 } : { mes: c.mesActual + 1, anio: c.anioActual };
  const ocupado = generar.isPending || avanzar.isPending || aplicar.isPending || noAplicada.isPending;

  const pedirEliminar = async () => {
    const ok = await confirmar({
      titulo: `¿Eliminar el control de ${c.nombre}?`,
      detalle: 'Se borra el control con toda su traza. La devolución queda disponible para abrir uno nuevo.',
      textoConfirmar: 'Eliminar',
    });
    if (ok) eliminar.mutate();
  };

  const pedirNoAplicada = async (movId: number) => {
    const ok = await confirmar({ titulo: '¿La porción no se aplicó?', detalle: 'El saldo queda igual y sigue causando interés.', textoConfirmar: 'No aplicada' });
    if (ok) noAplicada.mutate(movId);
  };

  return (
    <div className="space-y-5 min-w-0">
      <div className="card overflow-hidden">
        <div className="card-header">
          <div>
            <p className="card-title">
              {c.nombre}
              <span className={`${badgeEstado} ml-2 align-middle`}>{abierta ? `${textoEstado} · ${periodo(c.mesActual, c.anioActual)}` : textoEstado}</span>
            </p>
            <p className="card-hint">
              Control #{c.id} · abierto {fmtFecha(c.fechaApertura)} por {c.usuario} · {fmtNumero(c.usuarios)} usuarios · desde {periodo(c.mesInicio, c.anioInicio)}
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button className="btn-secondary btn-sm" disabled={descarga.isPending} onClick={() => descarga.mutate(() => controlApi.excelTraza(id))}>Traza Excel</button>
            {abierta && <button className="btn-danger btn-sm" disabled={ocupado || eliminar.isPending} onClick={pedirEliminar}>Eliminar</button>}
          </div>
        </div>
        <div className="stat-strip grid-cols-2 lg:grid-cols-4 border-b-0">
          <div className="stat"><p className="stat-label">Consolidado inicial</p><p className="stat-value text-sm">{fmtValor(c.totalInicial)}</p></div>
          <div className="stat"><p className="stat-label">Saldo</p><p className="stat-value text-sm">{fmtValor(c.saldo)}</p></div>
          <div className="stat"><p className="stat-label">Saldo capital</p><p className="stat-value text-sm">{fmtValor(c.saldoCapital)}</p></div>
          <div className="stat"><p className="stat-label">Saldo interés</p><p className="stat-value text-sm">{fmtValor(c.saldoInteres)}</p></div>
        </div>
      </div>

      {abierta && (
        <div className="grid grid-cols-1 2xl:grid-cols-2 gap-5 items-start">
          <div className="card">
            <div className="card-header">
              <div>
                <p className="card-title">Envío de {periodo(c.mesActual, c.anioActual)}</p>
                <p className="card-hint">{describirPlan(c.planModo, c.planValores)}</p>
              </div>
            </div>
            <div className="card-body space-y-4 text-sm">
              {enviada ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-3">
                  <div className="flex justify-between">
                    <span className="font-semibold text-amber-900">Porción {enviada.numeroPorcion} enviada</span>
                    <span className="font-bold tabular-nums text-petroleo-900">{fmtValor(enviada.valor)}</span>
                  </div>
                  <p className="text-xs text-amber-900 tabular-nums">
                    Capital {fmtValor(enviada.valorCapital)} · Interés {fmtValor(enviada.valorInteres)} · {fmtPct(enviada.porcentaje)} del consolidado
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button className="btn-secondary btn-sm" disabled={descarga.isPending} onClick={() => descarga.mutate(() => controlApi.excelPorcion(id, enviada.id))}>
                      Archivo para liquidación
                    </button>
                    <button className="btn-success btn-sm" disabled={ocupado} onClick={() => aplicar.mutate(enviada.id)}>Aplicada</button>
                    <button className="btn-danger btn-sm" disabled={ocupado} onClick={() => pedirNoAplicada(enviada.id)}>No aplicada</button>
                  </div>
                </div>
              ) : aplicadaEnMes ? (
                <p className="text-slate-500">La porción de este mes ya se aplicó.</p>
              ) : sig ? (
                <div className="space-y-2">
                  <div className="flex justify-between"><span className="text-slate-500">Porción</span><span className="font-semibold">{sig.numero}{sig.ultima ? ' (última)' : ''}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Del consolidado</span><span className="tabular-nums">{fmtPct(sig.porcentaje)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Capital</span><span className="tabular-nums">{fmtValor(sig.valorCapital)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Interés</span><span className="tabular-nums">{fmtValor(sig.valorInteres)}</span></div>
                  <div className="flex justify-between border-t border-borde pt-2"><span className="font-semibold">Valor a enviar</span><span className="font-bold tabular-nums text-petroleo-900">{fmtValor(sig.valor)}</span></div>
                  <div className="flex justify-between text-xs"><span className="text-slate-500">Saldo después</span><span className="tabular-nums">{fmtValor(sig.saldoDespues)}</span></div>
                  <button className="btn-primary w-full mt-2" disabled={ocupado} onClick={() => generar.mutate()}>
                    {generar.isPending && <span className="spinner" />} Generar porción
                  </button>
                </div>
              ) : null}

              <div className="border-t border-borde pt-4 flex items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  Sin aplicar, el saldo causa interés compuesto con la tasa de {periodo(siguienteMes.mes, siguienteMes.anio)}.
                </p>
                <button className="btn-secondary shrink-0" disabled={ocupado || !!enviada} onClick={() => avanzar.mutate()}>
                  {avanzar.isPending && <span className="spinner" />} Pasar a {periodo(siguienteMes.mes, siguienteMes.anio)}
                </button>
              </div>
            </div>
          </div>

          <PlanControl control={c} onGuardado={actualizar} />
        </div>
      )}

      <TrazaControl movimientos={c.movimientos ?? []} onExcel={(movId) => descarga.mutate(() => controlApi.excelPorcion(id, movId))} />
    </div>
  );
}

function PlanControl({ control, onGuardado }: { control: ControlDevolucion; onGuardado: (c: ControlDevolucion) => void }) {
  const [modo, setModo] = useState<PlanModo>(control.planModo);
  const [valores, setValores] = useState(control.planValores ?? '');

  useEffect(() => { setModo(control.planModo); setValores(control.planValores ?? ''); }, [control.id, control.planModo, control.planValores]);

  const guardar = useMutation({
    mutationFn: () => controlApi.plan(control.id, modo, modo === 'UNICO' ? undefined : valores),
    onSuccess: (c) => { onGuardado(c); toast.success('Forma de envío guardada.'); },
    onError: (e) => toast.error(mensajeError(e, 'No se pudo guardar.'), { duration: 7000 }),
  });

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <p className="card-title">Cambiar forma de envío</p>
          <p className="card-hint">Aplica a las porciones que faltan. El cambio queda en la traza.</p>
        </div>
      </div>
      <div className="card-body space-y-4">
        <CampoPlan modo={modo} valores={valores} idPrefijo="plan"
          onModo={(m) => { setModo(m); setValores(m === control.planModo ? control.planValores ?? '' : ''); }} onValores={setValores} />
        <button className="btn-primary" disabled={guardar.isPending} onClick={() => guardar.mutate()}>
          {guardar.isPending && <span className="spinner" />} Guardar
        </button>
      </div>
    </div>
  );
}

const ETIQUETA: Record<MovimientoControl['tipo'], string> = {
  APERTURA: 'Apertura', PLAN: 'Plan', INTERES: 'Interés', PORCION: 'Porción',
};
const ESTADO: Record<string, string> = { ENVIADA: 'badge-warn', APLICADA: 'badge-ok', NO_APLICADA: 'badge-error' };

/** Traza completa del control. */
function TrazaControl({ movimientos, onExcel }: { movimientos: MovimientoControl[]; onExcel: (movId: number) => void }) {
  return (
    <div className="card overflow-hidden">
      <div className="card-header"><p className="card-title">Traza</p><span className="text-xs text-slate-400">{movimientos.length} movimientos</span></div>
      <div className="overflow-x-auto">
        <table className="table-base whitespace-nowrap text-xs">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Periodo</th>
              <th>Movimiento</th>
              <th>Detalle</th>
              <th className="text-right">Tasa</th>
              <th className="text-right">Interés</th>
              <th className="text-right">Porción</th>
              <th className="text-right">Saldo final</th>
              <th>Usuario</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {movimientos.map((m) => (
              <tr key={m.id}>
                <td className="tabular-nums text-slate-500">{fmtFecha(m.fechaResolucion ?? m.fecha)}</td>
                <td className="tabular-nums font-semibold">{periodo(m.mes, m.anio)}</td>
                <td>
                  <span className="font-semibold text-petroleo-900">{ETIQUETA[m.tipo]}{m.numeroPorcion ? ` ${m.numeroPorcion}` : ''}</span>
                  {m.estado && <span className={`${ESTADO[m.estado]} ml-2`}>{m.estado.replace('_', ' ').toLowerCase()}</span>}
                </td>
                <td className="text-slate-500"><div className="max-w-[16rem] truncate" title={m.observacion ?? ''}>{m.observacion ?? ''}</div></td>
                <td className="text-right tabular-nums">{m.tasa !== null ? fmtTasa(m.tasa) : '-'}</td>
                <td className="text-right tabular-nums">{Number(m.interes) !== 0 ? fmtValor(m.interes) : '-'}</td>
                <td className="text-right tabular-nums">
                  {m.tipo === 'PORCION' ? <span title={`${fmtPct(m.porcentaje)} del consolidado`}>{fmtValor(m.valor)}</span> : '-'}
                </td>
                <td className="text-right tabular-nums font-semibold text-petroleo-900">{fmtValor(m.saldoFinal)}</td>
                <td className="text-slate-500">{m.usuarioResolucion ?? m.usuario}</td>
                <td className="text-right">
                  {m.tipo === 'PORCION' && m.estado !== 'NO_APLICADA' && (
                    <button className="btn-link text-xs" onClick={() => onExcel(m.id)}>Archivo</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
