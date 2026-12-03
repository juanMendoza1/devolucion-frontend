import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { reliquidacionApi } from '../../../api/reliquidacion';
import type { DevolucionMaestro, TarifaLiquidada } from '../../../types/reliquidacion';
import { confirmar } from '../../../utils/confirmar';
import { fmtNumero, fmtValor, mensajeError, periodo } from '../../../utils/formato';

type EstadoFila = { estado: 'pendiente' | 'procesando' | 'listo' | 'error'; resumen?: any; error?: string };

/**
 * Reliquidar nuevamente una devolución: cada tarifa se recalcula con la configuración guardada
 * (concepto, tipo de interés y periodos). Se procesa una tarifa a la vez.
 */
export default function ReliquidarExistente({ consolidados, onTerminado }: { consolidados: DevolucionMaestro[]; onTerminado: () => void }) {
  const queryClient = useQueryClient();
  const [maestroId, setMaestroId] = useState<number | null>(null);
  const [seleccion, setSeleccion] = useState<number[]>([]);
  const [filas, setFilas] = useState<Record<number, EstadoFila>>({});
  const [procesando, setProcesando] = useState(false);

  const produccion = consolidados.filter((c) => !c.esDemo);
  const maestro = produccion.find((c) => c.id === maestroId);

  const { data: tarifas = [], isFetching } = useQuery({
    queryKey: ['tarifas-maestro', maestroId],
    queryFn: () => reliquidacionApi.getTarifasMaestro(maestroId!),
    enabled: maestroId !== null,
  });

  useEffect(() => {
    setSeleccion(tarifas.filter((t) => t.periodos > 0).map((t) => t.id));
    setFilas({});
  }, [tarifas]);

  const alternar = (id: number) =>
    setSeleccion((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const ejecutar = async () => {
    if (!maestro || seleccion.length === 0) return;
    const ok = await confirmar({
      titulo: `¿Reliquidar ${seleccion.length} tarifa(s) de ${maestro.nombreDevolucion}?`,
      detalle: 'Se reemplazan sus resultados con las reglas vigentes. Las finalizaciones de retirados se conservan.',
      textoConfirmar: 'Reliquidar',
    });
    if (!ok) return;

    setProcesando(true);
    const orden = tarifas.filter((t) => seleccion.includes(t.id));
    setFilas(Object.fromEntries(orden.map((t) => [t.id, { estado: 'pendiente' } as EstadoFila])));
    let errores = 0;
    for (const t of orden) {
      setFilas((f) => ({ ...f, [t.id]: { estado: 'procesando' } }));
      try {
        const r = await reliquidacionApi.reliquidarTarifa(maestro.id, t.id);
        setFilas((f) => ({ ...f, [t.id]: { estado: 'listo', resumen: r.resumen } }));
      } catch (e) {
        errores++;
        setFilas((f) => ({ ...f, [t.id]: { estado: 'error', error: mensajeError(e, 'Error al reliquidar.') } }));
        // Si la devolución tiene control, las demás tarifas fallarán igual
        if (String(mensajeError(e, '')).includes('control')) break;
      }
    }
    setProcesando(false);
    queryClient.invalidateQueries({ queryKey: ['tarifas-maestro', maestro.id] });
    if (errores === 0) toast.success('Reliquidación terminada.');
    else toast.error(`${errores} tarifa(s) con error.`);
    onTerminado();
  };

  return (
    <div className="card overflow-hidden">
      <div className="card-header flex-wrap">
        <div>
          <p className="card-title">Reliquidar devolución</p>
          <p className="card-hint">Recalcula las tarifas con la misma configuración y las reglas vigentes.</p>
        </div>
        <div className="flex items-end gap-3">
          <select
            className="input w-80 cursor-pointer"
            aria-label="Devolución"
            value={maestroId ?? ''}
            onChange={(e) => setMaestroId(e.target.value ? Number(e.target.value) : null)}
            disabled={procesando}
          >
            <option value="">Seleccione la devolución</option>
            {produccion.map((c) => <option key={c.id} value={c.id}>{c.nombreDevolucion}</option>)}
          </select>
          <button className="btn-success" disabled={procesando || !maestro || seleccion.length === 0} onClick={ejecutar}>
            {procesando && <span className="spinner" />} {procesando ? 'Procesando...' : `Reliquidar (${seleccion.length})`}
          </button>
        </div>
      </div>

      {maestro && (
        <div className="stat-strip grid-cols-2 md:grid-cols-4">
          <div className="stat"><p className="stat-label">Usuarios</p><p className="stat-value">{fmtNumero(maestro.cantidadRegistros)}</p></div>
          <div className="stat"><p className="stat-label">Capital</p><p className="stat-value">{fmtValor(maestro.totalCapital)}</p></div>
          <div className="stat"><p className="stat-label">Intereses</p><p className="stat-value">{fmtValor(maestro.totalIntereses)}</p></div>
          <div className="stat"><p className="stat-label">Total</p><p className="stat-value">{fmtValor(maestro.totalDevolucion)}</p></div>
        </div>
      )}

      {!maestro ? (
        <div className="empty-state">Seleccione una devolución liquidada.</div>
      ) : isFetching ? (
        <div className="empty-state"><span className="spinner mr-2" /> Cargando tarifas...</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="table-base whitespace-nowrap">
            <thead>
              <tr>
                <th className="w-10"></th>
                <th>Tarifa</th>
                <th>Concepto</th>
                <th>Interés</th>
                <th>Periodos</th>
                <th className="text-right">Usuarios</th>
                <th>Resultado</th>
              </tr>
            </thead>
            <tbody>
              {tarifas.map((t: TarifaLiquidada) => {
                const f = filas[t.id];
                return (
                  <tr key={t.id}>
                    <td>
                      <input type="checkbox" className="h-4 w-4 accent-petroleo-700" checked={seleccion.includes(t.id)}
                        disabled={procesando || t.periodos === 0} onChange={() => alternar(t.id)} aria-label={`Seleccionar ${t.nombreTarifa}`} />
                    </td>
                    <td className="font-semibold text-petroleo-900">{t.nombreTarifa}</td>
                    <td className="text-xs">{t.concepto ?? '-'}</td>
                    <td className="text-xs">{t.tipoInteres?.toLowerCase() ?? '-'}</td>
                    <td className="text-xs tabular-nums">
                      {t.periodos > 0 ? `${periodo(t.desde?.mes, t.desde?.ano)} a ${periodo(t.hasta?.mes, t.hasta?.ano)} (${t.periodos})` : 'Sin configuración'}
                    </td>
                    <td className="text-right tabular-nums">{fmtNumero(t.usuarios)}</td>
                    <td className="text-xs">
                      {!f ? <span className="text-slate-400">{t.estado === 'COMPLETADO' ? 'Liquidada' : t.estado}</span>
                        : f.estado === 'pendiente' ? <span className="badge-off">En cola</span>
                          : f.estado === 'procesando' ? <span className="text-petroleo-700"><span className="spinner mr-1.5" />Calculando</span>
                            : f.estado === 'error' ? <span className="badge-error" title={f.error}>{f.error}</span>
                              : (
                                <span className="tabular-nums">
                                  <span className="badge-ok mr-2">Listo</span>
                                  {fmtValor(f.resumen?.total)} · {fmtNumero(f.resumen?.retirados)} retirados · {fmtNumero(f.resumen?.desocupados)} DXD
                                </span>
                              )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
