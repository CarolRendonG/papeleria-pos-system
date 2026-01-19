import React, { useState, useEffect } from 'react';
import { ParkedSaleSummary, CartSnapshot, CartItem } from '../types';
import { apiService } from '../services/apiService';
import { ICONS } from '../constants';

interface ParkedSalesProps {
  onRestore: (cart: CartItem[]) => void;
  refreshTrigger: number;
}

const ParkedSales: React.FC<ParkedSalesProps> = ({ onRestore, refreshTrigger }) => {
  const [parkedSales, setParkedSales] = useState<ParkedSaleSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchParkedSales = async () => {
    setIsLoading(true);
    try {
      const sales = await apiService.getParkedSales();
      setParkedSales(sales);
    } catch (error) {
      console.error("Failed to fetch parked sales", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchParkedSales();
  }, [refreshTrigger]);

  const handleRestore = async (id: string) => {
    if (window.confirm("Restaurar esta venta reemplazará el carrito actual. ¿Continuar?")) {
        try {
          const cartSnapshot = await apiService.getParkedSale(id);
          // The onRestore prop expects CartItem[], but getParkedSale returns CartSnapshot
          // which has { items: CartItem[] }.
          onRestore(cartSnapshot.items);
          await apiService.deleteParkedSale(id);
          fetchParkedSales();
        } catch (error) {
          console.error("Failed to restore sale", error);
          alert("No se pudo restaurar la venta.");
        }
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm("¿Está seguro de que desea eliminar esta venta en espera?")) {
      try {
        await apiService.deleteParkedSale(id);
        fetchParkedSales();
      } catch (error) {
        console.error("Failed to delete sale", error);
        alert("No se pudo eliminar la venta.");
      }
    }
  };

  if (isLoading) {
    return <div className="text-center p-4">Cargando ventas en espera...</div>;
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border p-4 mt-4">
      <h3 className="text-lg font-bold text-gray-700 mb-3 flex items-center gap-2">
        <ICONS.Park />
        Ventas Pausadas
      </h3>
      {parkedSales.length === 0 ? (
        <p className="text-sm text-gray-500 text-center py-4">No hay ventas en espera.</p>
      ) : (
        <ul className="space-y-2 max-h-48 overflow-y-auto">
          {parkedSales.map((sale) => (
            <li key={sale.id} className="p-2 border rounded-lg flex justify-between items-center bg-gray-50 hover:bg-gray-100 transition-colors">
              <div>
                <p className="font-semibold">{sale.label || 'Venta sin etiqueta'}</p>
                <p className="text-xs text-gray-500">
                  {new Date(sale.created_at).toLocaleString()}
                </p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => handleRestore(sale.id)} title="Restaurar" className="p-2 bg-blue-500 text-white rounded-md hover:bg-blue-600">
                  <ICONS.Restore />
                </button>
                <button onClick={() => handleDelete(sale.id)} title="Eliminar" className="p-2 bg-red-500 text-white rounded-md hover:bg-red-600">
                  <ICONS.Delete />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default ParkedSales;
