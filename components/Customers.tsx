import React, { useState, useEffect } from 'react';
import { apiService } from '../services/apiService';

interface Customer {
  id: number;
  name: string;
  phone: string;
  created_at: string;
  total_purchases: number;
}

const Customers: React.FC = () => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchCustomers();
  }, []);

  const fetchCustomers = async () => {
    try {
      const data = await apiService.getCustomers();
      setCustomers(data);
    } catch (err) {
      setError('Error al cargar los clientes');
    }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerName) {
      setError('El nombre es requerido');
      return;
    }

    try {
      const newCustomer = await apiService.addCustomer({
        name: newCustomerName,
        phone: newCustomerPhone,
      });
      setCustomers([...customers, newCustomer]);
      setNewCustomerName('');
      setNewCustomerPhone('');
      setError(null);
    } catch (err) {
      setError('Error al agregar el cliente');
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Clientes</h1>
      
      <div className="mb-8 p-4 border rounded-lg">
        <h2 className="text-xl font-semibold mb-4">Agregar Nuevo Cliente</h2>
        <form onSubmit={handleAddCustomer} className="flex items-center gap-4">
          <input
            type="text"
            value={newCustomerName}
            onChange={(e) => setNewCustomerName(e.target.value)}
            placeholder="Nombre del cliente"
            className="w-full px-4 py-2 border rounded-lg"
          />
          <input
            type="text"
            value={newCustomerPhone}
            onChange={(e) => setNewCustomerPhone(e.target.value)}
            placeholder="Teléfono (opcional)"
            className="w-full px-4 py-2 border rounded-lg"
          />
          <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-lg">
            Agregar
          </button>
        </form>
        {error && <p className="text-red-500 mt-2">{error}</p>}
      </div>

      <div>
        <h2 className="text-xl font-semibold mb-4">Lista de Clientes</h2>
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-gray-100">
              <th className="border p-2 text-left">Nombre</th>
              <th className="border p-2 text-left">Teléfono</th>
              <th className="border p-2 text-left">Cliente desde</th>
              <th className="border p-2 text-left">Compras</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((customer) => (
              <tr key={customer.id} className="hover:bg-gray-50">
                <td className="border p-2">{customer.name}</td>
                <td className="border p-2">{customer.phone}</td>
                <td className="border p-2">{new Date(customer.created_at).toLocaleDateString()}</td>
                <td className="border p-2">{customer.total_purchases}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Customers;
