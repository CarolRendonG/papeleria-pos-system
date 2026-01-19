import React from 'react';
import { SaleRecord } from '../types';

interface PrintPreviewProps {
  sale: SaleRecord;
  format: 'ticket' | 'note';
}

const PrintPreview: React.FC<PrintPreviewProps> = ({ sale, format }) => {
  const isTicket = format === 'ticket';

  return (
    <div className={`bg-white border shadow-inner mx-auto overflow-hidden ${isTicket ? 'w-[300px]' : 'w-full max-w-2xl'}`} style={{ fontFamily: 'monospace' }}>
      <div className="p-4 text-center border-b border-dashed">
        <h3 className="font-bold text-lg uppercase">Papelería PapelControl</h3>
        <p className="text-xs">Av. Principal #123, Col. Centro</p>
        <p className="text-xs">RFC: PCON900101-ABC</p>
        <p className="text-xs">Tel: 555-123-4567</p>
      </div>

      <div className="p-4 text-xs space-y-1">
        <div className="flex justify-between">
          <span>VENTA: {sale.id}</span>
          <span>{new Date(sale.timestamp).toLocaleDateString()}</span>
        </div>
        <p>CAJERO: Administrador</p>
        <div className="border-b border-dashed my-2"></div>

        <table className="w-full">
          <thead>
            <tr className="text-left bg-gray-400 text-gray-800">
              <th className="pb-1">DESCRIPCIÓN</th>
              <th className="pb-1 text-right">CANT</th>
              <th className="pb-1 text-right">TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {sale.items.map((item, idx) => (
              <tr key={idx}>
                <td className="py-1">
                  {item.productName}
                  <div className="text-[10px] opacity-70">{item.presentationName}</div>
                </td>
                <td className="py-1 text-right">x{item.quantity}</td>
                <td className="py-1 text-right">${item.total.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border-b border-dashed my-2"></div>

        <div className="space-y-1 text-right">
          <div className="flex justify-between font-bold text-sm">
            <span>TOTAL:</span>
            <span>${sale.total.toFixed(2)}</span>
          </div>
          <p className="text-[10px] opacity-70">PAGO: {sale.paymentMethod.toUpperCase()}</p>
        </div>

        {!isTicket && (
          <div className="mt-8 pt-8 border-t border-gray-200 grid grid-cols-2 gap-8 text-center">
            <div className="border-t border-gray-400 pt-2">
              <p className="text-[10px]">ENTREGA (Firma)</p>
            </div>
            <div className="border-t border-gray-400 pt-2">
              <p className="text-[10px]">RECIBE (Firma)</p>
            </div>
          </div>
        )}

        <div className="mt-4 text-center text-[10px] italic pt-4">
          <p>¡Gracias por su compra!</p>
          <p>Visite www.papelcontrol.com</p>
          {isTicket && <div className="mt-2 flex justify-center"><div className="w-16 h-16 bg-gray-200">QR</div></div>}
        </div>
      </div>
    </div>
  );
};

export default PrintPreview;
