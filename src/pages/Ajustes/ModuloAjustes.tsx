import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import GridTarifas from '../Tarifas/components/GridTarifas';
import DetalleTarifa from '../Tarifas/components/DetalleTarifa';
import { ajustesApi, fuenteAjustes, type AplicacionAjuste } from '../../api/ajustes';
import { confirmar } from '../../utils/confirmar';
import { fmtFecha, fmtNumero, fmtValor, mensajeError, periodo } from '../../utils/formato';

type Pestana = 'tarifas' | 'aplicar' | 'aplicaciones';

/**
 * Ajustes: valores positivos a cargo del usuario. Se cargan en Importaciones (tipo de tarifa Ajuste),
 * se les asigna tercero aprovechador y se aplican una sola vez a los usuarios facturados en el mes del archivo,
 * sin intereses. Una aplicación puede anularse; la tarifa vuelve a quedar disponible.
 */
export default function ModuloAjustes() {
  const [pestana, setPestana] = useState<Pestana>('tarifas');
  const [tarifaSeleccionada, setTarifaSeleccionada] = useState<{ jobId: string; mes: number; anio: number } | null>(null);

  const pestanas: [Pestana, string][] = [
    ['tarifas', 'Tarifas y aprovechadores'],
    ['aplicar', 'Aplicar ajuste'],
    ['aplicaciones', 'Aplicaciones'],
  ];

  return (
    <div className="max-w-7xl space-y-5">
      <div className="page-header">
        <div>
          <h1 className="page-title">Ajustes</h1>
          <p className="page-subtitle">Valores positivos a cargo del usuario. Se aplican una vez, al mes de la tarifa, sin intereses.</p>
        </div>
        <div className="segmented">
          {pestanas.map(([clave, texto]) => (
            <button
              key={clave}
              onClick={() => {
                setPestana(clave);
                setTarifaSeleccionada(null);
              }}
              className={`segmented-item ${pestana === clave ? 'segmented-item-active' : ''}`}
            >
              {texto}
            </button>
          ))}
        </div>
      </div>

      {pestana === 'tarifas' && (
        tarifaSeleccionada ? (
          <DetalleTarifa tarifa={tarifaSeleccionada} onVolver={() => setTarifaSeleccionada(null)} fuente={fuenteAjustes} />
        ) : (
          <GridTarifas onSelectTarifa={setTarifaSeleccionada} fuente={fuenteAjustes} />
        )
      )}

      {pestana === 'aplicar' && <AplicarAjuste onAplicado={() => setPestana('aplicaciones')} />}

      {pestana === 'aplicaciones' && <ListaAplicaciones />}
    </div>
  );
}

// =====================================================================
// Aplicar
// =====================================================================

