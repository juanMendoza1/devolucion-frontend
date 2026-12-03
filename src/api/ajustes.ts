import { api } from './axios';
import { descargarExcel } from './reportes';

/** Fuente de datos de las pantallas de tarifas: la de devoluciones o la de ajustes (tablas aparte). */
export interface FuenteTarifas {
  claveLotes: string;
  getLotes: () => Promise<any[]>;
  getFilas: (jobId: string, mes: number, anio: number, page?: number, size?: number) => Promise<any>;
  asignar: (data: { aprovechadorIds: number[]; tarifasIds: number[] }) => Promise<any>;
  retirar: (data: { aprovechadorIds: number[]; tarifasIds: number[] }) => Promise<any>;
  eliminar: (jobId: string) => Promise<any>;
}

export const fuenteAjustes: FuenteTarifas = {
  claveLotes: 'ajuste-lotes',
  getLotes: async () => (await api.get('/ajustes/tarifas/lotes')).data,
  getFilas: async (jobId, _mes, _anio, page = 0, size = 24) =>
    (await api.get(`/ajustes/tarifas/lote/${jobId}`, { params: { page, size } })).data,
  asignar: async (data) => (await api.post('/ajustes/tarifas/asignar-aprovechador', data)).data,
  retirar: async (data) => (await api.post('/ajustes/tarifas/retirar-aprovechador', data)).data,
  eliminar: async (jobId) => (await api.delete(`/ajustes/tarifas/lote/${jobId}`)).data,
};

export interface FilaPorTarifa {
  estrato: string;
  tipo_productor: string;
  liquidacion: string;
  valor_tarifa: number;
  usuarios: number;
  deshabitados: number;
  total: number;
}

export interface AplicacionAjuste {
  id: number;
  jobId: string;
  nombre: string;
  novedad: string;
  version: string;
  mes: number;
  anio: number;
  concepto: string;
  usuarios: number;
  deshabitados: number;
  novedades: number;
  totalAjuste: number;
  estado: 'APLICADO' | 'ANULADO' | 'SIMULACION';
  usuario: string;
  fecha: string;
  usuarioAnulacion: string | null;
  fechaAnulacion: string | null;
  motivoAnulacion: string | null;
  porTarifa?: FilaPorTarifa[];
  porAprovechador?: { id: number; nit: string; nombre: string; usuarios: number; total: number }[];
  novedadesPorMotivo?: { motivo: string; usuarios: number }[];
  filasSinAprovechador?: number;
}

export const ajustesApi = {
  simular: async (jobId: string): Promise<AplicacionAjuste> => (await api.post(`/ajustes/simular/${jobId}`)).data,
  aplicar: async (jobId: string, nombre: string): Promise<AplicacionAjuste> =>
    (await api.post('/ajustes/aplicaciones', { jobId, nombre })).data,
  listarAplicaciones: async (): Promise<AplicacionAjuste[]> => (await api.get('/ajustes/aplicaciones')).data,
  getAplicacion: async (id: number): Promise<AplicacionAjuste> => (await api.get(`/ajustes/aplicaciones/${id}`)).data,
  anular: async (id: number, motivo: string): Promise<AplicacionAjuste> =>
    (await api.post(`/ajustes/aplicaciones/${id}/anular`, { motivo })).data,
};

export interface ResumenFacturacionAjuste {
  id: number;
  nombre: string;
  mes: number;
  anio: number;
  usuarios: number;
  valor_ajuste: number;
}

export const getResumenFacturacionAjuste = async (aplicacionId: number): Promise<ResumenFacturacionAjuste> =>
  (await api.get(`/reportes/facturacion-ajuste/${aplicacionId}/resumen`)).data;

export const descargarFacturacionAjuste = (aplicacionId: number) =>
  descargarExcel(`/reportes/facturacion-ajuste/${aplicacionId}`, `facturacion_ajuste_${aplicacionId}.xlsx`);
