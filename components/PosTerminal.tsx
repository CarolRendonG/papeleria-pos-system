import React, { useState, useRef, useEffect, useCallback } from 'react';
import { CartItem, Customer } from '../types';
import { ICONS } from '../constants';
import { apiService } from '../services/apiService';
import { printReceipt } from '../services/printingService';
import { printTicket } from './Receipt';
import ParkedSales from './ParkedSales';
import { useDebounce } from '../hooks/useDebounce';

interface PosTerminalProps {
  onSaleComplete: (sale: any) => void;
}

const PosTerminal: React.FC<PosTerminalProps> = ({ onSaleComplete }) => {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [calculatedCart, setCalculatedCart] = useState<any[]>([]); // Cart with price tiers applied
  const [calculatedTotal, setCalculatedTotal] = useState(0);
  const [barcode, setBarcode] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [lastSale, setLastSale] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isParking, setIsParking] = useState(false);
  const [parkLabel, setParkLabel] = useState('');
  const [refreshParkedSales, setRefreshParkedSales] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'transfer' | 'credit'>('cash');

  // Customer state
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerSearchResults, setCustomerSearchResults] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [isCustomerSearching, setIsCustomerSearching] = useState(false);
  const debouncedCustomerSearch = useDebounce(customerSearch, 300);

  // Product search state
  const [productSearchResults, setProductSearchResults] = useState<any[]>([]);
  const [isProductSearching, setIsProductSearching] = useState(false);
  const debouncedBarcode = useDebounce(barcode, 300);


  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const parkLabelInputRef = useRef<HTMLInputElement>(null);
  const customerSearchRef = useRef<HTMLDivElement>(null);
  const productSearchRef = useRef<HTMLFormElement>(null);

  // Check for pending items from quote module on mount
  useEffect(() => {
    const pendingItems = localStorage.getItem('pendingCartItems');
    if (pendingItems) {
      try {
        const items = JSON.parse(pendingItems);
        if (Array.isArray(items) && items.length > 0) {
          // Convert quote items to cart items format
          const cartItems: CartItem[] = items.map((item: any) => ({
            presentationId: item.presentationId,
            productId: item.productId || '',
            productName: item.productName,
            presentationName: item.presentationName,
            quantity: item.quantity,
            pricePerUnit: item.unitPrice,
            factor: item.factor || 1,
            total: item.quantity * item.unitPrice
          }));
          setCart(cartItems);
        }
      } catch (err) {
        console.error('Error parsing pending cart items:', err);
      }
      // Clear the pending items after loading
      localStorage.removeItem('pendingCartItems');
    }
  }, []);

  // Calculate prices with price tiers when cart changes
  useEffect(() => {
    if (cart.length === 0) {
      setCalculatedCart([]);
      setCalculatedTotal(0);
      return;
    }

    const calculatePrices = async () => {
      try {
        const result = await apiService.calculateCartPrices(cart);
        setCalculatedCart(result.items);
        setCalculatedTotal(result.total);
      } catch (err) {
        // Fallback to original prices if calculation fails
        setCalculatedCart(cart.map(item => ({ ...item, hasTierDiscount: false })));
        setCalculatedTotal(cart.reduce((sum, item) => sum + item.total, 0));
      }
    };

    calculatePrices();
  }, [cart]);


  useEffect(() => {
    if (!isParking) {
      barcodeInputRef.current?.focus();
    } else {
      parkLabelInputRef.current?.focus();
    }
  }, [isParking]);

  // Effect for customer search
  useEffect(() => {
    if (debouncedCustomerSearch) {
      setIsCustomerSearching(true);
      apiService.searchCustomers(debouncedCustomerSearch).then(results => {
        setCustomerSearchResults(results);
        setIsCustomerSearching(false);
      });
    } else {
      setCustomerSearchResults([]);
    }
  }, [debouncedCustomerSearch]);
  
  // Effect for product search
  useEffect(() => {
    if (debouncedBarcode && debouncedBarcode.length > 2) {
      setIsProductSearching(true);
      apiService.searchProducts(debouncedBarcode).then(results => {
        setProductSearchResults(Array.isArray(results) ? results : []);
        setIsProductSearching(false);
      }).catch((err) => {
        console.error('Error searching products:', err);
        setIsProductSearching(false);
        setProductSearchResults([]);
      });
    } else {
      setProductSearchResults([]);
    }
  }, [debouncedBarcode]);

  // Close search results when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (customerSearchRef.current && !customerSearchRef.current.contains(event.target as Node)) {
        setCustomerSearchResults([]);
        setCustomerSearch('');
      }
      if (productSearchRef.current && !productSearchRef.current.contains(event.target as Node)) {
        setProductSearchResults([]);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [customerSearchRef, productSearchRef]);

  const handleProductSelect = (product: any) => {
    addToCart(product);
    setBarcode('');
    setProductSearchResults([]);
  };

  const handleBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcode) return;
    
    if (productSearchResults.length > 0) {
      handleProductSelect(productSearchResults[0]);
      return;
    }
    
    setError(null);
    try {
      const data = await apiService.getByBarcode(barcode);
      addToCart(data);
      setBarcode('');
    } catch (err) {
      setError(`Código ${barcode} no encontrado.`);
      setTimeout(() => setError(null), 2000);
      setBarcode(''); // Clear even on error
    }
  };

  const addToCart = (data: any) => {
    const price = Number(data.price) || Number(data.price_sale) || 0;
    setCart(prev => {
      const existing = prev.find(item => item.presentationId === (data.presentation_id || data.product_presentation_id));
      if (existing) {
        return prev.map(item =>
          item.presentationId === (data.presentation_id || data.product_presentation_id)
            ? { ...item, quantity: item.quantity + 1, total: (item.quantity + 1) * item.pricePerUnit }
            : item
        );
      }
      return [...prev, {
        productId: data.product_id,
        presentationId: data.presentation_id || data.product_presentation_id,
        productName: data.product_name,
        presentationName: data.presentation_name,
        quantity: 1,
        pricePerUnit: price,
        total: price,
        factor: data.conversion_factor || 1
      }];
    });
  };

  const removeFromCart = (presentationId: string) => {
    setCart(currentCart => currentCart.filter(item => item.presentationId !== presentationId));
  };

  const handleQuantityChange = (presentationId: string, newQuantityStr: string) => {
    const newQuantity = parseInt(newQuantityStr, 10);
    
    setCart(currentCart =>
        currentCart.map(item => {
            if (item.presentationId === presentationId) {
                const quantity = isNaN(newQuantity) || newQuantity < 1 ? 1 : newQuantity;
                return { ...item, quantity, total: quantity * item.pricePerUnit };
            }
            return item;
        })
    );
  };
  
  const handleCheckout = useCallback(async () => {
    if (cart.length === 0) return;
    setIsProcessing(true);

    try {
      const saleData = {
        items: cart,
        payment_method: paymentMethod,
        total: calculatedTotal,
        customer_id: selectedCustomer?.id
      };
      const result = await apiService.checkout(saleData);
      if (result.success) {
        onSaleComplete(result.sale);
        setLastSale({ ...result.sale, items: calculatedCart });
        setCart([]);
        setSelectedCustomer(null); // Clear customer after sale
      }
    } catch (err: any) {
      alert(`Error en checkout: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  }, [cart, paymentMethod, calculatedTotal, calculatedCart, selectedCustomer, onSaleComplete]);

  const handleParkSale = useCallback(async () => {
    if (cart.length === 0) return;
    try {
      await apiService.parkSale(parkLabel, { items: cart, total: calculatedTotal });
      setCart([]);
      setParkLabel('');
      setIsParking(false);
      setRefreshParkedSales(c => c + 1);
    } catch (error: any) {
      alert(`Error al pausar la venta: ${error.message}`);
    }
  }, [cart, parkLabel, calculatedTotal]);
  
  const handleSelectCustomer = (customer: Customer) => {
    setSelectedCustomer(customer);
    setCustomerSearch('');
    setCustomerSearchResults([]);
  };

  const onRestoreCart = (restoredItems: CartItem[]) => {
    setCart(restoredItems);
  };

  const closeSaleDialog = useCallback(() => {
    setLastSale(null);
    barcodeInputRef.current?.focus();
  }, []);
  
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isParking) {
        if (e.key === 'Enter') handleParkSale();
        if (e.key === 'Escape') setIsParking(false);
        return;
      }
      if (lastSale) {
        if (e.key === 'F8') printTicket(lastSale.id);
        if (e.key === 'F9') printReceipt(lastSale.id, 'a4');
        if (e.key === 'Escape') closeSaleDialog();
      } else {
        if (e.key === 'F5') handleCheckout();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lastSale, isParking, parkLabel, handleCheckout, handleParkSale, cart, closeSaleDialog]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full relative">
      <div className="lg:col-span-8 flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <form onSubmit={handleBarcodeSubmit} className="relative" ref={productSearchRef}>
            <input
              ref={barcodeInputRef}
              type="text"
              className="w-full bg-white border border-gray-300 rounded-xl px-4 py-4 text-xl font-mono shadow-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              placeholder="Buscar por nombre o escanear código..."
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              disabled={isProcessing || !!lastSale || isParking}
            />
            <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2">
              {error && <span className="text-red-500 text-xs font-bold animate-pulse">{error}</span>}
              <button type="submit" className={`px-2 py-1 rounded border text-xs font-semibold transition-colors ${barcode ? 'bg-green-500 text-white border-green-600' : 'bg-gray-100 text-gray-400'}`} disabled={!barcode}>ENTER</button>
            </div>
            
            {isProductSearching && <div className="absolute right-20 top-1/2 -translate-y-1/2 text-gray-400">Buscando...</div>}
            {Array.isArray(productSearchResults) && productSearchResults.length > 0 && (
              <div className="absolute z-20 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-80 overflow-y-auto">
                <ul>
                  {productSearchResults.map((product, index) => (
                    <li
                      key={product?.presentation_id || index}
                      onClick={() => handleProductSelect(product)}
                      className="px-4 py-3 hover:bg-indigo-50 cursor-pointer border-b"
                    >
                      <p className="font-semibold text-gray-800">{product?.product_name || 'Sin nombre'} - {product?.presentation_name || ''}</p>
                      <div className="flex justify-between text-sm">
                          <span className="text-gray-500">Precio: ${(Number(product?.price) || 0).toFixed(2)}</span>
                          {product?.barcode && <span className="text-gray-400 font-mono text-xs">[{product.barcode}]</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </form>
        </div>
        <ParkedSales onRestore={onRestoreCart} refreshTrigger={refreshParkedSales} />
      </div>

      <div className="lg:col-span-4 bg-white rounded-2xl shadow-lg border flex flex-col overflow-hidden">
        <div className="p-6 border-b bg-indigo-50">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-bold text-gray-800">Venta Actual</h2>
            <div className="flex gap-4">
              <button onClick={() => setIsParking(true)} disabled={cart.length === 0 || isProcessing || !!lastSale} className="text-xs font-semibold text-blue-600 uppercase tracking-wider hover:underline">Pausar</button>
              <button onClick={() => setCart([])} disabled={isProcessing || !!lastSale} className="text-xs font-semibold text-red-600 uppercase tracking-wider hover:underline">Vaciar</button>
            </div>
          </div>
        </div>
        
        {/* Customer Search Section */}
        <div className="p-4 border-b">
          {selectedCustomer ? (
            <div className="flex items-center justify-between bg-indigo-100 p-3 rounded-lg">
              <div>
                <p className="font-bold text-sm text-indigo-800">{selectedCustomer.name}</p>
                <p className="text-xs text-gray-600">{selectedCustomer.phone}</p>
              </div>
              <button onClick={() => setSelectedCustomer(null)} className="text-red-500 hover:text-red-700 p-1 rounded-full hover:bg-red-100">
                <ICONS.Delete />
              </button>
            </div>
          ) : (
            <div ref={customerSearchRef} className="relative">
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Buscar cliente por nombre o teléfono..."
                className="w-full bg-white border border-gray-300 rounded-lg px-4 py-2 text-sm shadow-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />
              {isCustomerSearching && <div className="absolute right-3 top-2.5 text-gray-400">Buscando...</div>}
              {customerSearchResults.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg">
                  <ul>
                    {customerSearchResults.map(customer => (
                      <li key={customer.id} onClick={() => handleSelectCustomer(customer)} className="px-4 py-2 hover:bg-indigo-50 cursor-pointer">
                        <p className="font-semibold text-sm">{customer.name}</p>
                        <p className="text-xs text-gray-500">{customer.phone}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>


        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400"><ICONS.Cart /><p className="mt-2 font-medium">Carrito vacío</p></div>
          ) : (
            calculatedCart.map((item) => (
              <div key={item.presentationId} className="flex justify-between items-center border-b pb-4">
                <div>
                  <h3 className="font-bold text-gray-800 leading-tight">{item.productName}</h3>
                  <p className="text-xs text-gray-500">{item.presentationName}</p>
                  {item.hasTierDiscount ? (
                    <p className="text-xs text-green-600 font-semibold">
                      ${(item.pricePerUnit || 0).toFixed(2)} c/u
                      <span className="line-through text-gray-400 ml-2">${(item.originalPrice || 0).toFixed(2)}</span>
                      <span className="ml-1 text-green-700">(Precio por volumen)</span>
                    </p>
                  ) : (
                    <p className="text-xs text-gray-600">
                      ${(item.pricePerUnit || 0).toFixed(2)} c/u
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-4">
                  <input type="number" value={item.quantity} onChange={(e) => handleQuantityChange(item.presentationId, e.target.value)} className="w-16 text-center border rounded-md py-1" min="1" />
                  <div className="w-24 text-right">
                    <span className={`font-bold ${item.hasTierDiscount ? 'text-green-600' : 'text-gray-900'}`}>
                      ${(item.total || 0).toFixed(2)}
                    </span>
                  </div>
                  <button onClick={() => removeFromCart(item.presentationId)} className="text-red-500 hover:text-red-700 p-1 rounded-full hover:bg-red-100">
                    <ICONS.Delete />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-6 bg-slate-900 text-white">
          <div className="mb-4">
            <h3 className="text-lg font-semibold mb-2 text-white">Método de Pago</h3>
            <div className="relative">
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as 'cash' | 'card' | 'transfer' | 'credit')}
                className="w-full py-2 pl-3 pr-10 bg-slate-800 rounded-lg text-white font-semibold appearance-none focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="cash">Efectivo</option>
                <option value="card">Tarjeta</option>
                <option value="transfer">Transferencia</option>
                <option value="credit">Crédito</option>
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-400">
                <svg className="w-4 h-4 fill-current" viewBox="0 0 20 20"><path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" fillRule="evenodd"></path></svg>
              </div>
            </div>
          </div>
          <div className="flex justify-between items-center mb-4"><span className="text-lg opacity-80">Total</span><span className="text-4xl font-black">${(calculatedTotal || 0).toFixed(2)}</span></div>
          <button onClick={handleCheckout} disabled={cart.length === 0 || isProcessing || !!lastSale} className={`w-full py-4 rounded-xl font-bold text-xl transition-all flex items-center justify-center gap-3 ${cart.length > 0 && !isProcessing && !lastSale ? 'bg-green-500 hover:bg-green-600 shadow-lg' : 'bg-slate-700 opacity-50 cursor-not-allowed'}`}>
            {isProcessing ? 'PROCESANDO...' : 'COBRAR (F5)'}
          </button>
        </div>
      </div>

      {lastSale && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col h-auto">
                <div className="p-8">
                    <div className="flex items-center gap-4 mb-6">
                        <div className="bg-green-100 text-green-600 p-3 rounded-full"><svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" /></svg></div>
                        <div>
                            <h2 className="text-3xl font-black text-gray-900">¡Venta Exitosa!</h2>
                            <p className="text-gray-500 font-mono">Folio: {lastSale.folio}</p>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4">
                        <button onClick={() => printTicket(lastSale.id)} className="bg-gray-700 text-white py-4 rounded-xl font-bold flex items-center justify-center gap-2">IMPRIMIR TICKET<kbd className="px-2 py-1 bg-gray-600 rounded border border-gray-500 text-xs">F8</kbd></button>
                        <button onClick={() => printReceipt(lastSale.id, 'a4')} className="bg-blue-700 text-white py-4 rounded-xl font-bold flex items-center justify-center gap-2">IMPRIMIR NOTA A4<kbd className="px-2 py-1 bg-blue-600 rounded border border-blue-500 text-xs">F9</kbd></button>
                        <button onClick={closeSaleDialog} className="bg-indigo-600 text-white py-4 rounded-xl font-bold mt-4">NUEVA VENTA (ESC)</button>
                    </div>
                </div>
            </div>
        </div>
      )}

    {isParking && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md">
                <div className="p-8">
                    <h2 className="text-2xl font-bold text-gray-800 mb-4">Pausar Venta</h2>
                    <p className="text-gray-600 mb-6">Opcionalmente, asigne una etiqueta a esta venta para identificarla fácilmente.</p>
                    <input
                        ref={parkLabelInputRef}
                        type="text"
                        value={parkLabel}
                        onChange={(e) => setParkLabel(e.target.value)}
                        className="w-full bg-gray-100 border border-gray-300 rounded-xl px-4 py-3 text-lg font-mono"
                        placeholder="Ej: 'Cliente de rojo', 'Pedido especial'"
                    />
                    <div className="grid grid-cols-2 gap-4 mt-6">
                        <button onClick={() => setIsParking(false)} className="bg-gray-200 text-gray-800 py-3 rounded-xl font-bold">Cancelar (ESC)</button>
                        <button onClick={handleParkSale} className="bg-blue-600 text-white py-3 rounded-xl font-bold">Guardar (Enter)</button>
                    </div>
                </div>
            </div>
        </div>
    )}
    </div>
  );
};

export default PosTerminal;