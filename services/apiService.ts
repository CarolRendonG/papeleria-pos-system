
const API_BASE_URL = 'http://localhost:3001/api';

export const apiService = {
  // Búsqueda instantánea para el escáner
  async getByBarcode(barcode: string) {
    const res = await fetch(`${API_BASE_URL}/presentations/barcode/${barcode}`);
    if (!res.ok) throw new Error('Not found');
    return res.json();
  },

  // Motor de matching para listas (ahora devuelve sugerencias)
  async analyzeSchoolList(text: string) {
    const res = await fetch(`${API_BASE_URL}/school-lists/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) throw new Error('Analysis failed');
    return res.json();
  },

  // Checkout final (flujo completo de stock)
  async checkout(saleData: { items: any[], payment_method: string, total: number }) {
    const res = await fetch(`${API_BASE_URL}/sales/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(saleData),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Checkout failed');
    }
    return res.json();
  },

  // Reconstrucción del motor de búsqueda (Admin)
  async rebuildSearchCatalog() {
    const res = await fetch(`${API_BASE_URL}/admin/rebuild-search-catalog`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error('Rebuild failed');
    return res.json();
  }
};
