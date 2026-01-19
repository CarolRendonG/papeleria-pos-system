import React, { useState, useEffect } from 'react';
import { apiService } from '../services/apiService';
import { Purchase } from '../types';
import PurchaseForm from './PurchaseForm';

const Purchases: React.FC = () => {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [view, setView] = useState<'list' | 'new' | 'edit'>('list');
  const [selectedPurchaseId, setSelectedPurchaseId] = useState<string | null>(null);

  useEffect(() => {
    if (view === 'list') {
      fetchPurchases();
    }
  }, [view]);

  const fetchPurchases = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await apiService.getPurchases();
      setPurchases(data);
    } catch (err: any) {
      setError(err.message || 'Error al cargar las compras');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEdit = (id: string) => {
    setSelectedPurchaseId(id);
    setView('edit');
  };

  const handleSave = (savedPurchase: Purchase) => {
    console.log('Saved purchase:', savedPurchase);
    setView('list');
    setSelectedPurchaseId(null);
  };
  
  const handleCancel = () => {
    setView('list');
    setSelectedPurchaseId(null);
  }

  const renderList = () => (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-semibold">Historial de Compras</h2>
        <button 
          onClick={() => setView('new')}
          className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700"
        >
          Registrar Nueva Compra
        </button>
      </div>
      {isLoading && <p>Cargando...</p>}
      {error && <p className="text-red-500">{error}</p>}
      {!isLoading && !error && (
        <div className="bg-white rounded-lg shadow">
          <ul className="divide-y divide-gray-200">
            {purchases.map(p => (
              <li key={p.id} className="p-4 flex justify-between items-center hover:bg-gray-50">
                <div>
                  <p className="font-semibold">{p.supplier_name || 'Sin Proveedor'}</p>
                  <p className="text-sm text-gray-600">
                    {new Date(p.purchase_date).toLocaleDateString()} - Ref: {p.external_ref || 'N/A'}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                    <div className="text-right">
                        <span className={`px-2 py-1 text-xs font-semibold rounded-full ${
                            p.status === 'POSTED' ? 'bg-green-100 text-green-800' :
                            p.status === 'DRAFT' ? 'bg-yellow-100 text-yellow-800' :
                            'bg-red-100 text-red-800'
                        }`}>
                            {p.status}
                        </span>
                        {p.line_count && p.line_count > 0 && <p className="text-sm text-gray-500 mt-1">{p.line_count} producto(s)</p>}
                    </div>
                    {p.status === 'DRAFT' && (
                        <button onClick={() => handleEdit(p.id)} className="text-indigo-600 hover:text-indigo-900">Editar</button>
                    )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
  
  const renderForm = () => (
      <PurchaseForm
        purchaseId={selectedPurchaseId || undefined}
        onSave={handleSave}
        onCancel={handleCancel}
      />
  );

  const renderContent = () => {
    switch (view) {
      case 'new':
      case 'edit':
        return renderForm();
      case 'list':
      default:
        return renderList();
    }
  };

  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold mb-6">Módulo de Compras</h1>
      {renderContent()}
    </div>
  );
};

export default Purchases;
