export type UnitPresentation = {
  id: string;
  name: string; // e.g., "Caja", "Paquete", "Pieza"
  factor: number; // e.g., 12 units per box
  price: number;
  barcode: string;
};

export type Product = {
  id: string;
  sku: string;
  name: string;
  baseUnit: string; // e.g., "Pieza"
  stockInBaseUnits: number;
  minStock: number;
  presentations: UnitPresentation[];
  category: string;
};

export type CartItem = {
  productId: string;
  presentationId: string;
  productName: string;
  presentationName: string;
  quantity: number;
  pricePerUnit: number;
  total: number;
  factor: number;
};

export type SaleRecord = {
  id: string;
  timestamp: Date;
  items: CartItem[];
  total: number;
  paymentMethod: 'cash' | 'card' | 'transfer' | 'credit';
  status: 'pending' | 'synced';
};

export type SyncQueueItem = {
  id: string;
  type: 'sale' | 'inventory_adjustment' | 'customer_update' | 'text_import';
  payload: any;
  status: 'pending' | 'failed' | 'processing';
  attempts: number;
};

export type ImportLine = {
  id:string;
  rawText: string;
  qty: number;
  matchedProductId?: string;
  matchedPresentationId?: string;
  confidence: number;
  status: 'pending' | 'confirmed' | 'skipped';
};

export type ImportSession = {
  id: string;
  originalText: string;
  lines: ImportLine[];
  status: 'draft' | 'completed';
};

export type SyncStatus = 'synced' | 'pending' | 'offline';

export type SaleData = {
  sale: {
    id: number;
    folio: string;
    created_at: string;
    total: string;
    payment_method: string;
    store_name: string;
    address: string;
    phone: string;
  };
  items: {
    description_snapshot: string;
    qty: number;
    unit_price: string;
    subtotal: string;
  }[];
  payment: {
    amount: string;
  };
};

export type SnapshotCartItem = {
  productId: string;
  presentationId: string;
  productName: string;
  presentationName: string;
  quantity: number;
  pricePerUnit: number;
  factor: number;
};

export type CartSnapshot = {
  items: SnapshotCartItem[];
  total: number;
};

export type ParkedSaleSummary = {
  id: string;
  label: string | null;
  created_at: string;
};

export type Customer = {
  id: string;
  name: string;
  phone?: string;
  total_purchases?: number;
};

// --- Purchasing Module Types ---

export type Supplier = {
    id: string;
    name: string;
    contact_person?: string;
    phone?: string;
    observations?: string;
    created_at?: string;
    updated_at?: string;
}

export type PurchaseStatus = 'DRAFT' | 'POSTED' | 'CANCELLED';

export type PurchaseLine = {
    id: string;
    purchase_id: string;
    product_presentation_id: string;
    quantity: number;
    cost_price?: number;
    conversion_factor_snapshot: number;
    presentation_name_snapshot: string;
}

export type Purchase = {
    id: string;
    supplier_id?: string;
    store_id: string;
    purchase_date: string;
    external_ref?: string;
    comments?: string;
    status: PurchaseStatus;
    created_at: string;
    posted_at?: string;
    supplier_name?: string; // from JOIN
    lines?: PurchaseLine[];
    line_count?: number;
}
