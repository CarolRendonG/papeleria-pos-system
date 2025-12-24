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
  paymentMethod: 'cash' | 'card' | 'transfer';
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
  id: string;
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
