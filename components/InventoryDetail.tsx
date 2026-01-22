import React, { useState, useEffect, useCallback } from 'react';
import { apiService } from '../services/apiService';
import { ICONS } from '../constants';

interface Product {
    id: string;
    name: string;
    base_unit: string;
    stock_min: number;
    cost_price: number;
    location: string;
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

interface PriceTier {
    id: string;
    min_qty_base: number;
    price_sale: number;
    priority: number;
    is_active: boolean;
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
    const [priceTiers, setPriceTiers] = useState<PriceTier[]>([]);
    const [movements, setMovements] = useState<Movement[]>([]);
    const [loading, setLoading] = useState(true);

    // Edit mode states
    const [isEditing, setIsEditing] = useState(false);
    const [editName, setEditName] = useState('');
    const [editStockMin, setEditStockMin] = useState('');
    const [editStockActual, setEditStockActual] = useState('');
    const [editCostPrice, setEditCostPrice] = useState('');
    const [editLocation, setEditLocation] = useState('');

    // Presentation types for adding new presentations
    const [presentationTypes, setPresentationTypes] = useState<{ id: string; name: string; default_factor: number }[]>([]);
    const [showAddPresentation, setShowAddPresentation] = useState(false);
    const [newPresName, setNewPresName] = useState('');
    const [newPresPrice, setNewPresPrice] = useState('');
    const [newPresFactor, setNewPresFactor] = useState('1');
    const [newPresBarcode, setNewPresBarcode] = useState('');

    // Price tier form
    const [showAddTier, setShowAddTier] = useState(false);
    const [newTierQty, setNewTierQty] = useState('');
    const [newTierPrice, setNewTierPrice] = useState('');

    // Saving state
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchDetails = useCallback(async () => {
        try {
            setLoading(true);
            const [detailData, tiersData, typesData] = await Promise.all([
                apiService.getInventoryDetail(productId),
                apiService.getPriceTiers(productId),
                apiService.getPresentationTypes()
            ]);
            setProduct(detailData.product);
            setPresentations(detailData.presentations);
            setMovements(detailData.movements);
            setPriceTiers(tiersData);
            setPresentationTypes(typesData);

            // Initialize edit values
            setEditName(detailData.product.name);
            setEditStockMin(detailData.product.stock_min?.toString() || '0');
            setEditStockActual(detailData.product.stock_actual?.toString() || '0');
            setEditCostPrice(detailData.product.cost_price?.toString() || '0');
            setEditLocation(detailData.product.location || '');
        } catch (error) {
            console.error(error);
            setError('Error al cargar el detalle del producto.');
        } finally {
            setLoading(false);
        }
    }, [productId]);

    useEffect(() => {
        fetchDetails();
    }, [fetchDetails]);

