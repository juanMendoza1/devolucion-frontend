import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { descargarNovedades, getResumenNovedades } from '../../api/reportes';

interface Props {
  devoluciones: any[];
  cargando: boolean;
}

/**
 * Novedades de la reliquidación: usuarios del mes base que no se reliquidaron porque no encontraron
 * fila de tarifa (estrato + tipo_productor, o 'dinc' para los que tienen porcentaje).
 */
export default function ReporteNovedades({ devoluciones, cargando }: Props) {
  const [maestroId, setMaestroId] = useState<number | null>(null);

  const { data: resumen, isFetching, isError } = useQuery({
    queryKey: ['resumen-novedades', maestroId],
    queryFn: () => getResumenNovedades(maestroId!),
    enabled: maestroId !== null,
  });

  const descarga = useMutation({
    mutationFn: (id: number) => descargarNovedades(id),
    onSuccess: (nombre) => toast.success(`Reporte descargado: ${nombre}`),
    onError: () => toast.error('No se pudo generar el reporte.'),
  });

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">Novedades de liquidación</h2>
          <p className="card-hint">Retirados, desocupados (DXD) y usuarios sin tarifa. Gestión en Novedades de liquidación.</p>
        </div>
      </div>

      <div className="card-body space-y-5">
        <div className="max-w-lg">
          <label className="label" htmlFor="devolucion-novedades">Devolución</label>
          <select
            id="devolucion-novedades"
            className="input cursor-pointer"
            value={maestroId ?? ''}
            onChange={(e) => setMaestroId(e.target.value ? Number(e.target.value) : null)}
            disabled={cargando || descarga.isPending}
          >
            <option value="">
              {cargando ? 'Cargando devoluciones...' : devoluciones.length === 0 ? 'No hay devoluciones liquidadas' : 'Seleccione'}
            </option>
            {devoluciones.map((d: any) => (
              <option key={d.id} value={d.id}>{d.nombreDevolucion}</option>
            ))}
          </select>
        </div>

        {maestroId !== null && (
          isFetching ? (
            <div className="rounded-lg border border-borde bg-fondo py-10 text-center text-sm text-slate-400">
              <span className="spinner mr-2" /> Consultando novedades...
            </div>
          ) : isError || !resumen ? (
            <div className="rounded-lg border border-red-200 bg-red-50 py-6 text-center text-sm text-red-700">
              No fue posible consultar la devolución.
            </div>
          ) : Number(resumen.total) === 0 ? (
            <div className="rounded-lg border border-verde-200 bg-verde-50 py-6 text-center text-sm text-verde-800">
              La devolución no tiene novedades.
            </div>
          ) : (
            <div className="rounded-lg border border-borde overflow-hidden">
              <table className="table-base text-sm">
                <thead>
                  <tr>
                    <th>Tipo</th>
                    <th>Tarifa</th>
                    <th>Motivo</th>
                    <th className="text-right">Usuarios</th>
                  </tr>
                </thead>
                <tbody>
                  {resumen.grupos.map((g: any, i: number) => (
                    <tr key={i}>
                      <td className="text-xs font-semibold">{g.tipo === 'SIN_TARIFA' ? 'Sin tarifa' : g.tipo === 'RETIRADO' ? 'Retirado' : 'DXD'}</td>
                      <td className="font-semibold text-petroleo-900">{g.tarifa}</td>
                      <td>{g.motivo}</td>
                      <td className="text-right tabular-nums">{Number(g.usuarios).toLocaleString('es-CO')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="px-5 py-4 bg-fondo border-t border-borde flex flex-wrap items-center justify-between gap-4">
                <p className="text-xs text-slate-500">
                  {Number(resumen.total).toLocaleString('es-CO')} registros.
                </p>
                <button className="btn-primary" disabled={descarga.isPending} onClick={() => descarga.mutate(maestroId)}>
                  {descarga.isPending && <span className="spinner" />}
                  {descarga.isPending ? 'Generando...' : 'Descargar Excel'}
                </button>
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}
