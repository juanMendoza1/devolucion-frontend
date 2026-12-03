import { api } from './axios';
import { descargarExcel } from './reportes';

export type PlanModo = 'UNICO' | 'PORCENTAJE' | 'VALOR' | 'CUOTAS';

export interface PeriodoRef { mes: number; ano: number }

export interface DevolucionDisponible {
  id: number;
  nombreDevolucion: string;
  totalCapital: number;
  totalIntereses: number;
  totalDevolucion: number;
  usuarios: number;
  ultimoPeriodo?: PeriodoRef;
  periodoSugerido?: PeriodoRef;
}

export interface MovimientoControl {
  id: number;
  mes: number;
  anio: number;
  tipo: 'APERTURA' | 'PLAN' | 'INTERES' | 'PORCION';
  estado: 'ENVIADA' | 'APLICADA' | 'NO_APLICADA' | null;
  numeroPorcion: number | null;
  porcentaje: number | null;
  tasa: number | null;
  saldoAnterior: number;
  interes: number;
  valor: number;
  valorCapital: number;
  valorInteres: number;
  saldoFinal: number;
  usuario: string;
  fecha: string;
  usuarioResolucion: string | null;
  fechaResolucion: string | null;
  observacion: string | null;
}

export interface SiguientePorcion {
  numero: number;
  porcentaje: number;
  saldo: number;
  valor: number;
  valorCapital: number;
  valorInteres: number;
  saldoDespues: number;
  ultima: boolean;
}

export interface ControlDevolucion {
  id: number;
  maestroId: number;
  nombre: string;
  usuario: string;
  fechaApertura: string;
  mesInicio: number;
  anioInicio: number;
  mesActual: number;
  anioActual: number;
  usuarios: number;
  capitalInicial: number;
  interesInicial: number;
  totalInicial: number;
  saldoCapital: number;
  saldoInteres: number;
  saldo: number;
  planModo: PlanModo;
  planValores: string | null;
  estado: 'ABIERTA' | 'FINALIZADA';
  fechaFinalizacion: string | null;
  porcionesEnviadas?: number;
  porcionesAplicadas?: number;
  movimientos?: MovimientoControl[];
  siguientePorcion?: SiguientePorcion | null;
}

export const controlApi = {
  listar: async (): Promise<ControlDevolucion[]> => (await api.get('/control')).data,
  disponibles: async (): Promise<DevolucionDisponible[]> => (await api.get('/control/disponibles')).data,
  detalle: async (id: number): Promise<ControlDevolucion> => (await api.get(`/control/${id}`)).data,
  abrir: async (data: { maestroId: number; mes?: number; anio?: number; planModo: PlanModo; planValores?: string }): Promise<ControlDevolucion> =>
    (await api.post('/control', data)).data,
  plan: async (id: number, modo: PlanModo, valores?: string): Promise<ControlDevolucion> =>
    (await api.put(`/control/${id}/plan`, { modo, valores })).data,
  generarPorcion: async (id: number, porcentaje?: number): Promise<ControlDevolucion> =>
    (await api.post(`/control/${id}/porciones`, porcentaje ? { porcentaje } : {})).data,
  aplicar: async (id: number, movId: number): Promise<ControlDevolucion> =>
    (await api.post(`/control/${id}/porciones/${movId}/aplicar`)).data,
  noAplicada: async (id: number, movId: number, observacion?: string): Promise<ControlDevolucion> =>
    (await api.post(`/control/${id}/porciones/${movId}/no-aplicada`, { observacion })).data,
  avanzar: async (id: number): Promise<ControlDevolucion> => (await api.post(`/control/${id}/avanzar`)).data,
  eliminar: async (id: number): Promise<void> => { await api.delete(`/control/${id}`); },
  excelPorcion: (id: number, movId: number) => descargarExcel(`/control/${id}/porciones/${movId}/excel`, `porcion_${movId}.xlsx`),
  excelTraza: (id: number) => descargarExcel(`/control/${id}/traza/excel`, `traza_control_${id}.xlsx`),
};
