// components/PurchaseForm.tsx
import React, { useState, useEffect } from 'react';
import { Purchase, Supplier, PurchaseLine } from '../types';
import { apiService } from '../services/apiService';
import { Autocomplete } from './Autocomplete';
import AddProductModal from './AddProductModal';

interface PurchaseFormProps {
  purchaseId?: string; // If provided, we are in edit mode
  onSave: (purchase: Purchase) => void;
  onCancel: () => void;
}

type PurchaseLineForm = {
    product_presentation_id: string;
    presentation_name_snapshot: string;
    quantity: number;
    cost_price: number;
    [key: string]: any; // Allow other properties
}

const PurchaseForm: React.FC<PurchaseFormProps> = ({ purchaseId, onSave, onCancel }) => {
    const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().split('T')[0]);
    const [supplier, setSupplier] = useState<Supplier | null>(null);
    const [externalRef, setExternalRef] = useState('');
    const [comments, setComments] = useState('');
    const [lines, setLines] = useState<Partial<PurchaseLineForm>[]>([]);

    const [isSaving, setIsSaving] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // State for adding new supplier inline
    const [showNewSupplierForm, setShowNewSupplierForm] = useState(false);
    const [newSupplierName, setNewSupplierName] = useState('');
    const [newSupplierPhone, setNewSupplierPhone] = useState('');
    const [isCreatingSupplier, setIsCreatingSupplier] = useState(false);

    // State for adding new product
    const [showAddProductModal, setShowAddProductModal] = useState(false);
    const [pendingProductLineIndex, setPendingProductLineIndex] = useState<number | null>(null);
    const [initialProductName, setInitialProductName] = useState('');
    
    useEffect(() => {
        if (purchaseId) {
            const fetchPurchase = async () => {
                setIsLoading(true);
                setError(null);
                try {
                    const p = await apiService.getPurchaseById(purchaseId);
                    setPurchaseDate(new Date(p.purchase_date).toISOString().split('T')[0]);
                    if (p.supplier_id && p.supplier_name) {
                        setSupplier({ id: p.supplier_id, name: p.supplier_name });
                    }
                    setExternalRef(p.external_ref || '');
                    setComments(p.comments || '');
                    setLines(p.lines);
                } catch (err: any) {
                    setError(err.message || 'Error al cargar la compra');
                } finally {
                    setIsLoading(false);
                }
            };
            fetchPurchase();
        }
    }, [purchaseId]);

    const handleLineChange = (index: number, field: keyof PurchaseLineForm, value: any) => {
        const newLines = [...lines];
        newLines[index][field] = value;
        setLines(newLines);
    }
    
    const handleProductSelect = (index: number, product: any) => {
        const newLines = [...lines];
        newLines[index].product_presentation_id = product.presentation_id;
        newLines[index].presentation_name_snapshot = `${product.product_name} - ${product.presentation_name}`;
        setLines(newLines);
    }

    const handleAddLine = () => {
        setLines([...lines, { quantity: 1, cost_price: 0, presentation_name_snapshot: '' }]);
    };

    const handleAddNewSupplier = (inputValue: string) => {
        setNewSupplierName(inputValue);
        setShowNewSupplierForm(true);
    };

    const handleCreateSupplier = async () => {
        if (!newSupplierName.trim()) return;
        setIsCreatingSupplier(true);
        try {
            const newSupplier = await apiService.createSupplier({
                name: newSupplierName.trim(),
                phone: newSupplierPhone.trim() || undefined,
            } as any);
            setSupplier(newSupplier);
            setShowNewSupplierForm(false);
            setNewSupplierName('');
            setNewSupplierPhone('');
        } catch (err: any) {
            alert('Error creando proveedor: ' + err.message);
        } finally {
            setIsCreatingSupplier(false);
        }
    };

    const handleAddNewProduct = (lineIndex: number, inputValue: string) => {
        setPendingProductLineIndex(lineIndex);
        setInitialProductName(inputValue);
        setShowAddProductModal(true);
    };

    const handleProductCreated = async (newProduct: any) => {
        // After product is created, fetch the presentations to get the first one
        if (pendingProductLineIndex !== null && newProduct?.id) {
            try {
                // Search for the new product to get its presentation
                const searchResults = await apiService.searchProductsForPurchase(newProduct.name);
                if (searchResults.length > 0) {
                    // Select the first presentation of the new product
                    const firstPresentation = searchResults.find((p: any) => p.product_id === newProduct.id) || searchResults[0];
                    handleProductSelect(pendingProductLineIndex, firstPresentation);
                }
            } catch (err) {
                console.error('Error fetching new product presentations:', err);
            }
        }
        setShowAddProductModal(false);
        setPendingProductLineIndex(null);
        setInitialProductName('');
    };

    const handleSave = async (post: boolean = false) => {
        setIsSaving(true);
        if (lines.some(l => !l.product_presentation_id || !l.quantity)) {
            alert('Todas las líneas deben tener un producto y una cantidad.');
            setIsSaving(false);
            return;
        }

        try {
            const purchaseData: any = {
                purchase_date: purchaseDate,
                supplier_id: supplier?.id,
                external_ref: externalRef,
                comments: comments,
                lines: lines.map(l => ({
                    product_presentation_id: l.product_presentation_id,
                    quantity: l.quantity,
                    cost_price: l.cost_price,
                })),
            };

            let savedPurchase;
            if (purchaseId) {
                savedPurchase = await apiService.updatePurchase(purchaseId, purchaseData);
            } else {
                savedPurchase = await apiService.createPurchase(purchaseData);
            }

            if (post) {
                savedPurchase = await apiService.postPurchase(savedPurchase.id);
            }
            onSave(savedPurchase);
        } catch(err: any) {
            alert('Error guardando la compra: ' + err.message);
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) return <p>Cargando compra...</p>;
    if (error) return <p className="text-red-500">{error}</p>;

    return (
        <div className="bg-white p-6 rounded-lg shadow-lg max-w-4xl mx-auto">
            <h2 className="text-xl font-bold mb-4">{purchaseId ? 'Editar Compra' : 'Nueva Compra'} (Borrador)</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div>
                    <label className="block text-sm font-medium text-gray-700">Proveedor</label>
                    {!showNewSupplierForm ? (
                        <Autocomplete<Supplier>
                            placeholder="Buscar proveedor..."
                            fetchSuggestions={apiService.searchSuppliers}
                            renderSuggestion={(s) => <span>{s.name}</span>}
                            getSuggestionValue={(s) => s.name}
                            onSelect={setSupplier}
                            initialValue={supplier?.name}
                            onAddNew={handleAddNewSupplier}
                            addNewLabel="Agregar proveedor"
                        />
                    ) : (
                        <div className="mt-1 p-3 border border-indigo-300 rounded-md bg-indigo-50">
                            <p className="text-sm font-medium text-indigo-700 mb-2">Nuevo Proveedor</p>
                            <input
                                type="text"
                                value={newSupplierName}
                                onChange={(e) => setNewSupplierName(e.target.value)}
                                placeholder="Nombre del proveedor"
                                className="w-full mb-2 px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                                autoFocus
                            />
                            <input
                                type="text"
                                value={newSupplierPhone}
                                onChange={(e) => setNewSupplierPhone(e.target.value)}
                                placeholder="Teléfono (opcional)"
                                className="w-full mb-2 px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                            />
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={handleCreateSupplier}
                                    disabled={isCreatingSupplier || !newSupplierName.trim()}
                                    className="px-3 py-1 text-sm bg-indigo-600 text-white rounded hover:bg-indigo-700 disabled:bg-gray-300"
                                >
                                    {isCreatingSupplier ? 'Guardando...' : 'Guardar'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowNewSupplierForm(false);
                                        setNewSupplierName('');
                                        setNewSupplierPhone('');
                                    }}
                                    className="px-3 py-1 text-sm bg-gray-200 text-gray-700 rounded hover:bg-gray-300"
                                >
                                    Cancelar
                                </button>
                            </div>
                        </div>
                    )}
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700">Fecha de Compra</label>
                    <input type="date" value={purchaseDate} onChange={e => setPurchaseDate(e.target.value)} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm" />
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700">Referencia (Factura/Nota)</label>
                    <input type="text" value={externalRef} onChange={e => setExternalRef(e.target.value)} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm" />
                </div>
            </div>

            <h3 className="text-lg font-semibold mb-2">Productos</h3>
            <div className="space-y-2">
                {lines.map((line, index) => (
                    <div key={index} className="grid grid-cols-12 gap-2 items-center">
                        <div className="col-span-6">
                           <Autocomplete<any>
                                placeholder="Buscar por nombre o código de barras..."
                                fetchSuggestions={apiService.searchProductsForPurchase}
                                renderSuggestion={(p) => (
                                    <span>
                                        {p.product_name} ({p.presentation_name})
                                        {p.barcode && <span className="text-gray-400 text-xs ml-2">[{p.barcode}]</span>}
                                    </span>
                                )}
                                getSuggestionValue={(p) => `${p.product_name} - ${p.presentation_name}`}
                                onSelect={(p) => handleProductSelect(index, p)}
                                initialValue={line.presentation_name_snapshot}
                                onAddNew={(inputValue) => handleAddNewProduct(index, inputValue)}
                                addNewLabel="Agregar producto"
                           />
                        </div>
                        <input type="number" value={line.quantity || ''} onChange={e => handleLineChange(index, 'quantity', parseFloat(e.target.value))} placeholder="Cant." className="col-span-2 rounded-md border-gray-300 shadow-sm" />
                        <div className="col-span-2 flex items-center">
                            <span className="text-gray-500 mr-1">$</span>
                            <input type="number" value={line.cost_price || ''} onChange={e => handleLineChange(index, 'cost_price', parseFloat(e.target.value))} placeholder="Costo" className="w-full rounded-md border-gray-300 shadow-sm" />
                        </div>
                        <div className="col-span-2">
                            <button onClick={() => setLines(lines.filter((_, i) => i !== index))} className="text-red-500 hover:text-red-700 p-2">
                               Eliminar
                            </button>
                        </div>
                    </div>
                ))}
            </div>
            <button onClick={handleAddLine} className="mt-4 text-sm font-medium text-indigo-600 hover:text-indigo-800">
                + Agregar Producto
            </button>

             <div className="mt-6 border-t pt-6">
                <div className="flex justify-end gap-4">
                    <button onClick={onCancel} className="px-4 py-2 rounded-md text-gray-700 bg-gray-100 hover:bg-gray-200">
                        Cancelar
                    </button>
                    <button onClick={() => handleSave(false)} disabled={isSaving || lines.length === 0} className="px-4 py-2 rounded-md text-white bg-gray-600 hover:bg-gray-700 disabled:bg-gray-300">
                        {isSaving ? 'Guardando...' : 'Guardar Borrador'}
                    </button>
                    <button onClick={() => handleSave(true)} disabled={isSaving || lines.length === 0} className="px-4 py-2 rounded-md text-white bg-green-600 hover:bg-green-700 disabled:bg-green-300">
                        {isSaving ? 'Aplicando...' : 'Aplicar a Inventario'}
                    </button>
                </div>
            </div>

            <AddProductModal
                isOpen={showAddProductModal}
                onClose={() => {
                    setShowAddProductModal(false);
                    setPendingProductLineIndex(null);
                    setInitialProductName('');
                }}
                onProductCreated={handleProductCreated}
                initialName={initialProductName}
            />
        </div>
    );
};

export default PurchaseForm;
