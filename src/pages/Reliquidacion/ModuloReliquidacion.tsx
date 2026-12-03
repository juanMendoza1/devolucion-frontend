import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { reliquidacionApi } from '../../api/reliquidacion';
import { useWebSocketProgress } from '../../hooks/useWebSocketProgress';
import type { ReliquidacionRequest, ReliquidacionResponse, ParametrosConfig, DevolucionMaestro } from '../../types/reliquidacion';
import PanelConfiguracion from './components/PanelConfiguracion';
import TablaResultados from './components/TablaResultados';
import { confirmar } from '../../utils/confirmar';
import ReliquidarExistente from './components/ReliquidarExistente';

const fmtValor = (v: any) => {
  const n = Number(v ?? 0);
  const texto = Math.abs(n).toLocaleString('es-CO', { maximumFractionDigits: 10 });
  return n < 0 ? `-$${texto}` : `$${texto}`;
};

export const ModuloReliquidacion = () => {
  const [vista, setVista] = useState<'NUEVA' | 'EXISTENTE'>('NUEVA');
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [config, setConfig] = useState<ParametrosConfig | null>(null);
  const [consolidados, setConsolidados] = useState<DevolucionMaestro[]>([]);
  const [resultados, setResultados] = useState<ReliquidacionResponse[]>([]);
  // Resúmenes de las tarifas procesadas en la ejecución actual (en producción reemplazan el listado)
  const [resumenes, setResumenes] = useState<any[]>([]);
  // Simulador: usuarios sin tarifa (no se reliquidan y, como todo el simulador, no quedan guardados)
  const [novedades, setNovedades] = useState<any[]>([]);

  // ESTADOS PARA LA ORQUESTACIÓN PASO A PASO
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [paso, setPaso] = useState({ actual: 0, total: 0, completadas: 0 });
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [lastSummary, setLastSummary] = useState<any>(null);

  const [formData, setFormData] = useState<ReliquidacionRequest>({
    nombreDevolucion: '',
    tarifasConfig: [],
    esDemo: true,
    codigosPrueba: [],
    tarifasAProcesar: []
  });

  const activeTopic = (isProcessing && formData.nombreDevolucion)
    ? `/topic/reliquidacion-progress/${formData.nombreDevolucion}`
    : null;

  const { progreso, setProgreso } = useWebSocketProgress({
    topic: activeTopic,
    onError: (msg) => {
      toast.error(msg);
      setIsProcessing(false);
    }
  });

  /**
   * Carga (o recarga) tarifas disponibles y devoluciones. Las tarifas ya liquidadas no vienen del backend,
   * así que se quitan también de la configuración en pantalla para que no se puedan volver a procesar.
   */
  const cargarConfiguracion = useCallback(async () => {
    try {
      const [paramsData, consolidadosData] = await Promise.all([
        reliquidacionApi.getParametros(),
        reliquidacionApi.getConsolidados()
      ]);
      setConfig(paramsData);
      setConsolidados(consolidadosData);
      const disponibles = new Set((paramsData?.lotes || []).map((l: any) => l.jobId));
      setFormData(prev => ({
        ...prev,
        tarifasConfig: prev.tarifasConfig.filter(t => disponibles.has(t.jobId)),
        tarifasAProcesar: prev.tarifasAProcesar.filter(id => disponibles.has(id)),
      }));
    } catch (error) {
      console.error('Error:', error);
      toast.error('Error al cargar la configuración.');
    } finally {
      setLoadingConfig(false);
    }
  }, []);

  useEffect(() => {
    cargarConfiguracion();
  }, [cargarConfiguracion]);

  const finalizarProceso = (mensaje?: string) => {
    setShowSummaryModal(false);
    setIsProcessing(false);
    if (mensaje) toast.success(mensaje);
    cargarConfiguracion();
  };

  const getConfiguracionesActivas = () => {
    return formData.esDemo 
      ? formData.tarifasConfig 
      : formData.tarifasConfig.filter(t => formData.tarifasAProcesar.includes(t.jobId));
  };

  const ejecutarPaso = async (index: number) => {
    const configuraciones = getConfiguracionesActivas();
    
    // Si ya terminamos con todas las tarifas
    if (index >= configuraciones.length) {
      finalizarProceso('Proceso finalizado.');
      return;
    }

    const tarifaActual = configuraciones[index];
    setIsProcessing(true);
    setPaso({ actual: index + 1, total: configuraciones.length, completadas: index });
    setProgreso({ porcentaje: 0, mensaje: `Preparando ${tarifaActual.nombreVisible}...` });

    // Armamos el payload mandando SOLO la tarifa que toca en este paso
    const payloadPaso: ReliquidacionRequest = {
      ...formData,
      tarifasConfig: [tarifaActual],
      tarifasAProcesar: [tarifaActual.jobId]
    };

    try {
      const response: any = await reliquidacionApi.calcular(payloadPaso);
      setPaso({ actual: index + 1, total: configuraciones.length, completadas: index + 1 });
      
      // La API devuelve { resultados: [...], resumen: {...} }
      if (response.resultados && response.resultados.length > 0) {
        setResultados(prev => [...prev, ...response.resultados]);
      }
      if (response.novedades && response.novedades.length > 0) {
        const nombre = tarifaActual.nombreVisible;
        setNovedades(prev => [...prev, ...response.novedades.map((n: any) => ({ ...n, tarifa: nombre }))]);
      }
      
      if (response.resumen) {
        setResumenes(prev => [...prev, response.resumen]);
        setLastSummary({
          ...response.resumen,
          pendientes: configuraciones.length - index - 1
        });
        setShowSummaryModal(true);
      } else {
        ejecutarPaso(index + 1);
      }
      
    } catch (error: any) {
      toast.error(error?.response?.data?.error || `Error procesando ${tarifaActual.nombreVisible}`, { duration: 8000 });
      finalizarProceso();
    }
  };

  const iniciarOrquestacion = () => {
    setResultados([]);
    setResumenes([]);
    setNovedades([]);
    setCurrentStepIndex(0);
    ejecutarPaso(0);
  };

  const handleCalcular = async () => {
    if (!formData.nombreDevolucion.trim()) return toast.error('Debes asignar un nombre a la devolución.');
    if (formData.tarifasConfig.length === 0) return toast.error('Configura al menos una tarifa.');
    
    const sinPeriodos = formData.tarifasConfig.find(t => t.periodosOrdenados.length === 0);
    if (sinPeriodos) {
      return toast.error(`Falta generar la línea de tiempo para: ${sinPeriodos.nombreVisible}`);
    }

    if (formData.esDemo) {
      if (formData.codigosPrueba.length === 0) {
        return toast.error('En el simulador, ingresa al menos un código.');
      }
      iniciarOrquestacion();
    } else {
      if (formData.tarifasAProcesar.length === 0) {
        return toast.error('Selecciona al menos una tarifa a procesar.');
      }
      const ok = await confirmar({
        titulo: '¿Procesar en producción?',
        detalle: `Se liquidarán ${formData.tarifasAProcesar.length} tarifa(s). Para volver a liquidarlas use Reliquidar devolución.`,
        textoConfirmar: 'Sí, procesar',
      });
      if (ok) iniciarOrquestacion();
    }
  };

  const onContinuarPaso = () => {
    setShowSummaryModal(false);
    const next = currentStepIndex + 1;
    setCurrentStepIndex(next);
    ejecutarPaso(next);
  };

  const encabezado = (
    <div className="page-header">
      <div>
        <h1 className="page-title">Reliquidación</h1>
        <p className="page-subtitle">Liquide tarifas nuevas o vuelva a liquidar una devolución existente.</p>
      </div>
      <div className="segmented">
        <button className={`segmented-item ${vista === 'NUEVA' ? 'segmented-item-active' : ''}`} onClick={() => setVista('NUEVA')} disabled={isProcessing}>
          Nueva liquidación
        </button>
        <button className={`segmented-item ${vista === 'EXISTENTE' ? 'segmented-item-active' : ''}`} onClick={() => setVista('EXISTENTE')} disabled={isProcessing}>
          Reliquidar devolución
        </button>
      </div>
    </div>
  );

  if (loadingConfig) {
    return (
      <div className="max-w-7xl">
        {encabezado}
        <div className="card empty-state">
          <span className="spinner mr-2" /> Cargando configuración...
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl space-y-5 relative">
      {encabezado}

      {vista === 'EXISTENTE' ? (
        <ReliquidarExistente consolidados={consolidados} onTerminado={cargarConfiguracion} />
      ) : (
      <>
      <PanelConfiguracion 
        formData={formData} 
        setFormData={setFormData}
        config={config}
        consolidados={consolidados}
        isProcessing={isProcessing}
      />

      <TablaResultados 
        formData={formData}
        setFormData={setFormData}
        resultados={resultados}
        resumenes={resumenes}
        novedades={novedades}
        isProcessing={isProcessing}
        progreso={progreso}
        paso={paso}
        onCalcular={handleCalcular}
        onForzarLimpieza={() => finalizarProceso()}
      />
      </>
      )}

      {/* MODAL DE RESUMEN */}
      {showSummaryModal && lastSummary && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-petroleo-950/50 backdrop-blur-sm">
          <div className="modal max-w-sm">
            <div className="card-header bg-petroleo-50">
              <div>
                <p className="card-title">Tarifa procesada</p>
                <p className="card-hint">{lastSummary.nombreTarifa}</p>
              </div>
              <span className="badge-info">{lastSummary.concepto}</span>
            </div>

            <dl className="px-5 py-4 space-y-2.5 text-sm">
              {[
                ['Usuarios', Number(lastSummary.usuarios ?? 0).toLocaleString('es-CO')],
                ['Capital', fmtValor(lastSummary.capital)],
                ['Intereses', fmtValor(lastSummary.intereses)],
                ['Retirados', Number(lastSummary.retirados ?? 0).toLocaleString('es-CO')],
                ['Desocupados (DXD)', Number(lastSummary.desocupados ?? 0).toLocaleString('es-CO')],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="font-semibold text-petroleo-900 tabular-nums">{v}</dd>
                </div>
              ))}
              <div className="flex justify-between border-b border-slate-100 pb-2">
                <dt className="text-slate-500">Sin tarifa (no liquidados)</dt>
                <dd className={`font-semibold tabular-nums ${Number(lastSummary.novedades) > 0 ? 'text-amber-700' : 'text-slate-500'}`}>
                  {Number(lastSummary.novedades ?? 0).toLocaleString('es-CO')}
                </dd>
              </div>
              <div className="flex justify-between items-center bg-verde-50 px-3 py-2.5 rounded-md border border-verde-200">
                <dt className="text-xs font-semibold text-verde-800 uppercase tracking-wide">Total</dt>
                <dd className="font-bold text-petroleo-900 tabular-nums">{fmtValor(lastSummary.total)}</dd>
              </div>
            </dl>

            <div className="px-5 py-3 border-t border-borde">
              {lastSummary.pendientes > 0 ? (
                <button onClick={onContinuarPaso} className="btn-primary w-full">
                  Siguiente tarifa ({lastSummary.pendientes} pendientes)
                </button>
              ) : (
                <button onClick={() => finalizarProceso('Proceso finalizado.')} className="btn-success w-full">
                  Finalizar
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
