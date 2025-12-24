
import React, { useState, useRef, useEffect } from 'react';
import { Product, CartItem, UnitPresentation, SaleRecord } from '../types';
import { ICONS } from '../constants';
import { apiService } from '../services/apiService';
import PrintPreview from './PrintPreview';

interface PosTerminalProps {
  onSaleComplete: (sale: any) => void;
}

const PosTerminal: React.FC<PosTerminalProps> = ({ onSaleComplete }) => {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [barcode, setBarcode] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [lastSale, setLastSale] = useState<any | null>(null);
  const [printFormat, setPrintFormat] = useState<'ticket' | 'note'>('ticket');
  const [error, setError] = useState<string | null>(null);
  
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    barcodeInputRef.current?.focus();
  }, []);

  const handleBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcode) return;
    
    setError(null);
    try {
      const data = await apiService.getByBarcode(barcode);
      // 'data' ahora viene con presentation_name y product_presentation_id
      addToCart(data);
    } catch (err) {
      setError(`Código ${barcode} no encontrado.`);
      setTimeout(() => setError(null), 2000);
    }
    setBarcode('');
  };

  const addToCart = (data: any) => {
    setCart(prev => {
      const existing = prev.find(item => item.presentationId === data.product_presentation_id);
      if (existing) {
        return prev.map(item => 
          item.presentationId === data.product_presentation_id
            ? { ...item, quantity: item.quantity + 1, total: (item.quantity + 1) * item.pricePerUnit }
            : item
        );
      }
      return [...prev, {
        productId: data.product_id,
        presentationId: data.product_presentation_id,
        productName: data.product_name,
        presentationName: data.presentation_name,
        quantity: 1,
        pricePerUnit: parseFloat(data.price),
        total: parseFloat(data.price),
        factor: data.conversion_factor
      }];
    });
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setIsProcessing(true);
    
    try {
      const saleData = {
        items: cart,
        payment_method: 'cash',
        total: cartTotal
      };
      
      const result = await apiService.checkout(saleData);
      if (result.success) {
        onSaleComplete(result.sale);
        setLastSale({ ...result.sale, items: cart });
        setCart([]);
      }
    } catch (err: any) {
      alert(`Error en checkout: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const closeSaleDialog = () => {
    setLastSale(null);
    barcodeInputRef.current?.focus();
  };

  const cartTotal = cart.reduce((sum, item) => sum + item.total, 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full relative">
      <div className="lg:col-span-8 flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <form onSubmit={handleBarcodeSubmit} className="relative">
            <input
              ref={barcodeInputRef}
              type="text"
              className={`w-full bg-white border ${error ? 'border-red-500' : 'border-gray-300'} rounded-xl px-4 py-4 text-xl font-mono shadow-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all`}
              placeholder="Escanear código de barras..."
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              disabled={isProcessing || !!lastSale}
            />
            <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2">
              {error && <span className="text-red-500 text-xs font-bold animate-pulse">{error}</span>}
              <kbd className="px-2 py-1 bg-gray-100 rounded border text-xs text-gray-400">ENTER</kbd>
            </div>
          </form>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border flex-1 p-6 flex flex-col items-center justify-center text-gray-400 border-dashed">
          <p className="italic text-center">
            Escanea un producto para comenzar.<br/>
            El stock se descontará de la Sucursal Matriz automáticamente.
          </p>
        </div>
      </div>

      <div className="lg:col-span-4 bg-white rounded-2xl shadow-lg border flex flex-col overflow-hidden">
        <div className="p-6 border-b bg-indigo-50">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-bold text-gray-800">Venta Actual</h2>
            <button 
              onClick={() => setCart([])}
              disabled={isProcessing || !!lastSale}
              className="text-xs font-semibold text-red-600 uppercase tracking-wider hover:underline"
            >
              Vaciar
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400">
              <ICONS.Cart />
              <p className="mt-2 font-medium">Carrito vacío</p>
            </div>
          ) : (
            cart.map((item) => (
              <div key={item.presentationId} className="flex justify-between items-start border-b pb-4">
                <div className="flex-1">
                  <h3 className="font-bold text-gray-800 leading-tight">{item.productName}</h3>
                  <p className="text-xs text-indigo-600 font-medium">
                    {item.presentationName} ({item.quantity} x ${item.pricePerUnit.toFixed(2)})
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-bold text-gray-900">${item.total.toFixed(2)}</span>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-6 bg-slate-900 text-white">
          <div className="flex justify-between items-center mb-4">
            <span className="text-lg opacity-80">Total</span>
            <span className="text-4xl font-black">${cartTotal.toFixed(2)}</span>
          </div>
          <button 
            onClick={handleCheckout}
            disabled={cart.length === 0 || isProcessing || !!lastSale}
            className={`w-full py-4 rounded-xl font-bold text-xl transition-all flex items-center justify-center gap-3 ${
              cart.length > 0 && !isProcessing && !lastSale
                ? 'bg-green-500 hover:bg-green-600 shadow-lg' 
                : 'bg-slate-700 opacity-50 cursor-not-allowed'
            }`}
          >
            {isProcessing ? 'PROCESANDO...' : 'COBRAR (F5)'}
          </button>
        </div>
      </div>

      {lastSale && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col md:flex-row h-[90vh]">
            <div className="flex-1 p-8 overflow-y-auto">
              <div className="flex items-center gap-4 mb-6">
                <div className="bg-green-100 text-green-600 p-3 rounded-full">
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" /></svg>
                </div>
                <div>
                  <h2 className="text-3xl font-black text-gray-900">¡Venta Exitosa!</h2>
                  <p className="text-gray-500 font-mono">Folio: {lastSale.folio}</p>
                </div>
              </div>
              <div className="flex gap-4">
                <button onClick={closeSaleDialog} className="flex-1 bg-indigo-600 text-white py-4 rounded-xl font-bold">NUEVA VENTA</button>
              </div>
            </div>
            <div className="w-full md:w-[350px] bg-gray-100 p-4 overflow-y-auto border-l flex flex-col items-center">
               <PrintPreview sale={lastSale} format={printFormat} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PosTerminal;
