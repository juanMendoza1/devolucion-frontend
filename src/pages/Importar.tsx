import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { uploadImportacionCSV } from '../api/facturas';
import { useWebSocketProgress } from '../hooks/useWebSocketProgress';
import { fuenteDevoluciones, resetFactoryTarifas } from '../api/tarifas';
import { fuenteAjustes } from '../api/ajustes';

const IMPORT_CONFIGS = {
  FACTURAS_ORIGINALES: {
    label: 'Facturas originales',
    description: 'Facturación de Ladmin: un registro por usuario y periodo.',
    columns: [
      'codigo_dataease', 'esp', 'usuario', 'factura', 'uso', 
      'estrato', 'tipo_productor', 'desocupa', 'descto_pap', 'medicion_aforo', 
      'estado', 'porcentaje', 'pagada', 'fecha_pago', 'vlr_factu', 
      'vlr_pagado', 'mes', 'ano', 'toneladas'
    ]
  },
  BASE_TARIFAS: {
    label: 'Tarifas',
    description: 'Lote de tarifas de un periodo (tar o dinc) con su novedad y versión.',
    columns: [
      'mes', 'anio', 'estrato', 'tipo_productor', 'concepto', 'aplicado', 
      'ajustado', 'devolucion', 'porsubcon', 'subcon', 
      'devolucion_aplicar', 'liquidacion', 'esp'
    ]
  }
};

type ImportTypeKey = keyof typeof IMPORT_CONFIGS;

/** Las tarifas de devolución y las de ajuste usan el mismo archivo pero se guardan en tablas distintas. */
type TipoTarifa = 'DEVOLUCION' | 'AJUSTE';

