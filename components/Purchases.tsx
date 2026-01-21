import React, { useState, useEffect } from 'react';
import { apiService } from '../services/apiService';
import { Purchase, PurchaseLine } from '../types';
import PurchaseForm from './PurchaseForm';

interface PurchaseDetail extends Omit<Purchase, 'lines'> {
  lines: PurchaseLine[];
}

const Purchases: React.FC = () => {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [view, setView] = useState<'list' | 'new' | 'edit' | 'detail'>('list');
  const [selectedPurchaseId, setSelectedPurchaseId] = useState<string | null>(null);
  const [purchaseDetail, setPurchaseDetail] = useState<PurchaseDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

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

  const handleViewDetail = async (id: string) => {
    setSelectedPurchaseId(id);
    setLoadingDetail(true);
    setError(null);
    setPurchaseDetail(null);
    setView('detail');
    try {
      const detail = await apiService.getPurchaseById(id);
      console.log('Purchase detail loaded:', detail);
      setPurchaseDetail(detail);
    } catch (err: any) {
      console.error('Error loading purchase detail:', err);
      setError(err.message || 'Error al cargar los detalles');
    } finally {
      setLoadingDetail(false);
    }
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
              <li
                key={p.id}
                className="p-4 flex justify-between items-center hover:bg-gray-50 cursor-pointer"
                onClick={() => handleViewDetail(p.id)}
              >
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
                            {p.status === 'POSTED' ? 'Aplicada' : p.status === 'DRAFT' ? 'Borrador' : p.status}
                        </span>
                        {p.line_count && p.line_count > 0 && <p className="text-sm text-gray-500 mt-1">{p.line_count} producto(s)</p>}
                    </div>
                    {p.status === 'DRAFT' && (
                        <button
                          onClick={(e) => { e.stopPropagation(); handleEdit(p.id); }}
                          className="text-indigo-600 hover:text-indigo-900"
                        >
                          Editar
                        </button>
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

  const renderDetail = () => {
    if (loadingDetail) {
      return <p className="text-center py-8">Cargando detalles...</p>;
    }

    if (error) {
      return (
        <div className="text-center py-8">
          <p className="text-red-500 mb-4">{error}</p>
          <button onClick={handleCancel} className="text-indigo-600 hover:text-indigo-800">
            Volver al historial
          </button>
        </div>
      );
    }

    if (!purchaseDetail) {
      return (
        <div className="text-center py-8">
          <p className="text-red-500 mb-4">No se pudieron cargar los detalles</p>
          <button onClick={handleCancel} className="text-indigo-600 hover:text-indigo-800">
            Volver al historial
          </button>
        </div>
      );
    }

    const lines = purchaseDetail.lines || [];
    const total = lines.reduce((sum: number, line) => {
      const qty = Number(line.quantity) || 0;
      const cost = Number(line.cost_price) || 0;
      return sum + (qty * cost);
    }, 0);

    return (
      <div className="bg-white rounded-lg shadow-lg p-6 max-w-4xl mx-auto">
        <div className="flex justify-between items-start mb-6">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">Detalle de Compra</h2>
            <p className="text-gray-500 text-sm mt-1">ID: {purchaseDetail.id}</p>
          </div>
          <button
            onClick={handleCancel}
            className="text-gray-500 hover:text-gray-700"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Header Info */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6 p-4 bg-gray-50 rounded-lg">
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wide">Proveedor</p>
            <p className="font-semibold text-gray-800">{purchaseDetail.supplier_name || 'Sin proveedor'}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wide">Fecha de Compra</p>
            <p className="font-semibold text-gray-800">
              {new Date(purchaseDetail.purchase_date).toLocaleDateString('es-MX', {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
              })}
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wide">Referencia</p>
            <p className="font-semibold text-gray-800">{purchaseDetail.external_ref || 'N/A'}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wide">Estado</p>
            <span className={`inline-block px-3 py-1 text-sm font-semibold rounded-full ${
              purchaseDetail.status === 'POSTED' ? 'bg-green-100 text-green-800' :
              purchaseDetail.status === 'DRAFT' ? 'bg-yellow-100 text-yellow-800' :
              'bg-red-100 text-red-800'
            }`}>
              {purchaseDetail.status === 'POSTED' ? 'Aplicada al Inventario' : purchaseDetail.status === 'DRAFT' ? 'Borrador' : purchaseDetail.status}
            </span>
          </div>
        </div>

        {/* Comments */}
        {purchaseDetail.comments && (
          <div className="mb-6 p-4 bg-blue-50 rounded-lg">
            <p className="text-xs text-blue-600 uppercase tracking-wide mb-1">Comentarios</p>
            <p className="text-gray-700">{purchaseDetail.comments}</p>
          </div>
        )}

        {/* Products Table */}
        <div className="mb-6">
          <h3 className="text-lg font-semibold mb-3 text-gray-800">Productos ({lines.length})</h3>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-100">
                <tr>
                  <th className="p-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide">Producto</th>
                  <th className="p-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wide">Cantidad</th>
                  <th className="p-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wide">Costo Unitario</th>
                  <th className="p-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wide">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {lines.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-3 text-center text-gray-500">No hay productos en esta compra</td>
                  </tr>
                ) : (
                  lines.map((line, index) => {
                    const qty = Number(line.quantity) || 0;
                    const cost = Number(line.cost_price) || 0;
                    const productName = (line as any).product_name || '';
                    const presentationName = line.presentation_name_snapshot || '';
                    const displayName = productName
                      ? `${productName} - ${presentationName}`
                      : presentationName || 'Producto desconocido';
                    return (
                      <tr key={line.id || index} className="hover:bg-gray-50">
                        <td className="p-3 font-medium text-gray-800">{displayName}</td>
                        <td className="p-3 text-right font-mono">{qty}</td>
                        <td className="p-3 text-right font-mono">${cost.toFixed(2)}</td>
                        <td className="p-3 text-right font-mono font-semibold">${(qty * cost).toFixed(2)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot className="bg-gray-100">
                <tr>
                  <td colSpan={3} className="p-3 text-right font-bold text-gray-800 uppercase">Total</td>
                  <td className="p-3 text-right font-mono font-bold text-lg text-indigo-600">${total.toFixed(2)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Timestamps */}
        <div className="text-xs text-gray-400 border-t pt-4 flex justify-between">
          <span>Creada: {purchaseDetail.created_at ? new Date(purchaseDetail.created_at).toLocaleString('es-MX') : 'N/A'}</span>
          {purchaseDetail.posted_at && (
            <span>Aplicada: {new Date(purchaseDetail.posted_at).toLocaleString('es-MX')}</span>
          )}
        </div>

        {/* Actions */}
        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={handleCancel}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
          >
            Volver al Historial
          </button>
          {purchaseDetail.status === 'DRAFT' && (
            <button
              onClick={() => handleEdit(purchaseDetail.id)}
              className="px-4 py-2 text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
            >
              Editar Compra
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderContent = () => {
    switch (view) {
      case 'new':
      case 'edit':
        return renderForm();
      case 'detail':
        return renderDetail();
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