function AplicarAjuste({ onAplicado }: { onAplicado: () => void }) {
  const queryClient = useQueryClient();
  const [jobId, setJobId] = useState('');
  const [nombre, setNombre] = useState('');
  const [simulacion, setSimulacion] = useState<AplicacionAjuste | null>(null);

  const { data: tarifas = [], isLoading } = useQuery({ queryKey: [fuenteAjustes.claveLotes], queryFn: fuenteAjustes.getLotes });
  const tarifa = tarifas.find((t: any) => t.jobId === jobId);
  const sinAprovechador = Number(tarifa?.pendientes ?? 0);

  const simular = useMutation({
    mutationFn: () => ajustesApi.simular(jobId),
    onSuccess: setSimulacion,
    onError: (e) => toast.error(mensajeError(e, 'No se pudo simular el ajuste.')),
  });

  const aplicar = useMutation({
    mutationFn: () => ajustesApi.aplicar(jobId, nombre),
    onSuccess: (r) => {
      toast.success(`Ajuste aplicado: ${fmtNumero(r.usuarios)} usuarios, ${fmtValor(r.totalAjuste)}.`);
      queryClient.invalidateQueries({ queryKey: [fuenteAjustes.claveLotes] });
      queryClient.invalidateQueries({ queryKey: ['ajuste-aplicaciones'] });
      setJobId('');
      setNombre('');
      setSimulacion(null);
      onAplicado();
    },
    onError: (e) => toast.error(mensajeError(e, 'No se pudo aplicar el ajuste.'), { duration: 6000 }),
  });

  const confirmarAplicar = async () => {
    const ok = await confirmar({
      titulo: `¿Aplicar el ajuste ${periodo(tarifa?.mes, tarifa?.anio)}?`,
      detalle: 'Se calcula para los usuarios facturados en ese mes y la tarifa deja de estar disponible. Solo se puede repetir anulando la aplicación.',
      textoConfirmar: 'Aplicar',
    });
    if (ok) aplicar.mutate();
  };

  const ocupado = simular.isPending || aplicar.isPending;

  return (
    <div className="space-y-5">
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Aplicar ajuste</h2>
            <p className="card-hint">Usuarios: la última factura de cada código en el mes de la tarifa. Deshabitados quedan en 0. Con porcentaje usan la 'dinc'.</p>
          </div>
        </div>
        <div className="card-body space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="label" htmlFor="tarifa-ajuste">Tarifa de ajuste</label>
              <select
                id="tarifa-ajuste"
                className="input cursor-pointer"
                value={jobId}
                disabled={isLoading || ocupado}
                onChange={(e) => {
                  const t = tarifas.find((x: any) => x.jobId === e.target.value);
                  setJobId(e.target.value);
                  setNombre(t?.novedad ?? '');
                  setSimulacion(null);
                }}
              >
                <option value="">
                  {isLoading ? 'Cargando tarifas...' : tarifas.length === 0 ? 'No hay tarifas de ajuste pendientes' : 'Seleccione'}
                </option>
                {tarifas.map((t: any) => (
                  <option key={t.jobId} value={t.jobId}>
                    {periodo(t.mes, t.anio)} - {t.novedad} ({t.version}) - {t.totalTarifas} registros{t.jobIdDinc ? ' con dinc' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="nombre-ajuste">Nombre de la aplicación</label>
              <input
                id="nombre-ajuste"
                className="input"
                value={nombre}
                disabled={!jobId || ocupado}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="AJUSTE FEB-26"
              />
            </div>
          </div>

          {tarifa && sinAprovechador > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              La tarifa tiene {sinAprovechador} de {tarifa.totalTarifas} filas sin tercero aprovechador. Puede simular,
              pero para aplicar debe asignarlos en la pestaña Tarifas y aprovechadores.
            </div>
          )}
          {tarifa?.tuvoAplicacion && (
            <p className="text-xs text-slate-500">Esta tarifa tuvo una aplicación anulada.</p>
          )}

          <div className="flex flex-wrap gap-3">
            <button className="btn-secondary" disabled={!jobId || ocupado} onClick={() => simular.mutate()}>
              {simular.isPending && <span className="spinner" />}
              {simular.isPending ? 'Simulando...' : 'Simular'}
            </button>
            <button className="btn-success" disabled={!jobId || ocupado || sinAprovechador > 0} onClick={confirmarAplicar}>
              {aplicar.isPending && <span className="spinner" />}
              {aplicar.isPending ? 'Aplicando...' : 'Aplicar'}
            </button>
          </div>
        </div>
      </div>

      {simulacion && (
        <ResumenAjuste datos={simulacion} titulo="Simulación (no se guardó nada)" />
      )}
    </div>
  );
}

// =====================================================================
// Aplicaciones
// =====================================================================

function ListaAplicaciones() {
  const [seleccion, setSeleccion] = useState<number | null>(null);
  const { data: aplicaciones = [], isLoading } = useQuery({
    queryKey: ['ajuste-aplicaciones'],
    queryFn: ajustesApi.listarAplicaciones,
  });

  if (seleccion !== null) {
    return <DetalleAplicacion id={seleccion} onVolver={() => setSeleccion(null)} />;
  }
  if (isLoading) {
    return <div className="card empty-state"><span className="spinner mr-2" /> Cargando aplicaciones...</div>;
  }
  if (aplicaciones.length === 0) {
    return <div className="card empty-state">Todavía no se ha aplicado ningún ajuste.</div>;
  }

  const vigentes = aplicaciones.filter((a) => a.estado === 'APLICADO');
  return (
    <div className="card overflow-hidden">
      <div className="stat-strip grid-cols-2 md:grid-cols-3">
        <div className="stat"><p className="stat-label">Aplicaciones vigentes</p><p className="stat-value">{vigentes.length}</p></div>
        <div className="stat"><p className="stat-label">Usuarios con ajuste</p><p className="stat-value">{fmtNumero(vigentes.reduce((s, a) => s + Number(a.usuarios), 0))}</p></div>
        <div className="stat"><p className="stat-label">Total ajustes vigentes</p><p className="stat-value">{fmtValor(vigentes.reduce((s, a) => s + Number(a.totalAjuste), 0))}</p></div>
      </div>
      <div className="overflow-x-auto">
        <table className="table-base whitespace-nowrap">
          <thead>
            <tr>
              <th>Periodo</th>
              <th>Nombre</th>
              <th>Tarifa</th>
              <th className="text-right">Usuarios</th>
              <th className="text-right">Total ajuste</th>
              <th>Estado</th>
              <th>Aplicado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {aplicaciones.map((a) => (
              <tr key={a.id} className="cursor-pointer" onClick={() => setSeleccion(a.id)}>
                <td className="font-bold text-petroleo-900 tabular-nums">{periodo(a.mes, a.anio)}</td>
                <td className="text-sm">{a.nombre}</td>
                <td className="text-xs text-slate-500">{a.novedad} ({a.version})</td>
                <td className="text-right tabular-nums">{fmtNumero(a.usuarios)}</td>
                <td className="text-right tabular-nums font-semibold">{fmtValor(a.totalAjuste)}</td>
                <td>{a.estado === 'APLICADO' ? <span className="badge-ok">Aplicado</span> : <span className="badge-off">Anulado</span>}</td>
                <td className="text-xs text-slate-500">{a.usuario} - {fmtFecha(a.fecha)}</td>
                <td className="text-right"><button className="btn-link text-xs">Ver</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DetalleAplicacion({ id, onVolver }: { id: number; onVolver: () => void }) {
  const queryClient = useQueryClient();
  const [motivo, setMotivo] = useState('');
  const { data, isLoading, isError } = useQuery({ queryKey: ['ajuste-aplicacion', id], queryFn: () => ajustesApi.getAplicacion(id) });

  const anular = useMutation({
    mutationFn: () => ajustesApi.anular(id, motivo),
    onSuccess: () => {
      toast.success('Aplicación anulada. La tarifa vuelve a estar disponible.');
      setMotivo('');
      queryClient.invalidateQueries({ queryKey: ['ajuste-aplicacion', id] });
      queryClient.invalidateQueries({ queryKey: ['ajuste-aplicaciones'] });
      queryClient.invalidateQueries({ queryKey: [fuenteAjustes.claveLotes] });
    },
    onError: (e) => toast.error(mensajeError(e, 'No se pudo anular la aplicación.')),
  });

  const confirmarAnular = async () => {
    if (!motivo.trim()) return toast.error('Indique el motivo de la anulación.');
    const ok = await confirmar({
      titulo: `¿Anular el ajuste ${data?.nombre}?`,
      detalle: 'Sus valores dejan de contar en reportes y la tarifa queda disponible para aplicarse de nuevo.',
      textoConfirmar: 'Anular',
      peligroso: true,
    });
    if (ok) anular.mutate();
  };

  return (
    <div className="space-y-5">
      <div>
        <button className="btn-secondary btn-sm" onClick={onVolver}>Volver</button>
      </div>
      {isLoading ? (
        <div className="card empty-state"><span className="spinner mr-2" /> Cargando...</div>
      ) : isError || !data ? (
        <div className="card empty-state text-red-700">No fue posible consultar la aplicación.</div>
      ) : (
        <>
          <ResumenAjuste datos={data} titulo={`${data.nombre} - ${periodo(data.mes, data.anio)}`} />
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Anulación</h2>
                <p className="card-hint">Aplicado por {data.usuario} el {fmtFecha(data.fecha)}.</p>
              </div>
              {data.estado === 'APLICADO' ? <span className="badge-ok">Aplicado</span> : <span className="badge-off">Anulado</span>}
            </div>
            <div className="card-body">
              {data.estado === 'ANULADO' ? (
                <p className="text-sm text-slate-600">
                  Anulado por {data.usuarioAnulacion} el {fmtFecha(data.fechaAnulacion)}. Motivo: {data.motivoAnulacion}
                </p>
              ) : (
                <div className="flex flex-col md:flex-row gap-3 md:items-end">
                  <div className="flex-1">
                    <label className="label" htmlFor="motivo-anulacion">Motivo</label>
                    <input
                      id="motivo-anulacion"
                      className="input"
                      value={motivo}
                      onChange={(e) => setMotivo(e.target.value)}
                      placeholder="Ej.: tarifa cargada con valores errados"
                      disabled={anular.isPending}
                    />
                  </div>
                  <button className="btn-danger shrink-0" disabled={anular.isPending} onClick={confirmarAnular}>
                    {anular.isPending && <span className="spinner" />}
                    {anular.isPending ? 'Anulando...' : 'Anular aplicación'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// =====================================================================
// Resumen (simulación y detalle)
// =====================================================================

function ResumenAjuste({ datos, titulo }: { datos: AplicacionAjuste; titulo: string }) {
  return (
    <div className="card overflow-hidden">
      <div className="card-header">
        <div>
          <h2 className="card-title">{titulo}</h2>
          <p className="card-hint">Tarifa {datos.novedad} ({datos.version}) - concepto {datos.concepto}</p>
        </div>
      </div>
      <div className="stat-strip grid-cols-2 md:grid-cols-4">
        <div className="stat"><p className="stat-label">Usuarios con ajuste</p><p className="stat-value">{fmtNumero(datos.usuarios)}</p></div>
        <div className="stat"><p className="stat-label">Deshabitados (valor 0)</p><p className="stat-value">{fmtNumero(datos.deshabitados)}</p></div>
        <div className="stat"><p className="stat-label">Sin tarifa (novedades)</p><p className={`stat-value ${datos.novedades > 0 ? 'text-amber-700' : ''}`}>{fmtNumero(datos.novedades)}</p></div>
        <div className="stat"><p className="stat-label">Total ajuste</p><p className="stat-value text-verde-700">{fmtValor(datos.totalAjuste)}</p></div>
      </div>

      <div className="overflow-x-auto">
        <table className="table-base whitespace-nowrap text-sm">
          <thead>
            <tr>
              <th>Estrato</th>
              <th>Tipo productor</th>
              <th>Liquidación</th>
              <th className="text-right">Valor tarifa</th>
              <th className="text-right">Usuarios</th>
              <th className="text-right">Deshabitados</th>
              <th className="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {(datos.porTarifa ?? []).map((f, i) => (
              <tr key={i}>
                <td className="font-semibold">{f.estrato}</td>
                <td className="font-mono">{f.tipo_productor}</td>
                <td className="text-slate-500">{f.liquidacion}</td>
                <td className="text-right tabular-nums">{fmtValor(f.valor_tarifa)}</td>
                <td className="text-right tabular-nums">{fmtNumero(f.usuarios)}</td>
                <td className="text-right tabular-nums text-slate-500">{fmtNumero(f.deshabitados)}</td>
                <td className="text-right tabular-nums font-semibold">{fmtValor(f.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card-body grid grid-cols-1 lg:grid-cols-2 gap-6 border-t border-borde">
        <div>
          <p className="label">Por tercero aprovechador</p>
          {(datos.porAprovechador ?? []).length === 0 ? (
            <p className="text-sm text-slate-400">Ninguna fila tiene aprovechador asignado.</p>
          ) : (
            <table className="table-base text-sm">
              <thead><tr><th>NIT</th><th>Nombre</th><th className="text-right">Usuarios</th><th className="text-right">Total</th></tr></thead>
              <tbody>
                {datos.porAprovechador!.map((a) => (
                  <tr key={a.id}>
                    <td className="font-mono whitespace-nowrap">{a.nit}</td>
                    <td>{a.nombre}</td>
                    <td className="text-right tabular-nums">{fmtNumero(a.usuarios)}</td>
                    <td className="text-right tabular-nums">{fmtValor(a.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {datos.filasSinAprovechador !== undefined && datos.filasSinAprovechador > 0 && (
            <p className="text-xs text-amber-700 mt-2">{datos.filasSinAprovechador} filas de la tarifa sin aprovechador.</p>
          )}
          <p className="text-xs text-slate-400 mt-2">Si una fila tiene varias asociaciones, sus usuarios cuentan completos en cada una.</p>
        </div>
        <div>
          <p className="label">Novedades (usuarios sin fila de tarifa)</p>
          {(datos.novedadesPorMotivo ?? []).length === 0 ? (
            <p className="text-sm text-slate-400">Sin novedades.</p>
          ) : (
            <ul className="text-sm space-y-1">
              {datos.novedadesPorMotivo!.map((n) => (
                <li key={n.motivo} className="flex justify-between gap-4">
                  <span>{n.motivo}</span>
                  <span className="tabular-nums font-semibold">{fmtNumero(n.usuarios)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
