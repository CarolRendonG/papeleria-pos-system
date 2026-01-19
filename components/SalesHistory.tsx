import React, { useState, useEffect, useCallback } from 'react';
import { apiService } from '../services/apiService';
import { useDebounce } from '../hooks/useDebounce';
import { printTicket } from './Receipt';
import { printReceipt as printA4Receipt } from '../services/printingService';

// --- Types for this module ---
interface Sale {
  id: string;
  folio: string;
  created_at: string;
  total: number;
  payment_method: string;
  status: string;
  customer_name?: string;
}

interface Pagination {
  totalRecords: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface SaleDetail extends Sale {
    items: {
        description_snapshot: string;
        qty: number;
        unit_price: string;
        subtotal: string;
    }[];
    payment: {
        amount: string;
    };
}


const translate = (value: string, type: 'payment' | 'status') => {
    if (type === 'payment') {
        switch (value) {
            case 'CASH': return 'Efectivo';
            case 'CARD': return 'Tarjeta';
            case 'TRANSFER': return 'Transferencia';
            case 'CREDIT': return 'Crédito';
            default: return value;
        }
    }
    if (type === 'status') {
        switch (value) {
            case 'PAID': return 'Pagado';
            case 'CREDIT': return 'Crédito';
            default: return value;
        }
    }
    return value;
};

// --- Sale Detail Modal ---
const SaleDetailModal: React.FC<{ saleId: string, onClose: () => void }> = ({ saleId, onClose }) => {
    const [saleDetail, setSaleDetail] = useState<SaleDetail | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        apiService.getReceipt(saleId).then(data => {
            setSaleDetail(data);
        }).catch(err => {
            console.error(err);
            alert("Error al cargar el detalle de la venta.");
        }).finally(() => setLoading(false));
    }, [saleId]);

    if (loading) {
        return <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center"><div className="bg-white p-8 rounded-lg">Cargando detalle...</div></div>;
    }

    if (!saleDetail) {
        return <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center"><div className="bg-white p-8 rounded-lg">No se encontró la venta.</div></div>;
    }
    
    return (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
            <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
                <header className="p-4 border-b">
                    <h2 className="text-xl font-bold">Detalle de Venta - Folio: {saleDetail.sale.folio}</h2>
                </header>
                <main className="p-6 overflow-y-auto">
                    {/* Sale Info */}
                    <div className="grid grid-cols-3 gap-4 mb-4 text-sm">
                        <div><strong>Fecha:</strong> {new Date(saleDetail.sale.created_at).toLocaleString()}</div>
                        <div><strong>Total:</strong> <span className="font-bold">${parseFloat(saleDetail.sale.total).toFixed(2)}</span></div>
                        <div><strong>Método de Pago:</strong> {saleDetail.sale.payment_method}</div>
                    </div>
                    {/* Items */}
                    <table className="w-full text-left">
                        <thead className="bg-gray-100 text-sm">
                            <tr>
                                <th className="p-2">Cant.</th>
                                <th className="p-2">Descripción</th>
                                <th className="p-2 text-right">P. Unit.</th>
                                <th className="p-2 text-right">Subtotal</th>
                            </tr>
                        </thead>
                        <tbody>
                            {saleDetail.items.map((item, index) => (
                                <tr key={index} className="border-b">
                                    <td className="p-2">{item.qty}</td>
                                    <td className="p-2">{item.description_snapshot}</td>
                                    <td className="p-2 text-right">${parseFloat(item.unit_price).toFixed(2)}</td>
                                    <td className="p-2 text-right font-semibold">${parseFloat(item.subtotal).toFixed(2)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </main>
                <footer className="p-4 border-t bg-gray-50 flex justify-end gap-4">
                    <button onClick={() => printA4Receipt(saleId, 'a4')} className="bg-blue-600 text-white font-bold py-2 px-4 rounded-lg">Imprimir Nota A4</button>
                    <button onClick={() => printTicket(saleId)} className="bg-gray-700 text-white font-bold py-2 px-4 rounded-lg">Imprimir Ticket</button>
                    <button onClick={onClose} className="bg-gray-200 font-bold py-2 px-4 rounded-lg">Cerrar</button>
                </footer>
            </div>
        </div>
    );
};


// --- Main History Component ---
const SalesHistory: React.FC = () => {
    const [sales, setSales] = useState<Sale[]>([]);
    const [pagination, setPagination] = useState<Pagination | null>(null);
    const [filters, setFilters] = useState({
        page: 1,
        limit: 15,
        startDate: '',
        endDate: '',
        folio: '',
        customerName: '',
        // Add other filters as needed
    });
    const [loading, setLoading] = useState(true);
    const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);

    const debouncedFilters = useDebounce(filters, 500);

    const fetchHistory = useCallback(async () => {
        setLoading(true);
        try {
            const response = await apiService.getSalesHistory(debouncedFilters);
            setSales(response.data);
            setPagination(response.pagination);
        } catch (error) {
            console.error(error);
            alert("Error al cargar el historial de ventas.");
        } finally {
            setLoading(false);
        }
    }, [debouncedFilters]);

    useEffect(() => {
        fetchHistory();
    }, [fetchHistory]);

    const handleFilterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setFilters(prev => ({ ...prev, [name]: value, page: 1 }));
    };

    const handlePageChange = (newPage: number) => {
        setFilters(prev => ({ ...prev, page: newPage }));
    };
    
    return (
        <div className="p-6 bg-gray-50 min-h-full">
            <h1 className="text-2xl font-bold mb-4">Historial de Ventas</h1>

            {/* Filters */}
            <div className="bg-white p-4 rounded-lg shadow mb-6 grid grid-cols-1 md:grid-cols-4 gap-4">
                <input type="text" name="folio" value={filters.folio} onChange={handleFilterChange} placeholder="Buscar por Folio..." className="p-2 border rounded-md" />
                <input type="text" name="customerName" value={filters.customerName} onChange={handleFilterChange} placeholder="Buscar por Cliente..." className="p-2 border rounded-md" />
                <input type="date" name="startDate" value={filters.startDate} onChange={handleFilterChange} className="p-2 border rounded-md" />
                <input type="date" name="endDate" value={filters.endDate} onChange={handleFilterChange} className="p-2 border rounded-md" />
                {/* Add more filter inputs here */}
            </div>

            {/* Sales Table */}
            <div className="bg-white shadow-lg rounded-lg overflow-x-auto">
                <table className="w-full">
                    <thead className="bg-gray-100">
                        <tr>
                            <th className="p-3 text-left">Folio</th>
                            <th className="p-3 text-left">Fecha</th>
                            <th className="p-3 text-left">Cliente</th>
                            <th className="p-3 text-right">Total</th>
                            <th className="p-3 text-center">Método Pago</th>
                            <th className="p-3 text-center">Estado</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={6} className="text-center p-8">Cargando...</td></tr>
                        ) : sales.map(sale => (
                            <tr key={sale.id} onClick={() => setSelectedSaleId(sale.id)} className="border-b hover:bg-indigo-50 cursor-pointer">
                                <td className="p-3 font-mono">{sale.folio}</td>
                                <td className="p-3">{new Date(sale.created_at).toLocaleString()}</td>
                                <td className="p-3">{sale.customer_name || 'N/A'}</td>
                                <td className="p-3 text-right font-bold">${parseFloat(sale.total.toString()).toFixed(2)}</td>
                                <td className="p-3 text-center">{translate(sale.payment_method, 'payment')}</td>
                                <td className="p-3 text-center">
                                    <span className={`px-2 py-1 text-xs font-semibold rounded-full ${
                                        sale.status === 'PAID' ? 'bg-green-100 text-green-800' :
                                        sale.status === 'CREDIT' ? 'bg-yellow-100 text-yellow-800' :
                                        'bg-gray-100 text-gray-800'
                                    }`}>{translate(sale.status, 'status')}</span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* Pagination */}
            {pagination && pagination.totalPages > 1 && (
                <div className="flex justify-between items-center mt-4">
                    <span className="text-sm text-gray-600">Página {pagination.page} de {pagination.totalPages}</span>
                    <div className="flex gap-2">
                        <button onClick={() => handlePageChange(pagination.page - 1)} disabled={pagination.page <= 1} className="px-4 py-2 bg-white border rounded-md disabled:opacity-50">Anterior</button>
                        <button onClick={() => handlePageChange(pagination.page + 1)} disabled={pagination.page >= pagination.totalPages} className="px-4 py-2 bg-white border rounded-md disabled:opacity-50">Siguiente</button>
                    </div>
                </div>
            )}
            
            {/* Detail Modal */}
            {selectedSaleId && <SaleDetailModal saleId={selectedSaleId} onClose={() => setSelectedSaleId(null)} />}
        </div>
    );
};

export default SalesHistory;
