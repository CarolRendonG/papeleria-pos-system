import { CartSnapshot, ParkedSaleSummary, Purchase, Supplier } from "../types";

const API_BASE_URL = 'http://localhost:3001/api';

export const apiService = {
  async getPaymentMethods() {
    const res = await fetch(`${API_BASE_URL}/payment-methods`);
    if (!res.ok) throw new Error('Could not fetch payment methods');
    return res.json();
  },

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

  // --- Cotizaciones ---

  // Calcular precios de cotización con price_tiers
  async calculateQuotePrices(items: any[]): Promise<{ items: any[], total: number }> {
    const res = await fetch(`${API_BASE_URL}/quotes/calculate-prices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    if (!res.ok) throw new Error('Error calculating quote prices');
    return res.json();
  },

  // Guardar cotización en espera
  async parkQuote(label: string, customerName: string, items: any[], total: number) {
    const res = await fetch(`${API_BASE_URL}/parked-quotes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, customerName, items, total }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Error al guardar cotización');
    }
    return res.json();
  },

  // Listar cotizaciones guardadas
  async getParkedQuotes() {
    const res = await fetch(`${API_BASE_URL}/parked-quotes`);
    if (!res.ok) throw new Error('Error al obtener cotizaciones');
    return res.json();
  },

  // Recuperar una cotización
  async getParkedQuote(id: string) {
    const res = await fetch(`${API_BASE_URL}/parked-quotes/${id}`);
    if (!res.ok) throw new Error('Cotización no encontrada');
    return res.json();
  },

  // Eliminar cotización
  async deleteParkedQuote(id: string) {
    const res = await fetch(`${API_BASE_URL}/parked-quotes/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok && res.status !== 404) {
      throw new Error('Error al eliminar cotización');
    }
  },

  // Calcular precios con Price Tiers (para mostrar en tiempo real)
  async calculateCartPrices(items: any[]): Promise<{ items: any[], total: number }> {
    const res = await fetch(`${API_BASE_URL}/cart/calculate-prices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    if (!res.ok) throw new Error('Error calculating prices');
    return res.json();
  },

  // Checkout final (flujo completo de stock)
  async checkout(saleData: { items: any[], payment_method: string, total: number, customer_id?: string }) {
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
  },

  // --- Dashboard Endpoints ---

  async getDashboardStats() {
    const res = await fetch(`${API_BASE_URL}/dashboard/stats`);
    if (!res.ok) throw new Error('Could not fetch dashboard stats');
    return res.json();
  },

  async getSalesChartData(range: string = 'week', startDate?: string, endDate?: string) {
    let url = `${API_BASE_URL}/dashboard/sales-chart?range=${range}`;
    if (startDate && endDate) {
      url += `&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error('Could not fetch sales chart data');
    return res.json();
  },

  async getTopProducts(range: string = 'week', startDate?: string, endDate?: string) {
    let url = `${API_BASE_URL}/dashboard/top-products?range=${range}`;
    if (startDate && endDate) {
      url += `&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error('Could not fetch top products');
    return res.json();
  },

  async getProfitMarginProducts(range: string = 'week', startDate?: string, endDate?: string) {
    let url = `${API_BASE_URL}/dashboard/profit-margin?range=${range}`;
    if (startDate && endDate) {
      url += `&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error('Could not fetch profit margin data');
    return res.json();
  },

  async getProfitChartData(range: string = 'week', startDate?: string, endDate?: string) {
    let url = `${API_BASE_URL}/dashboard/profit-chart?range=${range}`;
    if (startDate && endDate) {
      url += `&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error('Could not fetch profit chart data');
    return res.json();
  },

  async getProfitSummary(range: string = 'week', startDate?: string, endDate?: string) {
    let url = `${API_BASE_URL}/dashboard/profit-summary?range=${range}`;
    if (startDate && endDate) {
      url += `&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error('Could not fetch profit summary');
    return res.json();
  },

  // Obtener datos del ticket para imprimir
  async getReceipt(saleId: string) {
    const res = await fetch(`${API_BASE_URL}/sales/${saleId}/receipt`);
    if (!res.ok) throw new Error('Receipt not found');
    return res.json();
  },

  async getSalesHistory(filters: Record<string, any>) {
    const queryParams = new URLSearchParams();
    for (const key in filters) {
      if (filters[key] !== null && filters[key] !== '') {
        queryParams.append(key, filters[key]);
      }
    }
    
    const res = await fetch(`${API_BASE_URL}/sales/history?${queryParams.toString()}`);
    if (!res.ok) {
      throw new Error('Could not fetch sales history');
    }
    return res.json();
  },

  // --- Parked Sales ---

  async getParkedSales(): Promise<ParkedSaleSummary[]> {
    const res = await fetch(`${API_BASE_URL}/parked-sales`);
    if (!res.ok) throw new Error('Could not fetch parked sales');
    return res.json();
  },

  async parkSale(label: string, cart: CartSnapshot): Promise<ParkedSaleSummary> {
    const res = await fetch(`${API_BASE_URL}/parked-sales`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, cart }),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not park sale');
    }
    return res.json();
  },

  async getParkedSale(id: string): Promise<CartSnapshot> {
    const res = await fetch(`${API_BASE_URL}/parked-sales/${id}`);
    if (!res.ok) throw new Error('Could not retrieve parked sale');
    return res.json();
  },

  async deleteParkedSale(id: string): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/parked-sales/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
        // It might return 404 if already deleted, which is not a critical client error
        if (res.status === 404) {
            console.warn(`Parked sale ${id} not found for deletion.`);
            return;
        }
        throw new Error('Could not delete parked sale');
    }
    // No content is returned on successful deletion
  },

  // --- Customers ---

  async getCustomers() {
    const res = await fetch(`${API_BASE_URL}/customers`);
    if (!res.ok) throw new Error('Could not fetch customers');
    return res.json();
  },

  async addCustomer(customerData: { name: string; phone: string }) {
    const res = await fetch(`${API_BASE_URL}/customers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(customerData),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not add customer');
    }
    return res.json();
  },

  async searchCustomers(query: string) {
    if (!query) return [];
    const res = await fetch(`${API_BASE_URL}/customers/search?q=${encodeURIComponent(query)}`);
    if (!res.ok) {
      throw new Error('Customer search failed');
    }
    return res.json();
  },

  async getCustomerCreditMovements(customerId: string) {
    const res = await fetch(`${API_BASE_URL}/customers/${customerId}/credit-movements`);
    if (!res.ok) throw new Error('Could not fetch customer credit movements');
    return res.json();
  },

  async addCustomerPayment(customerId: string, amount: number) {
    const res = await fetch(`${API_BASE_URL}/customers/${customerId}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount }),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not add payment');
    }
    return res.json();
  },

  // --- Inventory ---

  async getInventory() {
    const res = await fetch(`${API_BASE_URL}/inventory`);
    if (!res.ok) throw new Error('Could not fetch inventory');
    return res.json();
  },

  async getInventoryDetail(productId: string) {
    const res = await fetch(`${API_BASE_URL}/inventory/${productId}`);
    if (!res.ok) throw new Error('Could not fetch inventory detail');
    return res.json();
  },

  async adjustInventory(adjustmentData: { productId: string, quantity: number, reason: string, comment: string, userId: string }) {
    const res = await fetch(`${API_BASE_URL}/inventory/adjust`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(adjustmentData),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not adjust inventory');
    }
    return res.json();
  },

  // --- Purchasing ---
  async getSuppliers(): Promise<Supplier[]> {
    const res = await fetch(`${API_BASE_URL}/suppliers`);
    if (!res.ok) throw new Error('Could not fetch suppliers');
    return res.json();
  },
  
  async createSupplier(supplierData: Omit<Supplier, 'id'>): Promise<Supplier> {
    const res = await fetch(`${API_BASE_URL}/suppliers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(supplierData),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not create supplier');
    }
    return res.json();
  },

  async updateSupplier(id: string, supplierData: Omit<Supplier, 'id'>): Promise<Supplier> {
    const res = await fetch(`${API_BASE_URL}/suppliers/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(supplierData),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not update supplier');
    }
    return res.json();
  },

  async searchSuppliers(query: string): Promise<Supplier[]> {
    if (!query) return [];
    const res = await fetch(`${API_BASE_URL}/suppliers/search?q=${encodeURIComponent(query)}`);
    if (!res.ok) throw new Error('Could not search suppliers');
    return res.json();
  },

  async getPurchases(): Promise<Purchase[]> {
      const res = await fetch(`${API_BASE_URL}/purchases`);
      if (!res.ok) throw new Error('Could not fetch purchases');
      return res.json();
  },
  
  async getPurchaseById(id: string): Promise<Purchase> {
    const res = await fetch(`${API_BASE_URL}/purchases/${id}`);
    if (!res.ok) throw new Error('Could not fetch purchase');
    return res.json();
  },

  async createPurchase(purchaseData: Omit<Purchase, 'id' | 'status' | 'created_at' | 'posted_at'>): Promise<Purchase> {
    const res = await fetch(`${API_BASE_URL}/purchases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(purchaseData),
    });
     if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not create purchase');
    }
    return res.json();
  },

  async updatePurchase(id: string, purchaseData: Omit<Purchase, 'id' | 'status' | 'created_at' | 'posted_at'>): Promise<Purchase> {
    const res = await fetch(`${API_BASE_URL}/purchases/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(purchaseData),
    });
     if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not update purchase');
    }
    return res.json();
  },

  async deletePurchase(id: string): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/purchases/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok && res.status !== 204) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not delete purchase');
    }
  },

  async postPurchase(id: string): Promise<Purchase> {
    const res = await fetch(`${API_BASE_URL}/purchases/${id}/post`, {
      method: 'POST',
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not post purchase');
    }
    return res.json();
  },
  
  async searchProducts(query: string): Promise<any[]> {
    if (!query) return [];
    const res = await fetch(`${API_BASE_URL}/products/search?q=${encodeURIComponent(query)}`);
    if (!res.ok) throw new Error('Could not search products');
    return res.json();
  },

  // Alias for use in PurchaseForm - same as searchProducts
  async searchProductsForPurchase(query: string): Promise<any[]> {
    if (!query) return [];
    const res = await fetch(`${API_BASE_URL}/products/search?q=${encodeURIComponent(query)}`);
    if (!res.ok) throw new Error('Could not search products');
    return res.json();
  },

  // --- Product Management ---

  async getPresentationTypes(): Promise<{ id: string; name: string; default_factor: number }[]> {
    const res = await fetch(`${API_BASE_URL}/presentation-types`);
    if (!res.ok) throw new Error('Could not fetch presentation types');
    return res.json();
  },

  async createPresentationType(data: { name: string; default_factor?: number }): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/presentation-types`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not create presentation type');
    }
    return res.json();
  },

  async getProductCategories(): Promise<{ id: string; name: string }[]> {
    const res = await fetch(`${API_BASE_URL}/product-categories`);
    if (!res.ok) throw new Error('Could not fetch product categories');
    return res.json();
  },

  async createProductCategory(name: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/product-categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not create product category');
    }
    return res.json();
  },

  async createProduct(productData: {
    name: string;
    sku?: string;
    base_unit?: string;
    stock_min?: number;
    initial_stock?: number;
    category_id?: string;
    presentations: {
      name: string;
      price: number;
      cost?: number;
      factor: number;
      barcode?: string;
    }[];
    price_tiers?: {
      min_qty_base: number;
      price_sale: number;
    }[];
  }): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(productData),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not create product');
    }
    return res.json();
  },

  // --- Product Editing ---

  async updateProduct(productId: string, data: { name?: string; stock_min?: number; base_unit?: string; category_id?: string }): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/products/${productId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not update product');
    }
    return res.json();
  },

  async updateProductStock(productId: string, new_stock: number, reason?: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/products/${productId}/stock`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ new_stock, reason }),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not update stock');
    }
    return res.json();
  },

  // --- Price Tiers ---

  async getPriceTiers(productId: string): Promise<any[]> {
    const res = await fetch(`${API_BASE_URL}/products/${productId}/price-tiers`);
    if (!res.ok) throw new Error('Could not fetch price tiers');
    return res.json();
  },

  async createPriceTier(productId: string, data: { min_qty_base: number; price_sale: number; priority?: number; is_active?: boolean }): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/products/${productId}/price-tiers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not create price tier');
    }
    return res.json();
  },

  async updatePriceTier(tierId: string, data: { min_qty_base?: number; price_sale?: number; priority?: number; is_active?: boolean }): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/price-tiers/${tierId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not update price tier');
    }
    return res.json();
  },

  async deletePriceTier(tierId: string): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/price-tiers/${tierId}`, {
      method: 'DELETE',
    });
    if (!res.ok && res.status !== 204) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not delete price tier');
    }
  },

  // --- Presentations ---

  async updatePresentation(presentationId: string, data: { presentation_name?: string; price_sale?: number; cost_price?: number; conversion_factor?: number; barcode?: string }): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/presentations/${presentationId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not update presentation');
    }
    return res.json();
  },

  async createPresentation(productId: string, data: { presentation_name: string; price_sale?: number; cost_price?: number; conversion_factor?: number; barcode?: string }): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/products/${productId}/presentations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not create presentation');
    }
    return res.json();
  },

  async deletePresentation(presentationId: string): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/presentations/${presentationId}`, {
      method: 'DELETE',
    });
    if (!res.ok && res.status !== 204) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Could not delete presentation');
    }
  }
};
