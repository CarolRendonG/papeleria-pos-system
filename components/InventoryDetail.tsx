import React, { useState, useEffect, useCallback } from 'react';
import { apiService } from '../services/apiService';
import { ICONS } from '../constants';

interface Product {
    id: string;
    name: string;
    base_unit: string;
    stock_min: number;
    category: string;
    stock_actual: number;
}

interface Presentation {
    id: string;
    presentation_name: string;
    price_sale: number;
    conversion_factor: number;
    barcode: string;
}

interface Movement {
    id: string;
    movement_type: string;
    qty_base: number;
    reference_id: string;
    reason: string;
    comment: string;
    created_at: string;
}

interface InventoryDetailProps {
    productId: string;
    onBack: () => void;
}

const InventoryDetail: React.FC<InventoryDetailProps> = ({ productId, onBack }) => {
    const [product, setProduct] = useState<Product | null>(null);
    const [presentations, setPresentations] = useState<Presentation[]>([]);
    const [movements, setMovements] = useState<Movement[]>([]);
    const [loading, setLoading] = useState(true);
    const [showAdjustModal, setShowAdjustModal] = useState(false);

    const fetchDetails = useCallback(async () => {
        try {
            setLoading(true);
            const data = await apiService.getInventoryDetail(productId);
            setProduct(data.product);
            setPresentations(data.presentations);
            setMovements(data.movements);
        } catch (error) {
            console.error(error);
            alert('Error al cargar el detalle del producto.');
        } finally {
            setLoading(false);
        }
    }, [productId]);

    useEffect(() => {
        fetchDetails();
    }, [fetchDetails]);

    if (loading) {
        return <div>Cargando detalle de inventario...</div>;
    }

    if (!product) {
        return <div>Producto no encontrado.</div>;
    }

    return (
        <div className="p-6 bg-gray-50 min-h-full">
            <button onClick={onBack} className="text-sm font-semibold text-indigo-600 hover:underline mb-4">
                &larr; Volver al inventario
            </button>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Left Column: Product Info & Presentations */}
                <div className="md:col-span-1 space-y-6">
                    <div className="bg-white p-6 rounded-lg shadow">
                        <h2 className="text-2xl font-bold mb-2">{product.name}</h2>
                        <p className="text-gray-600">Categoría: {product.category || 'N/A'}</p>
                        <p className="text-gray-600">Unidad Base: {product.base_unit}</p>
                        
                        <div className="mt-4 pt-4 border-t">
                            <p className="text-lg font-bold">Stock Actual: <span className="text-indigo-600 font-mono">{product.stock_actual}</span></p>
                            <p className="text-sm text-gray-500">Mínimo: {product.stock_min}</p>
                        </div>

                        <button onClick={() => setShowAdjustModal(true)} className="mt-4 w-full bg-blue-600 text-white font-bold py-2 px-4 rounded-lg hover:bg-blue-700">
                            {ICONS.ADJUST} Ajustar Inventario
                        </button>
                    </div>

                    <div className="bg-white p-6 rounded-lg shadow">
                        <h3 className="text-xl font-semibold mb-3">Presentaciones</h3>
                        <ul className="space-y-3">
                            {presentations.map(p => (
                                <li key={p.id} className="border-b pb-2">
                                    <p className="font-semibold">{p.presentation_name}</p>
                                    <p className="text-sm text-gray-500">Precio: ${p.price_sale} | Factor: {p.conversion_factor}</p>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>

                {/* Right Column: Kardex (Movements) */}
                <div className="md:col-span-2 bg-white p-6 rounded-lg shadow">
                    <h3 className="text-xl font-semibold mb-3">Historial de Movimientos (Kardex)</h3>
                    <div className="overflow-y-auto max-h-[600px]">
                        <table className="w-full text-sm">
                            <thead className="bg-gray-100 sticky top-0">
                                <tr>
                                    <th className="p-2 text-left">Fecha</th>
                                    <th className="p-2 text-left">Tipo</th>
                                    <th className="p-2 text-right">Cantidad</th>
                                    <th className="p-2 text-left">Motivo/Referencia</th>
                                </tr>
                            </thead>
                            <tbody>
                                {movements.map(m => (
                                    <tr key={m.id} className="border-b">
                                        <td className="p-2">{new Date(m.created_at).toLocaleString()}</td>
                                        <td className="p-2 font-semibold">{m.movement_type}</td>
                                        <td className="p-2 text-right font-mono">{m.qty_base}</td>
                                        <td className="p-2 text-gray-600">{m.reason || m.reference_id}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

import InventoryAdjustModal from './InventoryAdjustModal';

// ... (rest of the component)

            {showAdjustModal && (
                <InventoryAdjustModal
                    product={product}
                    onClose={() => setShowAdjustModal(false)}
                    onSuccess={() => {
                        setShowAdjustModal(false);
                        fetchDetails();
                    }}
                />
            )}
        </div>
    );
};

export default InventoryDetail;
