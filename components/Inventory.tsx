import React, { useState, useEffect } from 'react';
import { apiService } from '../services/apiService';
import { ICONS } from '../constants';
import InventoryDetail from './InventoryDetail';

interface InventoryProduct {
    id: string;
    name: string;
    stock_actual: number;
    stock_min: number;
    category: string;
    status: 'OK' | 'Bajo stock' | 'Sin stock';
}

const Inventory: React.FC = () => {
    const [products, setProducts] = useState<InventoryProduct[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedProduct, setSelectedProduct] = useState<InventoryProduct | null>(null);

    useEffect(() => {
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
        fetchInventory();
    }, []);

    const filteredProducts = products.filter(p =>
        p.name.toLowerCase().includes(searchTerm.toLowerCase())
    );

    if (loading) {
        return <div>Cargando inventario...</div>;
    }
    
    if (selectedProduct) {
        return <InventoryDetail productId={selectedProduct.id} onBack={() => setSelectedProduct(null)} />;
    }

    return (
        <div className="p-6 bg-gray-50 min-h-full">
            <h1 className="text-2xl font-bold mb-4">Inventario General</h1>

            <div className="bg-white p-4 rounded-lg shadow mb-6">
                <input
                    type="text"
                    placeholder="Buscar producto por nombre..."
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
        </div>
    );
};

export default Inventory;