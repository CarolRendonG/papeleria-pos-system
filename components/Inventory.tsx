import React, { useState, useEffect } from 'react';
import { apiService } from '../services/apiService';
import { ICONS } from '../constants';
import InventoryDetail from './InventoryDetail';
import AddProductModal from './AddProductModal';

interface InventoryProduct {
    id: string;
    name: string;
    stock_actual: number;
    stock_min: number;
    category: string;
    status: 'OK' | 'Bajo stock' | 'Sin stock';
    barcodes: string[];
}

const Inventory: React.FC = () => {
    const [products, setProducts] = useState<InventoryProduct[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedProduct, setSelectedProduct] = useState<InventoryProduct | null>(null);
    const [showAddModal, setShowAddModal] = useState(false);

    const fetchInventory = async () => {
        try {
            setLoading(true);
            const data = await apiService.getInventory();
            setProducts(data);
        } catch (error) {
            console.error(error);
            alert('Error al cargar el inventario.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchInventory();
    }, []);

    const filteredProducts = products.filter(p => {
        const term = searchTerm.toLowerCase().trim();
        if (!term) return true;
        // Search by name
        if (p.name.toLowerCase().includes(term)) return true;
        // Search by barcode (exact or partial match)
        if (p.barcodes && p.barcodes.some(bc => bc.toLowerCase().includes(term))) return true;
        return false;
    });

    if (loading) {
        return <div>Cargando inventario...</div>;
    }
    
    if (selectedProduct) {
        return <InventoryDetail productId={selectedProduct.id} onBack={() => setSelectedProduct(null)} />;
    }

    return (
        <div className="p-6 bg-gray-50 min-h-full">
            <div className="flex justify-between items-center mb-4">
                <h1 className="text-2xl font-bold">Inventario General</h1>
                <button
                    onClick={() => setShowAddModal(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors shadow-lg"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                    </svg>
                    Agregar Producto
                </button>
            </div>

            <div className="bg-white p-4 rounded-lg shadow mb-6">
                <input
                    type="text"
                    placeholder="Buscar por nombre o código de barras..."
                    className="w-full p-2 border rounded-md"
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                />
            </div>

            <div className="bg-white shadow-lg rounded-lg overflow-x-auto">
                <table className="w-full">
                    <thead className="bg-gray-100">
                        <tr>
                            <th className="p-3 text-left">Producto</th>
                            <th className="p-3 text-left">Categoría</th>
                            <th className="p-3 text-right">Stock Actual (U. Base)</th>
                            <th className="p-3 text-right">Stock Mínimo</th>
                            <th className="p-3 text-center">Estado</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredProducts.map(product => (
                            <tr key={product.id} onClick={() => setSelectedProduct(product)} className="border-b hover:bg-indigo-50 cursor-pointer">
                                <td className="p-3 font-semibold">{product.name}</td>
                                <td className="p-3 text-gray-600">{product.category || 'N/A'}</td>
                                <td className="p-3 text-right font-mono">{product.stock_actual}</td>
                                <td className="p-3 text-right font-mono">{product.stock_min}</td>
                                <td className="p-3 text-center">
                                    <span className={`px-2 py-1 text-xs font-semibold rounded-full ${
                                        product.status === 'OK' ? 'bg-green-100 text-green-800' :
                                        product.status === 'Bajo stock' ? 'bg-yellow-100 text-yellow-800' :
                                        'bg-red-100 text-red-800'
                                    }`}>
                                        {product.status}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <AddProductModal
                isOpen={showAddModal}
                onClose={() => setShowAddModal(false)}
                onProductCreated={() => {
                    fetchInventory();
                    setShowAddModal(false);
                }}
            />
        </div>
    );
};

export default Inventory;