export default function Importar() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importType, setImportType] = useState<ImportTypeKey>('FACTURAS_ORIGINALES');
  const [novedad, setNovedad] = useState('');
  const [version, setVersion] = useState('');
  // Solo para archivos 'dinc' (TA): job_id de la tarifa 'tar' del mismo periodo que complementa
  const [complementaA, setComplementaA] = useState('');
  const [tipoTarifa, setTipoTarifa] = useState<TipoTarifa>('DEVOLUCION');
  const queryClient = useQueryClient();
  const fuente = tipoTarifa === 'AJUSTE' ? fuenteAjustes : fuenteDevoluciones;
  const tipoArchivo = importType === 'BASE_TARIFAS' && tipoTarifa === 'AJUSTE' ? 'AJUSTE_TARIFAS' : importType;

  const { data: lotes } = useQuery({
    queryKey: [fuente.claveLotes],
    queryFn: fuente.getLotes,
    enabled: importType === 'BASE_TARIFAS',
  });
  // 'tar' de TA sin 'dinc' y sin liquidar (la lista de lotes ya excluye las liquidadas)
  const tarifasComplementables = (lotes ?? []).filter(
    // En ajustes tampoco se complementa una tarifa que ya tuvo una aplicación (aunque esté anulada)
    (l: any) => l.concepto === 'TA' && l.liquidacion === 'tar' && !l.jobIdDinc && !l.tuvoAplicacion
  );
  
  const [activeTopic, setActiveTopic] = useState<string | null>(null);

  // Función de limpieza global
  const finalizarImportacion = () => {
    setSelectedFile(null);
    setProgreso({ porcentaje: 0, mensaje: '' });
    setActiveTopic(null);
    setNovedad('');
    setVersion('');
    setComplementaA('');
    queryClient.invalidateQueries({ queryKey: ['lotes'] });
    queryClient.invalidateQueries({ queryKey: ['ajuste-lotes'] });
  };

  const { progreso, setProgreso } = useWebSocketProgress({
    topic: activeTopic,
    onMessage: (data) => {
      // REFUERZO: Si llega el 100%, forzamos el éxito
      if (data.porcentaje === 100) {
        toast.success('Archivo importado.');
        setTimeout(finalizarImportacion, 2000);
      }
    },
    onComplete: () => {
      // Se mantiene por si el hook lo lanza nativamente
      toast.success('Archivo importado.');
      setTimeout(finalizarImportacion, 2000);
    },
    onError: (msg) => {
      toast.error(msg, { duration: 6000 });
      finalizarImportacion();
    }
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      setProgreso({ porcentaje: 0, mensaje: 'Conectando con el servidor...' });
      const data = await uploadImportacionCSV(file, tipoArchivo, novedad, version, complementaA || undefined);
      return data.jobId; 
    },
    onSuccess: (jobId) => {
      setActiveTopic(`/topic/import-progress/${jobId}`);
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.error || 'Ocurrió un error al contactar al servidor', { duration: 6000 });
      finalizarImportacion();
    }
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      if (file.type === 'text/csv' || file.name.endsWith('.csv')) {
        setSelectedFile(file);
        setProgreso({ porcentaje: 0, mensaje: '' });
      } else {
        toast.error('Seleccione un archivo CSV.');
      }
    }
  };

  const handleUpload = () => {
    if (!selectedFile) return;
    
    if (importType === 'BASE_TARIFAS' && (!novedad.trim() || !version.trim())) {
      toast.error('Indique la novedad y la versión.');
      return;
    }

    uploadMutation.mutate(selectedFile);
  };

  const currentConfig = IMPORT_CONFIGS[importType];
  const isBusy = uploadMutation.isPending || activeTopic !== null;

  return (
    <div className="max-w-5xl pb-12 space-y-5">
      <div className="page-header">
        <div>
          <h1 className="page-title">Importaciones</h1>
          <p className="page-subtitle">Carga de archivos CSV de facturación y tarifas.</p>
        </div>
      </div>

      {/* TARJETA PRINCIPAL DE IMPORTACIÓN */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Nueva importación</h2>
            <p className="card-hint">{currentConfig.description}</p>
          </div>
          {isBusy && <span className="badge-info gap-1.5"><span className="spinner h-3 w-3" /> En proceso</span>}
        </div>

        <div className="card-body space-y-6">
          <div>
            <p className="label">Tipo de archivo</p>
            <div className="segmented">
              {(Object.keys(IMPORT_CONFIGS) as ImportTypeKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  disabled={isBusy}
                  className={`segmented-item ${importType === key ? 'segmented-item-active' : ''}`}
                  onClick={() => {
                    setImportType(key);
                    setSelectedFile(null);
                    setNovedad('');
                    setVersion('');
                    setComplementaA('');
                  }}
                >
                  {IMPORT_CONFIGS[key].label}
                </button>
              ))}
            </div>

            {importType === 'BASE_TARIFAS' && (
              <div className="mt-5">
                <p className="label">Tipo de tarifa</p>
                <div className="segmented">
                  {(['DEVOLUCION', 'AJUSTE'] as TipoTarifa[]).map((tipo) => (
                    <button
                      key={tipo}
                      type="button"
                      disabled={isBusy}
                      className={`segmented-item ${tipoTarifa === tipo ? 'segmented-item-active' : ''}`}
                      onClick={() => {
                        setTipoTarifa(tipo);
                        setComplementaA('');
                      }}
                    >
                      {tipo === 'DEVOLUCION' ? 'Devolución' : 'Ajuste'}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500 mt-1.5">
                  {tipoTarifa === 'DEVOLUCION'
                    ? 'Valores a favor del usuario: se reliquidan por periodos y pueden llevar intereses.'
                    : 'Valores positivos a cargo del usuario: se aplican una sola vez a los facturados en el mes del archivo, sin intereses. devolucion_aplicar no puede ser negativa.'}
                </p>
              </div>
            )}

            {importType === 'BASE_TARIFAS' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
                <div>
                  <label className="label" htmlFor="novedad">Nombre de la novedad <span className="text-red-600">*</span></label>
                  <input
                    id="novedad"
                    type="text"
                    placeholder="ESPERANZA FEB-25"
                    value={novedad}
                    onChange={(e) => setNovedad(e.target.value)}
                    disabled={isBusy}
                    className="input disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="version">Versión <span className="text-red-600">*</span></label>
                  <input
                    id="version"
                    type="text"
                    placeholder="V.1"
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                    disabled={isBusy}
                    className="input disabled:opacity-50"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="label" htmlFor="complementa">Complementa a (solo 'dinc' de TA)</label>
                  <select
                    id="complementa"
                    value={complementaA}
                    onChange={(e) => setComplementaA(e.target.value)}
                    disabled={isBusy}
                    className="input max-w-xl cursor-pointer disabled:opacity-50"
                  >
                    <option value="">No aplica: el archivo es 'tar'</option>
                    {tarifasComplementables.map((l: any) => (
                      <option key={l.jobId} value={l.jobId}>
                        {String(l.mes).padStart(2, '0')}/{l.anio} - {l.novedad || 'Sin novedad'} ({l.totalTarifas} registros)
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-slate-500 mt-1.5">Se aplica a las suscripciones con porcentaje, junto con la 'tar' del mismo periodo.</p>
                </div>
              </div>
            )}
          </div>

          <div>
            <p className="label">Columnas del archivo (primera fila)</p>
            <div className="flex flex-wrap gap-1.5">
              {currentConfig.columns.map((col, index) => (
                <span key={index} className="px-2 py-0.5 bg-fondo text-petroleo-800 text-xs rounded-md border border-borde font-mono">
                  {col}
                </span>
              ))}
            </div>
          </div>

          <div className="border border-dashed border-petroleo-200 rounded-lg px-6 py-7 flex flex-col items-center justify-center text-center bg-fondo">
            <p className="text-sm text-slate-500 mb-3">Archivo CSV</p>
            <label className={`btn-secondary ${isBusy ? 'opacity-50 cursor-not-allowed' : ''}`}>
              Seleccionar archivo
              <input 
                type="file" 
                accept=".csv" 
                className="hidden" 
                onChange={handleFileChange}
                disabled={isBusy}
              />
            </label>
          </div>

          {selectedFile && (
            <div className="rounded-lg border border-borde p-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="label mb-0.5">Archivo seleccionado</p>
                  <p className="text-sm font-semibold text-petroleo-900 truncate">{selectedFile.name}</p>
                  <p className="text-xs text-slate-400 tabular-nums">{(selectedFile.size / 1024).toFixed(2)} KB</p>
                </div>
                <button
                  onClick={handleUpload}
                  disabled={isBusy}
                  className="btn-success"
                >
                  {isBusy ? (
                    <><span className="spinner" /> Procesando...</>
                  ) : (
                    'Confirmar importación'
                  )}
                </button>
              </div>

              {isBusy && (
                <div className="space-y-2 mt-5">
                  <div className="flex justify-between text-xs font-semibold text-petroleo-800">
                    <span>{progreso.mensaje || 'Conectando con el servidor...'}</span>
                    <span className="tabular-nums">{progreso.porcentaje}%</span>
                  </div>
                  <div className="h-2 w-full bg-petroleo-100 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-verde-500 transition-all duration-300 ease-out rounded-full"
                      style={{ width: `${Math.max(progreso.porcentaje, 5)}%` }}
                    ></div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ZONA DE PELIGRO: RESET DE FÁBRICA */}
      <div className="card border-red-200">
        <div className="card-body flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <h2 className="card-title text-red-700">Restablecer sistema</h2>
            <p className="card-hint max-w-2xl">
              Borra tarifas, versiones, asignaciones y reliquidaciones. No toca facturas ni aprovechadores. Solo administrador.
            </p>
          </div>
          <button
            disabled={isBusy}
            onClick={() => {
              toast((t) => (
                <div className="flex flex-col gap-2">
                  <p className="font-semibold text-sm text-petroleo-900">¿Restablecer el sistema?</p>
                  <p className="text-xs text-slate-500">Se vacían las tablas de tarifas y cálculos.</p>
                  <div className="flex gap-2 mt-2">
                    <button 
                      onClick={async () => {
                        toast.dismiss(t.id);
                        const loadingToast = toast.loading('Reseteando sistema...');
                        try {
                          await resetFactoryTarifas();
                          toast.success('Sistema restablecido.', { id: loadingToast });
                          setTimeout(() => window.location.reload(), 1500);
                        } catch (error: any) {
                          const msg = error?.response?.status === 403
                            ? 'Solo el administrador puede resetear el sistema.'
                            : error?.response?.data?.error || 'Error al resetear el sistema';
                          toast.error(msg, { id: loadingToast });
                        }
                      }}
                      className="btn-sm inline-flex items-center rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 transition-colors cursor-pointer"
                    >
                      Restablecer
                    </button>
                    <button 
                      onClick={() => toast.dismiss(t.id)}
                      className="btn-secondary btn-sm"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ), { duration: Infinity, position: 'bottom-right' });
            }}
            className="btn-danger shrink-0"
          >
            Restablecer
          </button>
        </div>
      </div>
    </div>
  );
}
