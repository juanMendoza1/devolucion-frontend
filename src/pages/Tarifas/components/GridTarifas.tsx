import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { fuenteDevoluciones } from '../../../api/tarifas';
import type { FuenteTarifas } from '../../../api/ajustes';
import { confirmar } from '../../../utils/confirmar';

interface GridTarifasProps {
  onSelectTarifa: (tarifa: { jobId: string; mes: number; anio: number }) => void;
  /** Devoluciones (por defecto) o ajustes: cada uno con sus propias tablas. */
  fuente?: FuenteTarifas;
}

export default function GridTarifas({ onSelectTarifa, fuente = fuenteDevoluciones }: GridTarifasProps) {
  const { data: tarifasData, isLoading: isLoadingTarifas } = useQuery({
    queryKey: [fuente.claveLotes],
    queryFn: fuente.getLotes,
  });

  const queryClient = useQueryClient();
  const eliminarMutation = useMutation({
    mutationFn: fuente.eliminar,
    onSuccess: (data: any) => {
      toast.success(`Tarifa eliminada (${data?.tarifasEliminadas ?? 0} registros).`);
      queryClient.invalidateQueries({ queryKey: [fuente.claveLotes] });
      queryClient.invalidateQueries({ queryKey: ['tarifas'] });
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error || 'No se pudo eliminar la tarifa.');
    },
  });

  const confirmarEliminar = async (e: React.MouseEvent, tarifa: any) => {
    e.stopPropagation(); // no abrir el detalle
    const periodo = `${String(tarifa.mes).padStart(2, '0')}/${tarifa.anio}`;
    const ok = await confirmar({
      titulo: `¿Eliminar la tarifa del periodo ${periodo}?`,
      detalle: `Se eliminarán ${tarifa.totalTarifas} registros. Esta acción no se puede deshacer.`,
      textoConfirmar: 'Eliminar',
      peligroso: true,
    });
    if (ok) {
      eliminarMutation.mutate(tarifa.jobId);
    }
  };

  const confirmarQuitarDinc = async (e: React.MouseEvent, tarifa: any) => {
    e.stopPropagation();
    const periodo = `${String(tarifa.mes).padStart(2, '0')}/${tarifa.anio}`;
    const ok = await confirmar({
      titulo: `¿Quitar la 'dinc' de la tarifa ${periodo}?`,
      detalle: `Se eliminarán ${tarifa.totalTarifasDinc} registros 'dinc' y sus vínculos con aprovechadores. La tarifa 'tar' y sus asignaciones se conservan.`,
      textoConfirmar: 'Quitar dinc',
      peligroso: true,
    });
    if (ok) {
      eliminarMutation.mutate(tarifa.jobIdDinc);
    }
  };

  if (isLoadingTarifas) {
    return (
      <div className="card empty-state">
        <span className="spinner mr-2" /> Cargando tarifas...
      </div>
    );
  }

  if (!tarifasData || tarifasData.length === 0) {
    return (
      <div className="card empty-state">
        {fuente.claveLotes === 'lotes'
          ? 'No hay tarifas pendientes. Las tarifas ya liquidadas no se muestran aquí.'
          : 'No hay tarifas de ajuste pendientes. Las ya aplicadas no se muestran aquí.'}
      </div>
    );
  }

  const totales = tarifasData.reduce(
    (acc: any, t: any) => ({
      registros: acc.registros + Number(t.totalTarifas || 0),
      asignados: acc.asignados + Number(t.totalAsignadas || 0),
      pendientes: acc.pendientes + Number(t.pendientes || 0),
    }),
    { registros: 0, asignados: 0, pendientes: 0 }
  );

  return (
    <div className="card overflow-hidden">
      <div className="stat-strip grid-cols-2 md:grid-cols-4">
        <div className="stat"><p className="stat-label">Tarifas</p><p className="stat-value">{tarifasData.length}</p></div>
        <div className="stat"><p className="stat-label">Registros</p><p className="stat-value">{totales.registros.toLocaleString('es-CO')}</p></div>
        <div className="stat"><p className="stat-label">Asignados</p><p className="stat-value text-verde-700">{totales.asignados.toLocaleString('es-CO')}</p></div>
        <div className="stat"><p className="stat-label">Sin asignar</p><p className="stat-value text-amber-700">{totales.pendientes.toLocaleString('es-CO')}</p></div>
      </div>
      <div className="overflow-x-auto">
        <table className="table-base whitespace-nowrap">
          <thead>
            <tr>
              <th>Periodo</th>
              <th>Novedad</th>
              <th>Concepto</th>
              <th>Dinc</th>
              <th className="text-right">Registros</th>
              <th className="text-right">Asignados</th>
              <th className="text-right">Sin asignar</th>
              <th>Estado</th>
              <th className="text-right"></th>
            </tr>
          </thead>
          <tbody>
            {tarifasData.map((tarifa: any) => (
              <tr
                key={tarifa.jobId}
                className="cursor-pointer"
                onClick={() => onSelectTarifa({ jobId: tarifa.jobId, mes: tarifa.mes, anio: tarifa.anio })}
              >
                <td>
                  <p className="font-bold text-petroleo-900 tabular-nums">{String(tarifa.mes).padStart(2, '0')}/{tarifa.anio}</p>
                  <p className="text-[11px] text-slate-400 font-mono" title={tarifa.jobId}>{tarifa.jobId.split('-')[0]}</p>
                </td>
                <td className="text-sm">{tarifa.novedad || '-'}</td>
                <td className="text-xs font-semibold">{tarifa.concepto || '-'}</td>
                <td className="text-xs">
                  {tarifa.jobIdDinc ? (
                    <span title={tarifa.novedadDinc || ''}>{Number(tarifa.totalTarifasDinc || 0).toLocaleString('es-CO')} registros</span>
                  ) : <span className="text-slate-400">-</span>}
                </td>
                <td className="text-right tabular-nums">{Number(tarifa.totalTarifas).toLocaleString('es-CO')}</td>
                <td className="text-right tabular-nums text-verde-700">{Number(tarifa.totalAsignadas).toLocaleString('es-CO')}</td>
                <td className="text-right tabular-nums text-amber-700">{Number(tarifa.pendientes).toLocaleString('es-CO')}</td>
                <td>{tarifa.pendientes === 0 ? <span className="badge-ok">Asignada</span> : <span className="badge-warn">Pendiente</span>}</td>
                <td className="text-right space-x-4" onClick={(e) => e.stopPropagation()}>
                  <button className="btn-link text-xs" onClick={() => onSelectTarifa({ jobId: tarifa.jobId, mes: tarifa.mes, anio: tarifa.anio })}>
                    Asignar
                  </button>
                  {tarifa.jobIdDinc ? (
                    <button
                      className="btn-link text-xs text-red-600 hover:text-red-700"
                      disabled={eliminarMutation.isPending}
                      onClick={(e) => confirmarQuitarDinc(e, tarifa)}
                    >
                      {eliminarMutation.isPending && eliminarMutation.variables === tarifa.jobIdDinc ? 'Quitando...' : 'Quitar dinc'}
                    </button>
                  ) : tarifa.totalAsignadas === 0 ? (
                    <button
                      className="btn-link text-xs text-red-600 hover:text-red-700"
                      disabled={eliminarMutation.isPending}
                      onClick={(e) => confirmarEliminar(e, tarifa)}
                    >
                      {eliminarMutation.isPending && eliminarMutation.variables === tarifa.jobId ? 'Eliminando...' : 'Eliminar'}
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
