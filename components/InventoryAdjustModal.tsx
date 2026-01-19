import React, { useState } from 'react';
import { apiService } from '../services/apiService';
import { ICONS } from '../constants';

interface Product {
    id: string;
    name: string;
}

interface InventoryAdjustModalProps {
    product: Product;
    onClose: () => void;
    onSuccess: () => void;
}

const InventoryAdjustModal: React.FC<InventoryAdjustModalProps> = ({ product, onClose, onSuccess }) => {
    const [quantity, setQuantity] = useState('');
    const [reason, setReason] = useState('');
    const [comment, setComment] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (!reason) {
            setError('El motivo es requerido.');
            return;
        }
        
        const qty = parseFloat(quantity);
        if (isNaN(qty)) {
            setError('La cantidad debe ser un número.');
            return;
        }

        setIsSubmitting(true);
        try {
            await apiService.adjustInventory({
                productId: product.id,
                quantity: qty,
                reason,
                comment,
                userId: '', // This should be replaced with the actual user ID
            });
            onSuccess();
        } catch (err: any) {
            setError(err.message || 'Error al ajustar el inventario.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
            <div className="bg-white rounded-lg shadow-xl w-full max-w-md" onClick={e => e.stopPropagation()}>
                <header className="p-4 border-b">
                    <h2 className="text-xl font-bold">Ajustar Inventario: {product.name}</h2>
                </header>
                <main className="p-6">
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label htmlFor="quantity" className="block text-sm font-medium text-gray-700">Cantidad a Ajustar</label>
                            <input
                                type="number"
                                id="quantity"
                                value={quantity}
                                onChange={e => setQuantity(e.target.value)}
                                className="mt-1 block w-full p-2 border border-gray-300 rounded-md"
                                placeholder="Ej: -5 (para merma) o 2 (para ajuste)"
                            />
                            <p className="text-xs text-gray-500 mt-1">Use números negativos para decrementos y positivos para incrementos.</p>
                        </div>
                        <div>
                            <label htmlFor="reason" className="block text-sm font-medium text-gray-700">Motivo del Ajuste</label>
                            <select
                                id="reason"
                                value={reason}
                                onChange={e => setReason(e.target.value)}
                                className="mt-1 block w-full p-2 border border-gray-300 rounded-md"
                            >
                                <option value="">-- Seleccione un motivo --</option>
                                <option value="Merma">Merma</option>
                                <option value="Consumo interno">Consumo interno</option>
                                <option value="Ajuste por conteo físico">Ajuste por conteo físico</option>
                            </select>
                        </div>
                        <div>
                            <label htmlFor="comment" className="block text-sm font-medium text-gray-700">Comentario (Opcional)</label>
                            <textarea
                                id="comment"
                                value={comment}
                                onChange={e => setComment(e.target.value)}
                                rows={3}
                                className="mt-1 block w-full p-2 border border-gray-300 rounded-md"
                                placeholder="Ej: Se dañó una caja, se usó para la oficina, etc."
                            />
                        </div>
                        {error && <p className="text-red-500 text-sm">{error}</p>}
                    </form>
                </main>
                <footer className="p-4 border-t bg-gray-50 flex justify-end gap-4">
                    <button onClick={onClose} className="bg-gray-200 font-bold py-2 px-4 rounded-lg">Cancelar</button>
                    <button onClick={handleSubmit} disabled={isSubmitting} className="bg-blue-600 text-white font-bold py-2 px-4 rounded-lg disabled:opacity-50">
                        {isSubmitting ? 'Ajustando...' : 'Confirmar Ajuste'}
                    </button>
                </footer>
            </div>
        </div>
    );
};

export default InventoryAdjustModal;
