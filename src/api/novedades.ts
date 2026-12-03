import { api } from './axios';

export type TipoNovedad = 'SIN_TARIFA' | 'RETIRADO' | 'DXD';

export const TIPOS_NOVEDAD: Record<TipoNovedad, string> = {
  SIN_TARIFA: 'Sin tarifa',
  RETIRADO: 'Retirado',
  DXD: 'Desocupado (DXD)',
};

export interface ResumenNovedadesLiquidacion {
  id: number;
  nombre_devolucion: string;
  tipos: { tipo: TipoNovedad; usuarios: number; con_interes: number; finalizados: number }[];
  tarifas: { job_id: string; nombre_tarifa: string }[];
}

export interface Finalizacion {
  id: number;
  mes: number;
  anio: number;
  usuario: string;
  fecha: string;
  observacion: string | null;
}

export interface Novedad {
  id: number;
  tipo: TipoNovedad;
  jobId: string;
  tarifa: string;
  codigoDataease: string;
  factura: string;
  mesBase: number;
  anioBase: number;
  estrato: string;
  tipoProductor: string | null;
  porcentaje: number | null;
  motivo: string;
  mesNovedad: number | null;
  anioNovedad: number | null;
  capital: number | null;
  empezoAPagar: boolean | null;
  intereses: number | null;
  ultimoPeriodo?: { mes: number; ano: number };
  finalizacion?: Finalizacion;
}

export interface PaginaNovedades {
  content: Novedad[];
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
}

export const getResumenNovedadesLiquidacion = async (maestroId: number): Promise<ResumenNovedadesLiquidacion> =>
  (await api.get(`/novedades/${maestroId}/resumen`)).data;

export const getNovedades = async (
  maestroId: number,
  filtros: { tipo?: string; jobId?: string; codigo?: string; page: number; size: number }
): Promise<PaginaNovedades> => {
  const params = Object.fromEntries(Object.entries(filtros).filter(([, v]) => v !== '' && v !== undefined));
  return (await api.get(`/novedades/${maestroId}`, { params })).data;
};

export const finalizarRetirado = async (
  maestroId: number,
  data: { jobId: string; codigoDataease: string; mes: number; anio: number; observacion?: string }
) => (await api.post(`/novedades/${maestroId}/finalizaciones`, data)).data;

export const revertirFinalizacion = async (id: number) => (await api.delete(`/novedades/finalizaciones/${id}`)).data;
