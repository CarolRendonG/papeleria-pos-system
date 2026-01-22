import React, { useState, useEffect } from 'react';
import { apiService } from '../services/apiService';
import { ICONS } from '../constants';

interface PresentationType {
    id: string;
    name: string;
    default_factor: number;
}

interface ProductPresentation {
    id: string;
    typeName: string;
    price: number;
    factor: number;
    barcode: string;
}

interface PriceTier {
    id: string;
    min_qty: number;
    price: number;
}

interface AddProductModalProps {
    isOpen: boolean;
    onClose: () => void;
    onProductCreated: (product?: any) => void;
    initialName?: string;
}

const AddProductModal: React.FC<AddProductModalProps> = ({ isOpen, onClose, onProductCreated, initialName = '' }) => {
    // Product fields
    const [name, setName] = useState(initialName);
    const [sku, setSku] = useState('');
    const [costPrice, setCostPrice] = useState('');
    const [location, setLocation] = useState('');
    const [initialStock, setInitialStock] = useState('');
    const [stockMin, setStockMin] = useState('');

    // Presentations
    const [presentations, setPresentations] = useState<ProductPresentation[]>([]);
    const [presentationTypes, setPresentationTypes] = useState<PresentationType[]>([]);

    // New presentation type
    const [showNewTypeInput, setShowNewTypeInput] = useState(false);
    const [newTypeName, setNewTypeName] = useState('');
    const [newTypeFactor, setNewTypeFactor] = useState('1');

    // Price Tiers (Precios por volumen)
    const [priceTiers, setPriceTiers] = useState<PriceTier[]>([]);
    const [newTierQty, setNewTierQty] = useState('');
    const [newTierPrice, setNewTierPrice] = useState('');

    // UI state
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Load presentation types on mount
    useEffect(() => {
        if (isOpen) {
            loadPresentationTypes();
        }
    }, [isOpen]);

    // Update name when initialName changes
    useEffect(() => {
        if (isOpen && initialName) {
            setName(initialName);
        }
    }, [isOpen, initialName]);

    const loadPresentationTypes = async () => {
        try {
            const types = await apiService.getPresentationTypes();
            setPresentationTypes(types);
        } catch (err) {
            console.error('Error loading presentation types:', err);
        }
    };

    const resetForm = () => {
        setName('');
        setSku('');
        setCostPrice('');
        setLocation('');
        setInitialStock('');
        setStockMin('');
        setPresentations([]);
        setPriceTiers([]);
        setNewTierQty('');
        setNewTierPrice('');
        setError(null);
        setShowNewTypeInput(false);
        setNewTypeName('');
        setNewTypeFactor('1');
    };

    const addPriceTier = () => {
        if (!newTierQty || !newTierPrice) return;
        const qty = parseFloat(newTierQty);
        const price = parseFloat(newTierPrice);
        if (qty <= 0 || price <= 0) return;

        // Check if tier with same qty already exists
        if (priceTiers.some(t => t.min_qty === qty)) {
            setError('Ya existe un nivel de precio para esa cantidad');
            return;
        }

        setPriceTiers([...priceTiers, {
            id: crypto.randomUUID(),
            min_qty: qty,
            price: price
        }].sort((a, b) => a.min_qty - b.min_qty));
        setNewTierQty('');
        setNewTierPrice('');
        setError(null);
    };

    const removePriceTier = (id: string) => {
        setPriceTiers(priceTiers.filter(t => t.id !== id));
    };

    const handleClose = () => {
        resetForm();
        onClose();
    };

    const addPresentation = (type: PresentationType) => {
        // Check if already added
        if (presentations.find(p => p.typeName === type.name)) {
            return;
        }
        setPresentations([...presentations, {
            id: crypto.randomUUID(),
            typeName: type.name,
            price: 0,
            factor: type.default_factor,
            barcode: ''
        }]);
    };

    const removePresentation = (id: string) => {
        setPresentations(presentations.filter(p => p.id !== id));
    };

    const updatePresentation = (id: string, field: keyof ProductPresentation, value: any) => {
        setPresentations(presentations.map(p =>
            p.id === id ? { ...p, [field]: value } : p
        ));
    };

    const handleCreateNewType = async () => {
        if (!newTypeName.trim()) return;

        try {
            const newType = await apiService.createPresentationType({
                name: newTypeName.trim(),
                default_factor: parseInt(newTypeFactor) || 1
            });
            setPresentationTypes([...presentationTypes, newType]);
            addPresentation(newType);
            setShowNewTypeInput(false);
            setNewTypeName('');
            setNewTypeFactor('1');
        } catch (err: any) {
            setError(err.message);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        // Validations
        if (!name.trim()) {
            setError('El nombre del producto es requerido');
            return;
        }
        if (presentations.length === 0) {
            setError('Debe agregar al menos una presentación');
            return;
        }

        // Check presentations have prices
        const invalidPres = presentations.find(p => p.price <= 0);
        if (invalidPres) {
            setError(`La presentación "${invalidPres.typeName}" debe tener un precio mayor a 0`);
            return;
        }

        setLoading(true);

        try {
            const createdProduct = await apiService.createProduct({
                name: name.trim(),
                sku: sku.trim() || undefined,
                cost_price: parseFloat(costPrice) || 0,
                location: location.trim() || undefined,
                stock_min: parseFloat(stockMin) || 0,
                initial_stock: parseFloat(initialStock) || 0,
                presentations: presentations.map(p => ({
                    name: p.typeName,
                    price: p.price,
                    factor: p.factor,
                    barcode: p.barcode || undefined
                })),
                price_tiers: priceTiers.map(t => ({
                    min_qty_base: t.min_qty,
                    price_sale: t.price
                }))
            });

            onProductCreated(createdProduct);
            handleClose();
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
                {/* Header */}
                <div className="p-6 border-b bg-indigo-50">
                    <div className="flex justify-between items-center">
                        <h2 className="text-xl font-bold text-gray-800">Agregar Nuevo Producto</h2>
                        <button onClick={handleClose} className="text-gray-500 hover:text-gray-700">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
                    {error && (
                        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
                            {error}
                        </div>
                    )}

                    {/* Basic Info */}
                    <div className="space-y-4">
                        <h3 className="font-semibold text-gray-700 border-b pb-2">Información Básica</h3>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Nombre del Producto *
                            </label>
                            <input
                                type="text"
                                value={name}
                                onChange={e => setName(e.target.value)}
                                className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                placeholder="Ej: Bolígrafo Bic Cristal Azul"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    SKU (opcional)
                                </label>
                                <input
                                    type="text"
                                    value={sku}
                                    onChange={e => setSku(e.target.value)}
                                    className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                    placeholder="Se genera automático"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Stock Mínimo (alerta)
                                </label>
                                <input
                                    type="number"
                                    value={stockMin}
                                    onChange={e => setStockMin(e.target.value)}
                                    className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                    placeholder="0"
                                    min="0"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Stock Inicial (unidades base)
                                </label>
                                <input
                                    type="number"
                                    value={initialStock}
                                    onChange={e => setInitialStock(e.target.value)}
                                    className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                    placeholder="0"
                                    min="0"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Costo Proveedor (por unidad base)
                                </label>
                                <input
                                    type="number"
                                    value={costPrice}
                                    onChange={e => setCostPrice(e.target.value)}
                                    className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                    placeholder="0.00"
                                    min="0"
                                    step="0.01"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Ubicación en Tienda (opcional)
                            </label>
                            <input
                                type="text"
                                value={location}
                                onChange={e => setLocation(e.target.value)}
                                className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                                placeholder="Ej: Pasillo 3, Estante B, Nivel 2"
                            />
                        </div>
                    </div>

                    {/* Presentations */}
                    <div className="space-y-4">
                        <h3 className="font-semibold text-gray-700 border-b pb-2">Presentaciones *</h3>

                        {/* Presentation type buttons */}
                        <div className="flex flex-wrap gap-2">
                            {presentationTypes.map(type => (
                                <button
                                    key={type.id}
                                    type="button"
                                    onClick={() => addPresentation(type)}
                                    disabled={presentations.some(p => p.typeName === type.name)}
                                    className={`px-4 py-2 rounded-lg border transition-colors ${
                                        presentations.some(p => p.typeName === type.name)
                                            ? 'bg-indigo-100 border-indigo-300 text-indigo-700'
                                            : 'bg-gray-50 border-gray-300 hover:bg-indigo-50 hover:border-indigo-300'
                                    }`}
                                >
                                    {type.name}
                                    {presentations.some(p => p.typeName === type.name) && ' ✓'}
                                </button>
                            ))}
                            <button
                                type="button"
                                onClick={() => setShowNewTypeInput(true)}
                                className="px-4 py-2 rounded-lg border border-dashed border-gray-400 text-gray-600 hover:bg-gray-50"
                            >
                                + Nueva
                            </button>
                        </div>

                        {/* New type input */}
                        {showNewTypeInput && (
                            <div className="flex gap-2 items-end bg-gray-50 p-3 rounded-lg">
                                <div className="flex-1">
                                    <label className="block text-xs text-gray-600 mb-1">Nombre</label>
                                    <input
                                        type="text"
                                        value={newTypeName}
                                        onChange={e => setNewTypeName(e.target.value)}
                                        className="w-full p-2 border rounded"
                                        placeholder="Ej: Docena"
                                    />
                                </div>
                                <div className="w-24">
                                    <label className="block text-xs text-gray-600 mb-1">Factor</label>
                                    <input
                                        type="number"
                                        value={newTypeFactor}
                                        onChange={e => setNewTypeFactor(e.target.value)}
                                        className="w-full p-2 border rounded"
                                        min="1"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={handleCreateNewType}
                                    className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
                                >
                                    Agregar
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowNewTypeInput(false)}
                                    className="px-4 py-2 bg-gray-300 text-gray-700 rounded hover:bg-gray-400"
                                >
                                    Cancelar
                                </button>
                            </div>
                        )}

                        {/* Added presentations */}
                        {presentations.length > 0 && (
                            <div className="space-y-3">
                                {presentations.map(pres => (
                                    <div key={pres.id} className="bg-gray-50 p-4 rounded-lg border">
                                        <div className="flex justify-between items-center mb-3">
                                            <span className="font-semibold text-indigo-700">{pres.typeName}</span>
                                            <button
                                                type="button"
                                                onClick={() => removePresentation(pres.id)}
                                                className="text-red-500 hover:text-red-700"
                                            >
                                                <ICONS.Delete />
                                            </button>
                                        </div>
                                        <div className="grid grid-cols-3 gap-3">
                                            <div>
                                                <label className="block text-xs text-gray-600 mb-1">Precio Venta *</label>
                                                <input
                                                    type="number"
                                                    value={pres.price || ''}
                                                    onChange={e => updatePresentation(pres.id, 'price', parseFloat(e.target.value) || 0)}
                                                    className="w-full p-2 border rounded"
                                                    placeholder="0.00"
                                                    min="0"
                                                    step="0.01"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs text-gray-600 mb-1">Factor</label>
                                                <input
                                                    type="number"
                                                    value={pres.factor}
                                                    onChange={e => updatePresentation(pres.id, 'factor', parseInt(e.target.value) || 1)}
                                                    className="w-full p-2 border rounded"
                                                    min="1"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs text-gray-600 mb-1">Código de barras</label>
                                                <input
                                                    type="text"
                                                    value={pres.barcode}
                                                    onChange={e => updatePresentation(pres.id, 'barcode', e.target.value)}
                                                    className="w-full p-2 border rounded"
                                                    placeholder="Opcional"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {presentations.length === 0 && (
                            <p className="text-gray-500 text-sm italic">
                                Selecciona al menos una presentación (Pieza, Paquete, Caja, etc.)
                            </p>
                        )}
                    </div>

                    {/* Price Tiers - Precios por Volumen */}
                    <div className="space-y-4">
                        <h3 className="font-semibold text-gray-700 border-b pb-2">Precios por Volumen (opcional)</h3>
                        <p className="text-xs text-gray-500">
                            Define precios especiales cuando el cliente compra grandes cantidades. El precio se aplica automáticamente.
                        </p>

                        {/* Add tier form */}
                        <div className="flex gap-2 items-end bg-indigo-50 p-3 rounded-lg">
                            <div className="flex-1">
                                <label className="block text-xs text-gray-600 mb-1">Desde (piezas)</label>
                                <input
                                    type="number"
                                    value={newTierQty}
                                    onChange={e => setNewTierQty(e.target.value)}
                                    className="w-full p-2 border rounded"
                                    placeholder="Ej: 10"
                                    min="1"
                                />
                            </div>
                            <div className="flex-1">
                                <label className="block text-xs text-gray-600 mb-1">Precio unitario</label>
                                <input
                                    type="number"
                                    value={newTierPrice}
                                    onChange={e => setNewTierPrice(e.target.value)}
                                    className="w-full p-2 border rounded"
                                    placeholder="Ej: 5.50"
                                    min="0"
                                    step="0.01"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={addPriceTier}
                                disabled={!newTierQty || !newTierPrice}
                                className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700 disabled:opacity-50"
                            >
                                Agregar
                            </button>
                        </div>

                        {/* Tiers list */}
                        {priceTiers.length > 0 && (
                            <div className="bg-gray-50 rounded-lg border overflow-hidden">
                                <table className="w-full text-sm">
                                    <thead className="bg-gray-100">
                                        <tr>
                                            <th className="p-2 text-left">Desde (piezas)</th>
                                            <th className="p-2 text-right">Precio unitario</th>
                                            <th className="p-2 w-10"></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {priceTiers.map(tier => (
                                            <tr key={tier.id} className="border-t">
                                                <td className="p-2 font-mono">{tier.min_qty}</td>
                                                <td className="p-2 text-right font-mono text-green-700">${tier.price.toFixed(2)}</td>
                                                <td className="p-2 text-center">
                                                    <button
                                                        type="button"
                                                        onClick={() => removePriceTier(tier.id)}
                                                        className="text-red-500 hover:text-red-700"
                                                    >
                                                        <ICONS.Delete />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {priceTiers.length === 0 && (
                            <p className="text-gray-400 text-sm italic">
                                No hay precios por volumen configurados. El producto usará el precio de la presentación.
                            </p>
                        )}
                    </div>
                </form>

                {/* Footer */}
                <div className="p-6 border-t bg-gray-50 flex justify-end gap-3">
                    <button
                        type="button"
                        onClick={handleClose}
                        className="px-6 py-3 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100"
                    >
                        Cancelar
                    </button>
                    <button
                        onClick={handleSubmit}
                        disabled={loading}
                        className="px-6 py-3 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-50"
                    >
                        {loading ? 'Guardando...' : 'Guardar Producto'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AddProductModal;
