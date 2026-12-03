import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ajustesApi, descargarFacturacionAjuste, getResumenFacturacionAjuste } from '../../api/ajustes';
import { fmtNumero, fmtValor, periodo } from '../../utils/formato';

/** Facturación ajuste: una fila por usuario con valor de ajuste (codigo_dataease, valor_ajuste). Solo aplicaciones vigentes. */
export default function ReporteFacturacionAjuste() {
  const [aplicacionId, setAplicacionId] = useState<number | null>(null);

  const { data: aplicaciones = [], isLoading } = useQuery({
    queryKey: ['ajuste-aplicaciones'],
    queryFn: ajustesApi.listarAplicaciones,
  });
  const vigentes = aplicaciones.filter((a) => a.estado === 'APLICADO');

  const { data: resumen, isFetching, isError } = useQuery({
    queryKey: ['resumen-facturacion-ajuste', aplicacionId],
    queryFn: () => getResumenFacturacionAjuste(aplicacionId!),
    enabled: aplicacionId !== null,
  });

  const descarga = useMutation({
    mutationFn: (id: number) => descargarFacturacionAjuste(id),
    onSuccess: (nombre) => toast.success(`Reporte descargado: ${nombre}`),
    onError: () => toast.error('No se pudo generar el reporte.'),
  });

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">Facturación ajuste</h2>
          <p className="card-hint">Una fila por usuario con ajuste: codigo_dataease, valor_ajuste. Deshabitados excluidos.</p>
        </div>
      </div>

      <div className="card-body space-y-5">
        <div className="max-w-lg">
          <label className="label" htmlFor="aplicacion-ajuste">Ajuste</label>
          <select
            id="aplicacion-ajuste"
            className="input cursor-pointer"
            value={aplicacionId ?? ''}
            onChange={(e) => setAplicacionId(e.target.value ? Number(e.target.value) : null)}
            disabled={isLoading || descarga.isPending}
          >
            <option value="">
              {isLoading ? 'Cargando ajustes...' : vigentes.length === 0 ? 'No hay ajustes aplicados' : 'Seleccione'}
            </option>
            {vigentes.map((a) => (
              <option key={a.id} value={a.id}>{periodo(a.mes, a.anio)} - {a.nombre}</option>
            ))}
          </select>
        </div>

        {aplicacionId !== null && (
          isFetching ? (
            <div className="rounded-lg border border-borde bg-fondo py-10 text-center text-sm text-slate-400">
              <span className="spinner mr-2" /> Calculando...
            </div>
          ) : isError || !resumen ? (
            <div className="rounded-lg border border-red-200 bg-red-50 py-6 text-center text-sm text-red-700">
              No fue posible consultar el ajuste.
            </div>
          ) : (
            <div className="rounded-lg border border-borde overflow-hidden">
              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-borde">
                <div className="px-5 py-4">
                  <p className="stat-label">Usuarios en el reporte</p>
                  <p className="stat-value">{fmtNumero(resumen.usuarios)}</p>
                </div>
                <div className="px-5 py-4">
                  <p className="stat-label">Valor ajuste</p>
                  <p className="stat-value">{fmtValor(resumen.valor_ajuste)}</p>
                </div>
              </div>
              <div className="px-5 py-4 bg-fondo border-t border-borde flex flex-wrap items-center justify-between gap-4">
                <p className="text-xs text-slate-500">Solo usuarios con valor de ajuste.</p>
                <button
                  className="btn-primary"
                  disabled={descarga.isPending || Number(resumen.usuarios) === 0}
                  onClick={() => descarga.mutate(aplicacionId)}
                >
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
