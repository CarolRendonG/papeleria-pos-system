const TICKET_TEMPLATE = `
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Ticket</title>

<style>
@media print {
  body {
    width: 80mm;
    font-family: monospace;
    font-size: 12px;
    margin: 0;
  }
}

.ticket {
  padding: 5px;
}

.center {
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.logo {
  max-width: 100px;
  height: auto;
  margin-bottom: 5px;
}

.line {
  border-top: 1px dashed #000;
  margin: 6px 0;
}

.row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.small {
  font-size: 11px;
}

/* Estilos para el efecto de hoja doblada */
.folio-container {
    background: #f0f0f0;
    padding: 8px;
    border-radius: 2px;
    position: relative;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    margin-bottom: 5px;
}

.folio-container::before {
    content: "";
    position: absolute;
    top: 0;
    right: 0;
    border-width: 0 18px 18px 0;
    border-style: solid;
    border-color: #fff #fff #ccc #ccc;
    box-shadow: -1px 1px 2px rgba(0,0,0,0.15);
}
</style>
</head>

<body onload="window.print(); window.close();">
  <div class="ticket">
    <div class="center">
      <img src="/logo.JPEG" class="logo" alt="Logo" onerror="this.style.display='none'" />
      <strong>Papelería Yair</strong><br/>
      Prof. Narno Arcos Taquillo 30, Las Cuevitas<br/>
      39049 Chilpancingo, Guerrero.<br/>
      Tel: {{STORE_PHONE}}
    </div>

    <div class="line"></div>

    <!-- ITEMS -->
    {{ITEMS}}

    <div class="line"></div>

    <div class="row">
      <strong>TOTAL</strong>
      <strong>$ {{TOTAL}}</strong>
    </div>

    <div class="line"></div>

    <div class="center small">
      <div class="folio-container">
        <strong>Folio: {{FOLIO}}</strong>
      </div>
      {{DATE}}
      <br/>
      Gracias por su compra
    </div>
  </div>
</body>
</html>
`;

export const printTicket = async (saleId: string) => {
    try {
        const res = await fetch(`http://localhost:3001/api/sales/${saleId}/receipt`);
        if (!res.ok) {
            // Intenta obtener un mensaje de error más específico del cuerpo de la respuesta
            const errorData = await res.json().catch(() => null);
            throw new Error(errorData?.error || `Error ${res.status}: ${res.statusText}`);
        }
        const data = await res.json();

        const itemsHtml = data.items.map((i: any) => `
    <div class="row">
      <span style="flex-grow: 1;">${i.qty} ${i.description_snapshot}<br><small style="padding-left: 1em;">x $${parseFloat(i.unit_price).toFixed(2)} c/u</small></span>
      <span style="white-space: nowrap;">$${parseFloat(i.subtotal).toFixed(2)}</span>
    </div>
  `).join('');

        let html = TICKET_TEMPLATE
            .replace('{{ITEMS}}', itemsHtml)
            .replace('{{TOTAL}}', parseFloat(data.sale.total).toFixed(2))
            .replace('{{FOLIO}}', data.sale.folio)
            .replace('{{DATE}}', new Date(data.sale.created_at).toLocaleString())
            .replace('{{STORE_PHONE}}', data.sale.phone || 'N/A');

        const win = window.open('', 'PRINT', 'width=400,height=600');
        if (win) {
            win.document.write(html.replace('/logo.JPEG', '/logo.jpeg'));
            win.document.close();
        } else {
            alert('Por favor, permita las ventanas emergentes para imprimir el ticket.');
        }
    } catch (error: any) {
        console.error("Error printing ticket:", error);
        alert(`No se pudo imprimir el ticket. Razón: ${error.message}`);
    }
};
