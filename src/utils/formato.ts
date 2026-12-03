/** Formatos comunes. Los valores se muestran con todos sus decimales (sin redondear). */

export const fmtValor = (v: number | string | null | undefined) => {
  if (v === null || v === undefined || v === '') return '-';
  const n = Number(v);
  if (isNaN(n)) return '-';
  const texto = Math.abs(n).toLocaleString('es-CO', { maximumFractionDigits: 10 });
  return n < 0 ? `-$${texto}` : `$${texto}`;
};

export const fmtNumero = (v: number | string | null | undefined) =>
  v === null || v === undefined ? '-' : Number(v).toLocaleString('es-CO');

/** Porcentaje ya expresado en 0-100. */
export const fmtPct = (v: number | string | null | undefined, decimales = 4) =>
  v === null || v === undefined ? '-' : `${Number(v).toLocaleString('es-CO', { maximumFractionDigits: decimales })} %`;

/** Tasa como fracción (0.0135) mostrada en porcentaje. */
export const fmtTasa = (v: number | string | null | undefined) =>
  v === null || v === undefined || v === '' ? '-' : `${(Number(v) * 100).toLocaleString('es-CO', { maximumFractionDigits: 8 })} %`;

export const periodo = (mes?: number | null, anio?: number | null) =>
  mes && anio ? `${String(mes).padStart(2, '0')}/${anio}` : '-';

export const fmtFecha = (v: string | null | undefined) => {
  if (!v) return '-';
  const f = new Date(v);
  return isNaN(f.getTime())
    ? '-'
    : new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(f);
};

export const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

/** Mensaje de error del backend ({ error }) o el texto por defecto. */
export const mensajeError = (e: any, porDefecto: string) => e?.response?.data?.error || porDefecto;
