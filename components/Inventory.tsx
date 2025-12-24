
import React from 'react';
import { MOCK_PRODUCTS } from '../constants';

const Inventory: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center bg-white p-6 rounded-2xl shadow-sm border">
        <div>
          <h2 className="text-2xl font-bold text-gray-800">Control de Existencias</h2>
          <p className="text-gray-500">Gestión de unidades base y presentaciones comerciales</p>
        </div>
        <button className="bg-indigo-600 text-white px-6 py-2 rounded-xl font-bold hover:bg-indigo-700 transition-all">
          + Nuevo Producto
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-gray-50 text-gray-600 uppercase text-xs font-bold tracking-wider">
            <tr>
              <th className="px-6 py-4">Producto</th>
              <th className="px-6 py-4">Unidad Base</th>
              <th className="px-6 py-4">Existencia Actual</th>
              <th className="px-6 py-4">Presentaciones / Factores</th>
              <th className="px-6 py-4">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {MOCK_PRODUCTS.map(prod => (
              <tr key={prod.id} className="hover:bg-gray-50/50 transition-colors">
                <td className="px-6 py-4">
                  <p className="font-bold text-gray-800">{prod.name}</p>
                  <p className="text-xs text-gray-500">{prod.sku}</p>
                </td>
                <td className="px-6 py-4 text-sm font-medium">{prod.baseUnit}</td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                      prod.stockInBaseUnits <= prod.minStock 
                        ? 'bg-red-100 text-red-700' 
                        : 'bg-green-100 text-green-700'
                    }`}>
                      {prod.stockInBaseUnits} {prod.baseUnit}s
                    </span>
                    {prod.stockInBaseUnits <= prod.minStock && (
                      <span className="text-[10px] text-red-500 font-bold uppercase">Stock Bajo</span>
                    )}
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex flex-wrap gap-2">
                    {prod.presentations.map(pres => (
                      <div key={pres.id} className="text-[10px] bg-slate-100 border border-slate-200 px-2 py-1 rounded-lg">
                        <span className="font-bold">{pres.name}</span>
                        <span className="text-slate-500 ml-1">(x{pres.factor})</span>
                      </div>
                    ))}
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex gap-2">
                    <button className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-lg">Editar</button>
                    <button className="p-2 text-slate-600 hover:bg-slate-50 rounded-lg">Historial</button>
                  </div>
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
