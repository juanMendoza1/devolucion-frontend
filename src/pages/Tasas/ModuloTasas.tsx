import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { getTasas, createTasa, updateTasa, deleteTasa, type TasaInteres } from '../../api/tasas';
import { confirmar } from '../../utils/confirmar';
import { MESES, fmtTasa, mensajeError, periodo } from '../../utils/formato';

export default function ModuloTasas() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(0);
  const [size] = useState(10);
  
  // Estados para el Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [tasaEditando, setTasaEditando] = useState<TasaInteres | null>(null);
  
  // Estado del Formulario
  const [formData, setFormData] = useState<TasaInteres>({ mes: 1, ano: new Date().getFullYear(), tsi: 0 });

  const { data, isLoading } = useQuery({
    queryKey: ['tasas', page, size],
    queryFn: () => getTasas(page, size),
  });

  const mutationSave = useMutation({
    mutationFn: (tasa: TasaInteres) => tasaEditando ? updateTasa(tasaEditando.id!, tasa) : createTasa(tasa),
    onSuccess: () => {
      toast.success(tasaEditando ? 'Tasa actualizada.' : 'Tasa creada.');
      setIsModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['tasas'] });
    },
    onError: (error: any) => {
      toast.error(mensajeError(error, 'No se pudo guardar la tasa.'));
    }
  });

  const mutationDelete = useMutation({
    mutationFn: deleteTasa,
    onSuccess: () => {
      toast.success('Tasa eliminada.');
      queryClient.invalidateQueries({ queryKey: ['tasas'] });
    },
    onError: (e) => toast.error(mensajeError(e, 'No se pudo eliminar.'))
  });

  const abrirModal = (tasa?: TasaInteres) => {
    if (tasa) {
      setTasaEditando(tasa);
      setFormData(tasa);
    } else {
      setTasaEditando(null);
      setFormData({ mes: new Date().getMonth() + 1, ano: new Date().getFullYear(), tsi: 0 });
    }
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    mutationSave.mutate(formData);
  };

  const handleDelete = async (id: number) => {
    if (await confirmar({ titulo: '¿Eliminar esta tasa de interés?', textoConfirmar: 'Eliminar', peligroso: true })) {
      mutationDelete.mutate(id);
    }
  };

  return (
    <div className="max-w-5xl">
      <div className="page-header">
        <div>
          <h1 className="page-title">Tasas de interés</h1>
          <p className="page-subtitle">Tasa mensual (TSI) por periodo. Se guarda con todos los decimales digitados.</p>
        </div>
        <button onClick={() => abrirModal()} className="btn-primary">
          Nueva tasa
        </button>
      </div>

      {/* TABLA */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Periodo</th>
                <th className="text-right">TSI</th>
                <th className="text-right">Equivale a</th>
                <th className="text-right"></th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={4} className="empty-state"><span className="spinner mr-2" /> Cargando tasas...</td></tr>
              ) : data?.content?.length === 0 ? (
                <tr><td colSpan={4} className="empty-state">Sin tasas registradas.</td></tr>
              ) : (
                data?.content?.map((tasa: TasaInteres) => (
                  <tr key={tasa.id}>
                    <td className="font-semibold text-petroleo-900 tabular-nums">{periodo(tasa.mes, tasa.ano)}</td>
                    <td className="text-right font-mono text-petroleo-800 tabular-nums">{tasa.tsi}</td>
                    <td className="text-right tabular-nums text-slate-500">{fmtTasa(tasa.tsi)}</td>
                    <td className="text-right whitespace-nowrap space-x-4">
                      <button onClick={() => abrirModal(tasa)} className="btn-link text-xs">
                        Editar
                      </button>
                      <button onClick={() => handleDelete(tasa.id!)} className="btn-link text-xs text-red-600 hover:text-red-700">
                        Eliminar
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINACIÓN */}
        {data?.totalPages > 0 && (
          <div className="px-5 py-3 flex items-center justify-between border-t border-borde">
            <p className="text-sm text-slate-500 tabular-nums">Página {page + 1} de {data.totalPages}</p>
            <div className="flex gap-2">
              <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0} className="btn-secondary btn-sm">Anterior</button>
              <button onClick={() => setPage(p => (!data.last ? p + 1 : p))} disabled={data?.last} className="btn-secondary btn-sm">Siguiente</button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL FORMULARIO */}
      {isModalOpen && (
        <div className="modal-backdrop">
          <div className="modal max-w-sm">
            <div className="card-header bg-petroleo-50">
              <p className="card-title">{tasaEditando ? `Editar tasa ${periodo(tasaEditando.mes, tasaEditando.ano)}` : 'Nueva tasa'}</p>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label" htmlFor="tasa-mes">Mes</label>
                  <select 
                    id="tasa-mes"
                    value={formData.mes} 
                    onChange={e => setFormData({...formData, mes: Number(e.target.value)})}
                    className="input cursor-pointer"
                  >
                    {MESES.map((m, i) => (
                      <option key={m} value={i + 1}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="tasa-ano">Año</label>
                  <input 
                    id="tasa-ano"
                    type="number" 
                    value={formData.ano} 
                    onChange={e => setFormData({...formData, ano: Number(e.target.value)})}
                    className="input tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="tasa-tsi">TSI mensual (fracción, ej. 0.014445)</label>
                <input 
                  id="tasa-tsi"
                  type="number" 
                  step="any"
                  value={formData.tsi} 
                  onChange={e => setFormData({...formData, tsi: Number(e.target.value)})}
                  className="input font-mono tabular-nums"
                  required
                />
                <p className="mt-1 text-xs text-slate-500 tabular-nums">Equivale a {fmtTasa(formData.tsi)}</p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsModalOpen(false)} className="btn-secondary">Cancelar</button>
                <button type="submit" disabled={mutationSave.isPending} className="btn-primary">
                  {mutationSave.isPending && <span className="spinner" />} Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
