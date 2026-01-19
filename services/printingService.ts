// services/printingService.ts
import { SaleData } from '../types';
import { apiService } from './apiService'; // Importar el servicio de API

const printThermal = (data: SaleData) => {
  const itemsHtml = data.items.map((i) => `
    <div class="row">
      <span>${i.qty} ${i.description_snapshot}</span>
      <span>$${parseFloat(i.subtotal).toFixed(2)}</span>
    </div>
  `).join('');

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8" />
      <title>Ticket</title>
      <style>
        @media print {
          body {
            width: 80mm; /* Or 58mm */
            font-family: monospace;
            font-size: 12px;
            margin: 0;
          }
        }
        .ticket { padding: 5px; }
        .center { text-align: center; }
        .line { border-top: 1px dashed #000; margin: 6px 0; }
        .row { display: flex; justify-content: space-between; }
        .small { font-size: 11px; }
        .logo { max-width: 150px; margin: 0 auto; }
      </style>
    </head>
    <body onload="window.print(); window.close();">
      <div class="ticket">
        <div class="center">
          <img src="/logo.jpeg" alt="Logo" class="logo" />
          <strong>${data.sale.store_name}</strong><br/>
          ${data.sale.address}<br/>
          Tel: ${data.sale.phone}
        </div>
        <div class="line"></div>
        ${itemsHtml}
        <div class="line"></div>
        <div class="row">
          <strong>TOTAL</strong>
          <strong>$${parseFloat(data.sale.total).toFixed(2)}</strong>
        </div>
        <div class="line"></div>
        <div class="center small">
          Folio: ${data.sale.folio}<br/>
          ${new Date(data.sale.created_at).toLocaleString()}<br/>
          Gracias por su compra
        </div>
      </div>
    </body>
    </html>
  `;

  const win = window.open('', 'PRINT-TICKET', 'width=320,height=600');
  win?.document.write(html);
  win?.document.close();
};

const printA4 = (data: SaleData) => {
  const itemsHtml = data.items.map((i) => `
    <tr>
      <td>${i.qty}</td>
      <td>${i.description_snapshot}</td>
      <td>$${parseFloat(i.unit_price).toFixed(2)}</td>
      <td>$${parseFloat(i.subtotal).toFixed(2)}</td>
    </tr>
  `).join('');

  const facebookIconSvg = `<svg width="14" height="14" viewBox="0 0 16 16" fill="#1877F2" style="vertical-align: middle; margin-right: 8px;"><path d="M16 8.049c0-4.446-3.582-8.05-8-8.05C3.58 0 0 3.603 0 8.049c0 4.017 2.926 7.347 6.75 7.951v-5.625h-2.03V8.05H6.75V6.275c0-2.017 1.195-3.131 3.022-3.131.876 0 1.791.157 1.791.157v1.98h-1.009c-.993 0-1.303.621-1.303 1.258v1.51h2.218l-.354 2.326H9.25V16c3.824-.604 6.75-3.934 6.75-7.951z"/></svg>`;
  const locationIconSvg = `<svg class="detail-icon" viewBox="0 0 16 16"><path fill-rule="evenodd" d="M8 16s6-5.686 6-10A6 6 0 0 0 2 6c0 4.314 6 10 6 10zm0-7a3 3 0 1 1 0-6 3 3 0 0 1 0 6z"/></svg>`;
  const phoneIconSvg = `<svg class="detail-icon" viewBox="0 0 16 16"><path fill-rule="evenodd" d="M2.267.98a1.636 1.636 0 0 1 2.448.152l1.681 2.162c.309.396.418.913.296 1.4l-.513 2.053a.636.636 0 0 0 .167.604L8.65 13.65a.636.636 0 0 0 .604.167l2.052-.513a1.437 1.437 0 0 1 1.4.296l2.162 1.681c.777.604.849 1.753.153 2.448l-.97.97c-.693.693-1.73.998-2.697.658a17.47 17.47 0 0 1-6.571-4.144A17.47 17.47 0 0 1 .639 4.646c-.34-.967-.035-2.004.658-2.698l.97-.969z"/></svg>`;
  const calendarIconSvg = `<svg class="detail-icon" viewBox="0 0 16 16">
    <path fill-rule="evenodd" d="M3.5 0a.5.5 0 0 1 .5.5V1h8V.5a.5.5 0 0 1 1 0V1h1a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2h1V.5a.5.5 0 0 1 .5-.5zM1 4v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V4H1z"/>
    <rect x="1" y="6" width="14" height="1" fill="currentColor"/>
    <rect x="1" y="8" width="14" height="1" fill="currentColor"/>
    <rect x="1" y="10" width="14" height="1" fill="currentColor"/>
  </svg>`;

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8" />
      <title>Nota de Venta - Papelería Yair</title>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Roboto:wght@400;700&display=swap');
        
        :root {
          --primary-color: #061A3C; /* Darker Blue */
          --secondary-color: #FFD700; /* Gold */
          --table-header-bg: #e9ecef; /* Light Gray */
          --text-color: #333;
          --light-gray: #f2f2f2;
        }

        @media print {
          body {
            font-family: 'Roboto', Arial, sans-serif;
            margin: 10mm; /* Reduced margins */
            color: var(--text-color);
          }
        }
        
        .page-container { }

        .header-container {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px solid var(--secondary-color);
          padding-bottom: 15px;
          margin-bottom: 20px;
        }
        .logo { 
          max-width: 84px;
          border: 1px solid var(--secondary-color);
          padding: 4px;
          background: white;
        }
        h1 { 
          margin: 0; 
          font-size: 2.5em; 
          font-weight: 700;
          color: var(--primary-color);
        }

        .details-section { 
          display: flex; 
          justify-content: space-between; 
          margin-bottom: 25px; 
          background: #fafafa;
          padding: 12px;
          border-radius: 6px;
        }
        .store-info { font-size: 0.9em; line-height: 1.8; }
        .sale-info { text-align: right; font-size: 0.9em; line-height: 1.8; }
        
        .detail-item {
            display: flex;
            align-items: flex-start;
        }
        .detail-item-right {
            display: flex;
            align-items: flex-start;
            justify-content: flex-end;
        }
        .detail-icon {
            width: 1em;
            height: 1em;
            margin-right: 8px;
            margin-top: 0.2em; /* Align icon better with first line of text */
            fill: currentColor;
            flex-shrink: 0;
        }

        table { 
          width: 100%; 
          border-collapse: collapse; 
        }
        th, td { 
          padding: 10px 12px; 
          font-size: 0.85em;
          text-align: left;
        }
        thead {
          background-color: var(--table-header-bg);
          color: #212529; /* Dark Gray */
          font-weight: 700;
        }
        tbody tr:nth-child(even) {
          background-color: var(--light-gray);
        }
        tbody tr {
          border-bottom: 1px solid #ddd;
        }

        tfoot .total-row {
          background-color: var(--secondary-color);
          color: var(--primary-color);
          font-size: 1.1em;
          font-weight: 700;
        }
        tfoot .total-row td:first-child {
          text-align: right;
        }

        .signature-section { 
          margin-top: 50px; 
          display: flex; 
          justify-content: space-around; 
          padding-top: 15px;
          border-top: 1px dashed #ccc;
        }
        .signature-box { 
          width: 35%; 
          border-top: 1px solid #333; 
          text-align: center; 
          padding-top: 8px; 
          font-size: 0.8em;
        }

        .footer { 
          text-align: center; 
          margin-top: 40px; 
          font-size: 0.9em;
          border-top: 1px solid var(--secondary-color);
          padding-top: 15px;
        }
        .footer .thank-you {
          font-style: italic;
          font-size: 1.2em;
          color: var(--primary-color);
          margin-bottom: 12px;
        }
        .footer .facebook-link {
          display: inline-flex;
          align-items: center;
        }
      </style>
    </head>
    <body onload="window.print(); window.close();">
      <div class="page-container">
        <div class="header-container">
          <h1>Papelería Yair</h1>
          <img src="/logo.jpeg" alt="Logo" class="logo" />
        </div>
        
        <div class="details-section">
          <div class="store-info">
            <div class="detail-item">
              ${locationIconSvg}
              <span>
                Prof. Narno Arcos Taquillo 30, <br>
                Las Cuevitas 39049 , <br>
                Chilpancingo, Guerrero.
              </span>
            </div>
            <div class="detail-item">
                ${phoneIconSvg}
                <span>${data.sale.phone || 'N/A'}</span>
            </div>
          </div>
          <div class="sale-info">
            <div class="detail-item-right">
                <span><strong>Nota de Venta</strong></span>
            </div>
             <div class="detail-item-right">
                <span>Folio: <strong>${data.sale.folio}</strong></span>
            </div>
            <div class="detail-item-right">
                ${calendarIconSvg}
                <span>Fecha: <strong>${new Date(data.sale.created_at).toLocaleDateString()}</strong></span>
            </div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Cant.</th>
              <th>Descripción</th>
              <th>Precio Unit.</th>
              <th>Importe</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHtml}
          </tbody>
          <tfoot>
            <tr class="total-row">
              <td colspan="3">TOTAL</td>
              <td>$${parseFloat(data.sale.total).toFixed(2)}</td>
            </tr>
          </tfoot>
        </table>

        <div class="signature-section">
          <div class="signature-box">Entregó</div>
          <div class="signature-box">Recibí de conformidad</div>
        </div>

        <div class="footer">
          <p class="thank-you">¡Gracias!</p>
          <div class="facebook-link">
            ${facebookIconSvg}
            <span>Síguenos en Facebook: Papelería Yair</span>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;

  const win = window.open('', 'PRINT-A4', 'width=800,height=600');
  win?.document.write(html);
  win?.document.close();
};


export const printReceipt = async (saleId: string, format: 'ticket' | 'a4') => {
  try {
    const data = await apiService.getReceipt(saleId);
    if (format === 'ticket') {
      printThermal(data);
    } else {
      printA4(data);
    }
  } catch (error) {
    console.error(`Error printing receipt for sale ${saleId} in ${format} format:`, error);
    alert('Error al generar el documento. Revise la consola para más detalles.');
  }
};