    const handleSaveProduct = async () => {
        if (!product) return;
        setSaving(true);
        setError(null);

        try {
            // Update product basic info (including cost_price and location)
            await apiService.updateProduct(productId, {
                name: editName,
                stock_min: parseFloat(editStockMin) || 0,
                cost_price: parseFloat(editCostPrice) || 0,
                location: editLocation || null
            });

            // Update stock if changed
            const newStock = parseFloat(editStockActual);
            if (newStock !== product.stock_actual) {
                await apiService.updateProductStock(productId, newStock, 'Ajuste manual desde inventario');
            }

            await fetchDetails();
            setIsEditing(false);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    };

    const handleUpdatePresentation = async (pres: Presentation, field: string, value: any) => {
        try {
            await apiService.updatePresentation(pres.id, { [field]: value });
            await fetchDetails();
        } catch (err: any) {
            setError(err.message);
        }
    };

    const handleAddPresentation = async () => {
        if (!newPresName) return;
        setSaving(true);
        try {
            await apiService.createPresentation(productId, {
                presentation_name: newPresName,
                price_sale: parseFloat(newPresPrice) || 0,
                conversion_factor: parseInt(newPresFactor) || 1,
                barcode: newPresBarcode || undefined
            });
            setShowAddPresentation(false);
            setNewPresName('');
            setNewPresPrice('');
            setNewPresFactor('1');
            setNewPresBarcode('');
            await fetchDetails();
        } catch (err: any) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    };

    const handleDeletePresentation = async (presId: string) => {
        if (!confirm('¿Eliminar esta presentación?')) return;
        try {
            await apiService.deletePresentation(presId);
            await fetchDetails();
        } catch (err: any) {
            setError(err.message);
        }
    };

    const handleAddPriceTier = async () => {
        if (!newTierQty || !newTierPrice) return;
        setSaving(true);
        try {
            await apiService.createPriceTier(productId, {
                min_qty_base: parseFloat(newTierQty),
                price_sale: parseFloat(newTierPrice)
            });
            setShowAddTier(false);
            setNewTierQty('');
            setNewTierPrice('');
            await fetchDetails();
        } catch (err: any) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    };

    const handleDeletePriceTier = async (tierId: string) => {
        if (!confirm('¿Eliminar este nivel de precio?')) return;
        try {
            await apiService.deletePriceTier(tierId);
            await fetchDetails();
        } catch (err: any) {
            setError(err.message);
        }
    };

    if (loading) {
        return <div className="p-6">Cargando detalle de inventario...</div>;
    }

    if (!product) {
        return <div className="p-6">Producto no encontrado.</div>;
    }

    return (
        <div className="p-6 bg-gray-50 min-h-full">
            <button onClick={onBack} className="text-sm font-semibold text-indigo-600 hover:underline mb-4">
                &larr; Volver al inventario
            </button>

            {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-4">
                    {error}
                    <button onClick={() => setError(null)} className="float-right font-bold">&times;</button>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left Column: Product Info & Presentations */}
                <div className="lg:col-span-1 space-y-6">
                    {/* Product Basic Info */}
                    <div className="bg-white p-6 rounded-lg shadow">
                        <div className="flex justify-between items-start mb-4">
                            <h2 className="text-xl font-bold">Información del Producto</h2>
                            {!isEditing ? (
                                <button
                                    onClick={() => setIsEditing(true)}
                                    className="text-indigo-600 hover:text-indigo-800 text-sm font-semibold"
                                >
                                    Editar
                                </button>
                            ) : (
                                <div className="flex gap-2">
                                    <button
                                        onClick={handleSaveProduct}
                                        disabled={saving}
                                        className="bg-green-600 text-white px-3 py-1 rounded text-sm font-semibold hover:bg-green-700"
                                    >
                                        {saving ? 'Guardando...' : 'Guardar'}
                                    </button>
                                    <button
                                        onClick={() => {
                                            setIsEditing(false);
                                            setEditName(product.name);
                                            setEditStockMin(product.stock_min?.toString() || '0');
                                            setEditStockActual(product.stock_actual?.toString() || '0');
                                            setEditCostPrice(product.cost_price?.toString() || '0');
                                            setEditLocation(product.location || '');
                                        }}
                                        className="bg-gray-300 text-gray-700 px-3 py-1 rounded text-sm font-semibold hover:bg-gray-400"
                                    >
                                        Cancelar
                                    </button>
                                </div>
                            )}
                        </div>

                        {isEditing ? (
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
                                    <input
                                        type="text"
                                        value={editName}
                                        onChange={e => setEditName(e.target.value)}
                                        className="w-full p-2 border rounded-lg"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Stock Actual</label>
                                        <input
                                            type="number"
                                            value={editStockActual}
                                            onChange={e => setEditStockActual(e.target.value)}
                                            className="w-full p-2 border rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Stock Mínimo</label>
                                        <input
                                            type="number"
                                            value={editStockMin}
                                            onChange={e => setEditStockMin(e.target.value)}
                                            className="w-full p-2 border rounded-lg"
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Costo Proveedor (por unidad base)</label>
                                        <input
                                            type="number"
                                            value={editCostPrice}
                                            onChange={e => setEditCostPrice(e.target.value)}
                                            className="w-full p-2 border rounded-lg"
                                            step="0.01"
                                            min="0"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Ubicación en Tienda</label>
                                        <input
                                            type="text"
                                            value={editLocation}
                                            onChange={e => setEditLocation(e.target.value)}
                                            className="w-full p-2 border rounded-lg"
                                            placeholder="Ej: Pasillo 3, Estante B"
                                        />
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <>
                                <h3 className="text-2xl font-bold text-gray-800 mb-2">{product.name}</h3>
                                <p className="text-gray-600">Categoría: {product.category || 'N/A'}</p>
                                <p className="text-gray-600">Unidad Base: {product.base_unit}</p>
                                {product.location && (
                                    <p className="text-gray-600 flex items-center gap-1">
                                        <span className="text-indigo-600">📍</span> Ubicación: <span className="font-medium">{product.location}</span>
                                    </p>
                                )}
                                <div className="mt-4 pt-4 border-t">
                                    <p className="text-lg font-bold">
                                        Stock Actual: <span className="text-indigo-600 font-mono">{product.stock_actual}</span>
                                    </p>
                                    <p className="text-sm text-gray-500">Mínimo para alerta: {product.stock_min}</p>
                                    {(product.cost_price || 0) > 0 && (
                                        <p className="text-sm text-green-700 mt-2">
                                            Costo Proveedor: <span className="font-mono font-semibold">${Number(product.cost_price).toFixed(2)}</span> / unidad base
                                        </p>
                                    )}
                                </div>
                            </>
                        )}
                    </div>

                    {/* Presentations */}
                    <div className="bg-white p-6 rounded-lg shadow">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-xl font-semibold">Presentaciones</h3>
                            <button
                                onClick={() => setShowAddPresentation(true)}
                                className="text-indigo-600 hover:text-indigo-800 text-sm font-semibold"
                            >
                                + Agregar
                            </button>
                        </div>

                        {showAddPresentation && (
                            <div className="bg-gray-50 p-4 rounded-lg mb-4 space-y-3">
                                <div className="flex flex-wrap gap-2 mb-2">
                                    {presentationTypes.map(type => (
                                        <button
                                            key={type.id}
                                            type="button"
                                            onClick={() => {
                                                setNewPresName(type.name);
                                                setNewPresFactor(type.default_factor.toString());
                                            }}
                                            className={`px-3 py-1 text-sm rounded border ${newPresName === type.name ? 'bg-indigo-100 border-indigo-300' : 'bg-white'}`}
                                        >
                                            {type.name}
                                        </button>
                                    ))}
                                </div>
                                <input
                                    type="text"
                                    value={newPresName}
                                    onChange={e => setNewPresName(e.target.value)}
                                    placeholder="Nombre presentación"
                                    className="w-full p-2 border rounded text-sm"
                                />
                                <div className="grid grid-cols-3 gap-2">
                                    <input
                                        type="number"
                                        value={newPresPrice}
                                        onChange={e => setNewPresPrice(e.target.value)}
                                        placeholder="Precio Venta"
                                        className="p-2 border rounded text-sm"
                                    />
                                    <input
                                        type="number"
                                        value={newPresFactor}
                                        onChange={e => setNewPresFactor(e.target.value)}
                                        placeholder="Factor"
                                        className="p-2 border rounded text-sm"
                                    />
                                    <input
                                        type="text"
                                        value={newPresBarcode}
                                        onChange={e => setNewPresBarcode(e.target.value)}
                                        placeholder="Código"
                                        className="p-2 border rounded text-sm"
                                    />
                                </div>
                                <div className="flex gap-2">
                                    <button onClick={handleAddPresentation} disabled={saving} className="flex-1 bg-indigo-600 text-white py-2 rounded text-sm font-semibold">
                                        Agregar
                                    </button>
                                    <button onClick={() => setShowAddPresentation(false)} className="flex-1 bg-gray-300 text-gray-700 py-2 rounded text-sm font-semibold">
                                        Cancelar
                                    </button>
                                </div>
                            </div>
                        )}

                        <ul className="space-y-3">
                            {presentations.map(p => (
                                <li key={p.id} className="border rounded-lg p-3 bg-gray-50">
                                    <div className="flex justify-between items-start mb-2">
                                        <span className="font-semibold text-indigo-700">{p.presentation_name}</span>
                                        <button
                                            onClick={() => handleDeletePresentation(p.id)}
                                            className="text-red-500 hover:text-red-700"
                                        >
                                            <ICONS.Delete />
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 text-sm">
                                        <div>
                                            <label className="text-xs text-gray-500">Precio Venta</label>
                                            <input
                                                type="number"
                                                defaultValue={p.price_sale}
                                                onBlur={e => {
                                                    const val = parseFloat(e.target.value);
                                                    if (val !== p.price_sale) handleUpdatePresentation(p, 'price_sale', val);
                                                }}
                                                className="w-full p-1 border rounded text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs text-gray-500">Factor</label>
                                            <input
                                                type="number"
                                                defaultValue={p.conversion_factor}
                                                onBlur={e => {
                                                    const val = parseInt(e.target.value);
                                                    if (val !== p.conversion_factor) handleUpdatePresentation(p, 'conversion_factor', val);
                                                }}
                                                className="w-full p-1 border rounded text-sm"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs text-gray-500">Código</label>
                                            <input
                                                type="text"
                                                defaultValue={p.barcode || ''}
                                                onBlur={e => {
                                                    if (e.target.value !== (p.barcode || '')) handleUpdatePresentation(p, 'barcode', e.target.value);
                                                }}
                                                className="w-full p-1 border rounded text-sm"
                                            />
                                        </div>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Precios por Volumen */}
                    <div className="bg-white p-6 rounded-lg shadow">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-xl font-semibold">Precios por Volumen</h3>
                            <button
                                onClick={() => setShowAddTier(true)}
                                className="text-indigo-600 hover:text-indigo-800 text-sm font-semibold"
                            >
                                + Agregar
                            </button>
                        </div>

                        <p className="text-xs text-gray-500 mb-4">
                            Define precios automáticos según la cantidad vendida (en unidades base).
                        </p>

                        {showAddTier && (
                            <div className="bg-indigo-50 p-4 rounded-lg mb-4 space-y-3">
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-xs text-gray-600">Cantidad mínima</label>
                                        <input
                                            type="number"
                                            value={newTierQty}
                                            onChange={e => setNewTierQty(e.target.value)}
                                            placeholder="Ej: 10"
                                            className="w-full p-2 border rounded"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-xs text-gray-600">Precio unitario</label>
                                        <input
                                            type="number"
                                            value={newTierPrice}
                                            onChange={e => setNewTierPrice(e.target.value)}
                                            placeholder="Ej: 5.50"
                                            step="0.01"
                                            className="w-full p-2 border rounded"
                                        />
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    <button onClick={handleAddPriceTier} disabled={saving} className="flex-1 bg-indigo-600 text-white py-2 rounded text-sm font-semibold">
                                        Agregar Nivel
                                    </button>
                                    <button onClick={() => setShowAddTier(false)} className="flex-1 bg-gray-300 text-gray-700 py-2 rounded text-sm font-semibold">
                                        Cancelar
                                    </button>
                                </div>
                            </div>
                        )}

                        {priceTiers.length === 0 ? (
                            <p className="text-gray-400 text-sm italic">No hay niveles de precio configurados.</p>
                        ) : (
                            <table className="w-full text-sm">
                                <thead className="bg-gray-100">
                                    <tr>
                                        <th className="p-2 text-left">Desde (pzas)</th>
                                        <th className="p-2 text-right">Precio Unit.</th>
                                        <th className="p-2 text-center w-10"></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {priceTiers.map(tier => (
                                        <tr key={tier.id} className="border-b">
                                            <td className="p-2 font-mono">{tier.min_qty_base}</td>
                                            <td className="p-2 text-right font-mono text-green-700">${parseFloat(tier.price_sale as any).toFixed(2)}</td>
                                            <td className="p-2 text-center">
                                                <button
                                                    onClick={() => handleDeletePriceTier(tier.id)}
                                                    className="text-red-500 hover:text-red-700"
                                                >
                                                    <ICONS.Delete />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>

                {/* Right Column: Kardex (Movements) */}
                <div className="lg:col-span-2 bg-white p-6 rounded-lg shadow">
                    <h3 className="text-xl font-semibold mb-3">Historial de Movimientos (Kardex)</h3>
                    <div className="overflow-y-auto max-h-[700px]">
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
                                {movements.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="p-4 text-center text-gray-400">No hay movimientos registrados</td>
                                    </tr>
                                ) : (
                                    movements.map(m => (
                                        <tr key={m.id} className="border-b hover:bg-gray-50">
                                            <td className="p-2 text-gray-600">{new Date(m.created_at).toLocaleString()}</td>
                                            <td className="p-2">
                                                <span className={`px-2 py-1 rounded text-xs font-semibold ${
                                                    m.movement_type === 'SALE' ? 'bg-red-100 text-red-700' :
                                                    m.movement_type === 'PURCHASE' ? 'bg-green-100 text-green-700' :
                                                    m.movement_type === 'ADJUSTMENT' ? 'bg-yellow-100 text-yellow-700' :
                                                    'bg-blue-100 text-blue-700'
                                                }`}>
                                                    {m.movement_type}
                                                </span>
                                            </td>
                                            <td className={`p-2 text-right font-mono font-bold ${parseFloat(m.qty_base as any) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                                {parseFloat(m.qty_base as any) >= 0 ? '+' : ''}{m.qty_base}
                                            </td>
                                            <td className="p-2 text-gray-600">{m.reason || m.comment || m.reference_id || '-'}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default InventoryDetail;
