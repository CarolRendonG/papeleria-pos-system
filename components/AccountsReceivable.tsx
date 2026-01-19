import React, { useState, useEffect, useCallback } from 'react';
import { Customer } from '../types';
import { apiService } from '../services/apiService';
import { ICONS } from '../constants';

// Define types for the credit movements right here for simplicity
type CreditMovement = {
  id: string;
  movement_type: 'CREDIT_SALE' | 'PAYMENT';
  amount: number;
  created_at: string;
  sale_folio?: string;
};

// Detail View Component
const CustomerCreditDetail: React.FC<{ customer: Customer, onBack: () => void, onPaymentSuccess: () => void }> = ({ customer, onBack, onPaymentSuccess }) => {
  const [movements, setMovements] = useState<CreditMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const fetchMovements = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiService.getCustomerCreditMovements(customer.id);
      // The service now returns an object with customer and movements
      setMovements(data.movements);
    } catch (error) {
      console.error(error);
      alert('No se pudo cargar el historial del cliente.');
    } finally {
      setLoading(false);
    }
  }, [customer.id]);

  useEffect(() => {
    fetchMovements();
  }, [fetchMovements]);

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentError(null);
    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) {
      setPaymentError('Por favor, ingrese un monto válido.');
      return;
    }
    
    setIsSubmitting(true);
    try {
      await apiService.addCustomerPayment(customer.id, amount);
      setPaymentAmount('');
      onPaymentSuccess(); // This will trigger a refresh in the parent
    } catch (error: any) {
      // The error object from apiService has a 'message' property
      setPaymentError(error.message || 'Ocurrió un error desconocido.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow-md">
      <button onClick={onBack} className="text-sm font-semibold text-indigo-600 hover:underline mb-4">
        &larr; Volver a la lista
      </button>
      <div className="border-b pb-4 mb-4">
        <h3 className="text-xl font-bold">{customer.name}</h3>
        <p className="text-gray-600">{customer.phone}</p>
        <div className={`mt-2 text-2xl font-black ${parseFloat(customer.balance) > 0 ? 'text-red-600' : 'text-green-600'}`}>
          Saldo: ${parseFloat(customer.balance).toFixed(2)}
        </div>
      </div>

      {/* Payment Form */}
      <form onSubmit={handlePaymentSubmit} className="mb-6 bg-gray-50 p-4 rounded-lg">
        <div className="flex items-center gap-4">
          <input
            type="number"
            step="0.01"
            value={paymentAmount}
            onChange={(e) => {
              setPaymentAmount(e.target.value);
              setPaymentError(null); // Clear error on change
            }}
            placeholder="Monto del abono"
            className={`w-full border-gray-300 rounded-md shadow-sm text-lg p-2 ${paymentError ? 'border-red-500' : ''}`}
            disabled={isSubmitting}
          />
          <button type="submit" className="bg-green-500 text-white font-bold py-2 px-6 rounded-md hover:bg-green-600 disabled:opacity-50" disabled={isSubmitting}>
            {isSubmitting ? '...' : 'Abonar'}
          </button>
        </div>
        {paymentError && <p className="text-red-500 text-sm mt-2">{paymentError}</p>}
      </form>
      
      {/* Movements History */}
      <h4 className="text-lg font-semibold mb-2">Historial de Movimientos</h4>
      {loading ? (
        <p>Cargando...</p>
      ) : (
        <ul className="space-y-2">
          {movements.map(mov => (
            <li key={mov.id} className="flex justify-between items-center border p-3 rounded-md">
              <div>
                <p className="font-semibold">{mov.movement_type === 'CREDIT_SALE' ? `Venta a Crédito (Folio: ${mov.sale_folio || 'N/A'})` : 'Abono'}</p>
                <p className="text-xs text-gray-500">{new Date(mov.created_at).toLocaleString()}</p>
              </div>
              <div className={`font-bold ${mov.amount > 0 ? 'text-red-500' : 'text-green-600'}`}>
                {mov.amount > 0 ? `+` : ''}${parseFloat(mov.amount).toFixed(2)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};


// Main Component
const AccountsReceivable: React.FC = () => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0); // Used to trigger refresh

  const fetchCustomersWithBalance = useCallback(async () => {
    try {
      setLoading(true);
      const allCustomers = await apiService.getCustomers();
      const debtors = allCustomers.filter((c: Customer) => c.balance && parseFloat(c.balance) > 0);
      setCustomers(debtors);
    } catch (error) {
      console.error(error);
      alert('No se pudieron cargar los clientes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCustomersWithBalance();
  }, [fetchCustomersWithBalance, version]);

  const handlePaymentSuccess = () => {
    // When a payment is made, deselect customer and refresh the list
    setSelectedCustomer(null);
    setVersion(v => v + 1);
  };
  
  if (loading) {
    return <div>Cargando Cuentas por Cobrar...</div>;
  }
  
  if (selectedCustomer) {
    // Find the most up-to-date customer object to pass to the detail view
    const customerForDetail = customers.find(c => c.id === selectedCustomer.id) || selectedCustomer;
    return <CustomerCreditDetail customer={customerForDetail} onBack={() => setSelectedCustomer(null)} onPaymentSuccess={handlePaymentSuccess} />;
  }

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Cuentas por Cobrar</h1>
      <div className="bg-white shadow-md rounded-lg overflow-hidden">
        <ul className="divide-y divide-gray-200">
          {customers.length > 0 ? customers.map(customer => (
            <li key={customer.id} onClick={() => setSelectedCustomer(customer)} className="p-4 hover:bg-gray-50 cursor-pointer flex justify-between items-center">
              <div>
                <p className="font-semibold text-lg text-gray-800">{customer.name}</p>
                <p className="text-sm text-gray-500">{customer.phone}</p>
              </div>
              <div className="text-right">
                <p className="font-bold text-red-600 text-lg">${parseFloat(customer.balance || '0').toFixed(2)}</p>
                <span className="text-xs text-gray-500">Saldo Pendiente</span>
              </div>
            </li>
          )) : (
            <li className="p-4 text-center text-gray-500">No hay clientes con saldo pendiente.</li>
          )}
        </ul>
      </div>
    </div>
  );
};

export default AccountsReceivable;
