import { useState } from 'react';
import GridTarifas from './components/GridTarifas';
import DetalleTarifa from './components/DetalleTarifa';
import TablaAuditoria from './components/TablaAuditoria';

export default function ModuloTarifas() {
  const [activeTab, setActiveTab] = useState<'gestion' | 'auditoria'>('gestion');
  const [tarifaSeleccionada, setTarifaSeleccionada] = useState<{jobId: string, mes: number, anio: number} | null>(null);

  return (
    <div className="max-w-7xl">
      <div className="page-header">
        <div>
          <h1 className="page-title">Gestión de tarifas</h1>
          <p className="page-subtitle">Tarifas importadas y su asignación a las asociaciones de aprovechadores.</p>
        </div>

        {/* PESTAÑAS */}
        <div className="segmented">
          <button
            onClick={() => setActiveTab('gestion')}
            className={`segmented-item ${activeTab === 'gestion' ? 'segmented-item-active' : ''}`}
          >
            Asignaciones
          </button>
          <button
            onClick={() => {
              setActiveTab('auditoria');
              setTarifaSeleccionada(null); 
            }}
            className={`segmented-item ${activeTab === 'auditoria' ? 'segmented-item-active' : ''}`}
          >
            Histórico
          </button>
        </div>
      </div>

      {/* CONTENEDOR DE LAS VISTAS */}
      {activeTab === 'gestion' && (
        <>
          {tarifaSeleccionada ? (
            <DetalleTarifa 
              tarifa={tarifaSeleccionada} 
              onVolver={() => setTarifaSeleccionada(null)} 
            />
          ) : (
            <GridTarifas 
              onSelectTarifa={(tarifaData) => setTarifaSeleccionada(tarifaData)} 
            />
          )}
        </>
      )}

      {activeTab === 'auditoria' && <TablaAuditoria />}
    </div>
  );
}
