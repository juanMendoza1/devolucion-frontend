import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { reliquidacionApi } from '../../api/reliquidacion';
import { descargarFacturacionDevolucion, getResumenFacturacionDevolucion } from '../../api/reportes';
import ReporteConsolidadoMes from './ReporteConsolidadoMes';
import ReporteNovedades from './ReporteNovedades';
import ReporteFacturacionAjuste from './ReporteFacturacionAjuste';

const fmtValor = (v: number | null | undefined) => {
  const n = Number(v ?? 0);
  const texto = Math.abs(n).toLocaleString('es-CO', { maximumFractionDigits: 10 });
  return n < 0 ? `-$${texto}` : `$${texto}`;
};

export default function ModuloReportes() {
  const [tipo, setTipo] = useState<'DEVOLUCION' | 'AJUSTE'>('DEVOLUCION');
  const [maestroId, setMaestroId] = useState<number | null>(null);

  const { data: devoluciones = [], isLoading: cargandoDevoluciones } = useQuery({
    queryKey: ['consolidados-reportes'],
    queryFn: reliquidacionApi.getConsolidados,
  });
  const devolucionesProduccion = devoluciones.filter((d: any) => !d.esDemo);

  const { data: resumen, isFetching: cargandoResumen, isError } = useQuery({
    queryKey: ['resumen-facturacion', maestroId],
    queryFn: () => getResumenFacturacionDevolucion(maestroId!),
    enabled: maestroId !== null,
  });

  const descarga = useMutation({
    mutationFn: (id: number) => descargarFacturacionDevolucion(id),
    onSuccess: (nombre) => toast.success(`Reporte descargado: ${nombre}`),
    onError: () => toast.error('No se pudo generar el reporte.'),
  });

  return (
    <div className="max-w-6xl space-y-5">
      <div className="page-header">
        <div>
          <h1 className="page-title">Reportes</h1>
          <p className="page-subtitle">Archivos de las devoluciones liquidadas y de los ajustes aplicados, con todos los decimales.</p>
        </div>
        <div className="segmented">
          <button
            className={`segmented-item ${tipo === 'DEVOLUCION' ? 'segmented-item-active' : ''}`}
            onClick={() => setTipo('DEVOLUCION')}
          >
            Devolución
          </button>
          <button
            className={`segmented-item ${tipo === 'AJUSTE' ? 'segmented-item-active' : ''}`}
            onClick={() => setTipo('AJUSTE')}
          >
            Ajuste
          </button>
        </div>
      </div>

      {tipo === 'AJUSTE' && <ReporteFacturacionAjuste />}

      {tipo === 'DEVOLUCION' && (<>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Facturación devolución</h2>
            <p className="card-hint">Una fila por usuario con devolución: codigo_dataease, valor_devolucion, interes. Suma todas las tarifas.</p>
          </div>
        </div>

        <div className="card-body space-y-5">
          <div className="max-w-lg">
            <label className="label" htmlFor="devolucion">Devolución</label>
            <select
              id="devolucion"
              className="input cursor-pointer"
              value={maestroId ?? ''}
              onChange={(e) => setMaestroId(e.target.value ? Number(e.target.value) : null)}
              disabled={cargandoDevoluciones || descarga.isPending}
            >
              <option value="">
                {cargandoDevoluciones ? 'Cargando devoluciones...' : devolucionesProduccion.length === 0 ? 'No hay devoluciones liquidadas' : 'Seleccione'}
              </option>
              {devolucionesProduccion.map((d: any) => (
                <option key={d.id} value={d.id}>{d.nombreDevolucion}</option>
              ))}
            </select>
          </div>

          {maestroId !== null && (
            cargandoResumen ? (
              <div className="rounded-lg border border-borde bg-fondo py-10 text-center text-sm text-slate-400">
                <span className="spinner mr-2" /> Calculando...
              </div>
            ) : isError || !resumen ? (
              <div className="rounded-lg border border-red-200 bg-red-50 py-6 text-center text-sm text-red-700">
                No fue posible consultar la devolución.
              </div>
            ) : (
              <div className="rounded-lg border border-borde overflow-hidden">
                <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-borde">
                  <div className="px-5 py-4">
                    <p className="stat-label">Usuarios en el reporte</p>
                    <p className="stat-value">{Number(resumen.usuarios).toLocaleString('es-CO')}</p>
                  </div>
                  <div className="px-5 py-4">
                    <p className="stat-label">Valor devolución</p>
                    <p className="stat-value">{fmtValor(resumen.valor_devolucion)}</p>
                  </div>
                  <div className="px-5 py-4">
                    <p className="stat-label">Interés</p>
                    <p className="stat-value">{fmtValor(resumen.interes)}</p>
                  </div>
                </div>
                <div className="px-5 py-4 bg-fondo border-t border-borde flex flex-wrap items-center justify-between gap-4">
                  <p className="text-xs text-slate-500">Solo usuarios con valor de devolución.</p>
                  <button
                    className="btn-primary"
                    disabled={descarga.isPending || Number(resumen.usuarios) === 0}
                    onClick={() => descarga.mutate(maestroId)}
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

      <ReporteConsolidadoMes devoluciones={devolucionesProduccion} cargando={cargandoDevoluciones} />

      <ReporteNovedades devoluciones={devolucionesProduccion} cargando={cargandoDevoluciones} />
      </>)}
    </div>
  );
}
