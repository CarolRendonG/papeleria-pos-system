
import React, { useState, useRef, useEffect } from 'react';
import { ICONS } from '../constants';
import { apiService } from '../services/apiService';

interface Suggestion {
  presentation_id: string;
  product_name: string;
  presentation_name: string;
  price: number;
  score: number;
}

interface SearchResult {
  product_id: string;
  product_name: string;
  presentation_id: string;
  presentation_name: string;
  price: number;
  barcode: string;
}

interface AnalyzedLine {
  id: string;
  rawText: string;
  qty: number;
  suggestions: Suggestion[];
  match: Suggestion | null;
  confidence: number;
  status: 'pending' | 'confirmed' | 'skipped';
  selectedSuggestion: Suggestion | null;
}

interface QuoteItem {
  presentationId: string;
  productId?: string;
  productName: string;
  presentationName: string;
  quantity: number;
  unitPrice: number;
  originalPrice?: number;
  total: number;
  factor?: number;
  hasTierDiscount?: boolean;
}

interface ParkedQuote {
  id: string;
  label: string;
  customerName: string;
  itemCount: number;
  total: number;
  created_at: string;
}

interface SchoolListImportProps {
  onSendToCart?: (items: any[]) => void;
}

const SchoolListImport: React.FC<SchoolListImportProps> = ({ onSendToCart }) => {
  const [inputText, setInputText] = useState('');
  const [lines, setLines] = useState<AnalyzedLine[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showQuotePreview, setShowQuotePreview] = useState(false);
  const [quoteFormat, setQuoteFormat] = useState<'ticket' | 'a4'>('ticket');
  const [customerName, setCustomerName] = useState('');
  const printRef = useRef<HTMLDivElement>(null);

  // Price tier calculated items
  const [calculatedItems, setCalculatedItems] = useState<QuoteItem[]>([]);
  const [calculatedTotal, setCalculatedTotal] = useState(0);
  const [isCalculating, setIsCalculating] = useState(false);

  // Manual search state
  const [searchingLineId, setSearchingLineId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Parked quotes state
  const [parkedQuotes, setParkedQuotes] = useState<ParkedQuote[]>([]);
  const [showParkedQuotes, setShowParkedQuotes] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Load parked quotes on mount
  useEffect(() => {
    loadParkedQuotes();
  }, []);

  const loadParkedQuotes = async () => {
    try {
      const quotes = await apiService.getParkedQuotes();
      setParkedQuotes(quotes);
    } catch (err) {
      console.error('Error loading parked quotes:', err);
    }
  };

  // Focus search input when modal opens
  useEffect(() => {
    if (searchingLineId && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [searchingLineId]);

  // Debounced search
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(`http://localhost:3001/api/products/search?q=${encodeURIComponent(searchQuery)}`);
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data);
        }
      } catch (err) {
        console.error('Search error:', err);
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Calculate prices with price_tiers when confirmed items change
  useEffect(() => {
    const confirmedLines = lines.filter(l => l.status === 'confirmed' && l.selectedSuggestion);
    if (confirmedLines.length === 0) {
      setCalculatedItems([]);
      setCalculatedTotal(0);
      return;
    }

    const calculatePrices = async () => {
      setIsCalculating(true);
      try {
        const items = confirmedLines.map(line => ({
          presentationId: line.selectedSuggestion!.presentation_id,
          quantity: line.qty
        }));

        const result = await apiService.calculateQuotePrices(items);
        setCalculatedItems(result.items);
        setCalculatedTotal(result.total);
      } catch (err) {
        console.error('Error calculating prices:', err);
        // Fallback to simple calculation
        const simpleItems = confirmedLines.map(line => ({
          presentationId: line.selectedSuggestion!.presentation_id,
          productName: line.selectedSuggestion!.product_name,
          presentationName: line.selectedSuggestion!.presentation_name,
          quantity: line.qty,
          unitPrice: Number(line.selectedSuggestion!.price),
          total: line.qty * Number(line.selectedSuggestion!.price)
        }));
        setCalculatedItems(simpleItems);
        setCalculatedTotal(simpleItems.reduce((sum, item) => sum + item.total, 0));
      } finally {
        setIsCalculating(false);
      }
    };

    calculatePrices();
  }, [lines]);

  const processList = async () => {
    if (!inputText.trim()) return;
    setIsProcessing(true);

    try {
      const results = await apiService.analyzeSchoolList(inputText);
      const processedLines = results.map((line: any) => ({
        ...line,
        selectedSuggestion: line.match,
        status: line.match ? 'pending' : 'skipped'
      }));
      setLines(processedLines);
    } catch (err) {
      alert("Error al conectar con el motor de búsqueda local.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSuggestionChange = (lineId: string, presentationId: string) => {
    setLines(prev => prev.map(line => {
      if (line.id !== lineId) return line;
      const newSelection = line.suggestions.find(s => s.presentation_id === presentationId) || null;
      return {
        ...line,
        selectedSuggestion: newSelection,
        status: newSelection ? 'pending' : 'skipped'
      };
    }));
  };

  const handleQtyChange = (lineId: string, newQty: number) => {
    if (newQty < 1) newQty = 1;
    if (newQty > 9999) newQty = 9999;
    setLines(prev => prev.map(line =>
      line.id === lineId ? { ...line, qty: newQty } : line
    ));
  };

  const toggleLineConfirm = (lineId: string) => {
    setLines(prev => prev.map(line => {
      if (line.id !== lineId || !line.selectedSuggestion) return line;
      return {
        ...line,
        status: line.status === 'confirmed' ? 'pending' : 'confirmed'
      };
    }));
  };

  const confirmAll = () => {
    setLines(prev => prev.map(line => ({
      ...line,
      status: line.selectedSuggestion ? 'confirmed' : 'skipped'
    })));
  };

  const openManualSearch = (lineId: string) => {
    setSearchingLineId(lineId);
    setSearchQuery('');
    setSearchResults([]);
  };

  const selectManualProduct = (result: SearchResult) => {
    if (!searchingLineId) return;

    const newSuggestion: Suggestion = {
      presentation_id: result.presentation_id,
      product_name: result.product_name,
      presentation_name: result.presentation_name,
      price: Number(result.price),
      score: 1
    };

    setLines(prev => prev.map(line => {
      if (line.id !== searchingLineId) return line;
      return {
        ...line,
        suggestions: [newSuggestion, ...line.suggestions],
        selectedSuggestion: newSuggestion,
        status: 'pending'
      };
    }));

    setSearchingLineId(null);
    setSearchQuery('');
    setSearchResults([]);
  };

  const openQuotePreview = (format: 'ticket' | 'a4') => {
    if (calculatedItems.length === 0) {
      alert('No hay productos confirmados para cotizar.');
      return;
    }
    setQuoteFormat(format);
    setShowQuotePreview(true);
  };

  const saveQuote = async () => {
    if (calculatedItems.length === 0) {
      alert('No hay productos confirmados para guardar.');
      return;
    }

    setIsSaving(true);
    try {
      await apiService.parkQuote(
        `Cotización - ${customerName || 'Sin nombre'}`,
        customerName,
        calculatedItems,
        calculatedTotal
      );
      alert('Cotización guardada exitosamente');
      loadParkedQuotes();
    } catch (err: any) {
      alert(err.message || 'Error al guardar la cotización');
    } finally {
      setIsSaving(false);
    }
  };

  const restoreQuote = async (quote: ParkedQuote) => {
    try {
      const data = await apiService.getParkedQuote(quote.id);
      setCustomerName(data.customerName || '');
      setCalculatedItems(data.items || []);
      setCalculatedTotal(data.total || 0);

      // Convert to lines format for editing
      const restoredLines = data.items.map((item: QuoteItem, idx: number) => ({
        id: crypto.randomUUID(),
        rawText: `${item.quantity} ${item.productName}`,
        qty: item.quantity,
        suggestions: [{
          presentation_id: item.presentationId,
          product_name: item.productName,
          presentation_name: item.presentationName,
          price: item.unitPrice,
          score: 1
        }],
        match: null,
        confidence: 1,
        status: 'confirmed' as const,
        selectedSuggestion: {
          presentation_id: item.presentationId,
          product_name: item.productName,
          presentation_name: item.presentationName,
          price: item.unitPrice,
          score: 1
        }
      }));

      setLines(restoredLines);
      setShowParkedQuotes(false);
    } catch (err) {
      alert('Error al recuperar la cotización');
    }
  };

  const deleteQuote = async (id: string) => {
    if (!confirm('¿Eliminar esta cotización?')) return;
    try {
      await apiService.deleteParkedQuote(id);
      loadParkedQuotes();
    } catch (err) {
      alert('Error al eliminar la cotización');
    }
  };

  const sendToCart = async (quote?: ParkedQuote) => {
    let itemsToSend = calculatedItems;

    if (quote) {
      try {
        const data = await apiService.getParkedQuote(quote.id);
        itemsToSend = data.items || [];
        // Delete the quote after sending to cart
        await apiService.deleteParkedQuote(quote.id);
        loadParkedQuotes();
        setShowParkedQuotes(false);
      } catch (err) {
        alert('Error al recuperar la cotización');
        return;
      }
    }

    if (itemsToSend.length === 0) {
      alert('No hay productos para enviar al carrito.');
      return;
    }

    // Store in localStorage for POS to pick up
    localStorage.setItem('pendingCartItems', JSON.stringify(itemsToSend));

    // Clear current quote
    clearAll();

    // Navigate to POS
    if (onSendToCart) {
      onSendToCart(itemsToSend);
    }
  };

  const printQuote = () => {
    const items = calculatedItems;
    const total = calculatedTotal;
    const quoteNumber = `COT-${Date.now().toString().slice(-8)}`;
    const date = new Date().toLocaleDateString('es-MX', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
    const time = new Date().toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit'
    });

    const isTicket = quoteFormat === 'ticket';

    const html = isTicket ? `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Cotización</title>
  <style>
    @media print {
      body { width: 80mm; margin: 0; }
      @page { margin: 0; }
    }
    body {
      font-family: monospace;
      font-size: 12px;
      padding: 10px;
      max-width: 80mm;
    }
    .center { text-align: center; }
    .line { border-top: 1px dashed #000; margin: 8px 0; }
    .row { display: flex; justify-content: space-between; margin: 4px 0; }
    .item { margin: 6px 0; }
    .item-name { font-weight: bold; }
    .item-detail { font-size: 11px; color: #555; padding-left: 10px; }
    .total-row { font-size: 14px; font-weight: bold; }
    .quote-badge {
      background: #000;
      color: #fff;
      padding: 4px 12px;
      display: inline-block;
      margin: 8px 0;
      font-weight: bold;
    }
    .discount { color: #16a34a; font-size: 10px; }
    .validity { font-size: 10px; color: #666; margin-top: 10px; }
  </style>
</head>
<body onload="window.print();">
  <div class="center">
    <img src="/logo.jpeg" style="max-width: 80px; margin-bottom: 5px;" onerror="this.style.display='none'" />
    <strong>Papelería Yair</strong><br/>
    <span style="font-size: 10px;">
      Prof. Narno Arcos Taquillo 30, Las Cuevitas<br/>
      39049 Chilpancingo, Guerrero.
    </span>
  </div>

  <div class="center">
    <span class="quote-badge">COTIZACIÓN</span>
  </div>

  <div class="row" style="font-size: 10px;">
    <span>${quoteNumber}</span>
    <span>${date}</span>
  </div>
  ${customerName ? `<div style="font-size: 11px;"><strong>Cliente:</strong> ${customerName}</div>` : ''}

  <div class="line"></div>

  ${items.map(item => `
    <div class="item">
      <div class="row">
        <span class="item-name">${item.quantity}x ${item.productName}</span>
        <span>$${item.total.toFixed(2)}</span>
      </div>
      <div class="item-detail">
        ${item.presentationName} @ $${item.unitPrice.toFixed(2)} c/u
        ${item.hasTierDiscount ? '<span class="discount"> (Precio mayoreo)</span>' : ''}
      </div>
    </div>
  `).join('')}

  <div class="line"></div>

  <div class="row total-row">
    <span>TOTAL COTIZADO:</span>
    <span>$${total.toFixed(2)}</span>
  </div>

  <div class="line"></div>

  <div class="center validity">
    <p><strong>*** ESTO NO ES UN TICKET DE VENTA ***</strong></p>
    <p>Cotización válida por 7 días</p>
    <p>Precios sujetos a disponibilidad</p>
    <p style="margin-top: 8px;">¡Gracias por su preferencia!</p>
  </div>
</body>
</html>
` : `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Cotización</title>
  <style>
    @media print {
      @page { size: A4; margin: 20mm; }
    }
    body {
      font-family: 'Segoe UI', Arial, sans-serif;
      font-size: 12px;
      color: #333;
      max-width: 210mm;
      margin: 0 auto;
      padding: 20px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 3px solid #1a1a1a;
      padding-bottom: 20px;
      margin-bottom: 30px;
    }
    .logo-section { display: flex; align-items: center; gap: 15px; }
    .logo-section img { max-width: 80px; }
    .company-name { font-size: 24px; font-weight: bold; color: #1a1a1a; }
    .company-info { font-size: 11px; color: #666; }
    .quote-info {
      text-align: right;
      background: #F9F6F1;
      padding: 15px;
      border-radius: 8px;
      border: 1px solid #D4A574;
    }
    .quote-number {
      font-size: 18px;
      font-weight: bold;
      color: #B8860B;
    }
    .quote-badge {
      background: #1a1a1a;
      color: #D4A574;
      padding: 4px 12px;
      border-radius: 4px;
      font-size: 10px;
      font-weight: bold;
      display: inline-block;
      margin-bottom: 8px;
    }
    .customer-section {
      background: #F9F6F1;
      padding: 15px;
      border-radius: 8px;
      margin-bottom: 25px;
      border: 1px solid #E8DFD4;
    }
    .customer-section h3 {
      margin: 0 0 10px 0;
      font-size: 14px;
      color: #B8860B;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
    }
    thead {
      background: #1a1a1a;
      color: #D4A574;
    }
    th {
      padding: 12px;
      text-align: left;
      font-weight: 600;
    }
    th:last-child, td:last-child { text-align: right; }
    th:nth-child(2), td:nth-child(2) { text-align: center; }
    th:nth-child(3), td:nth-child(3) { text-align: right; }
    td {
      padding: 12px;
      border-bottom: 1px solid #E5E7EB;
    }
    tbody tr:hover { background: #F9FAFB; }
    .product-name { font-weight: 600; }
    .product-presentation { font-size: 11px; color: #666; }
    .discount-badge { background: #dcfce7; color: #16a34a; padding: 2px 6px; border-radius: 4px; font-size: 9px; margin-left: 5px; }
    .totals-section {
      display: flex;
      justify-content: flex-end;
      margin-bottom: 30px;
    }
    .totals-box {
      background: #F3F4F6;
      padding: 20px;
      border-radius: 8px;
      min-width: 250px;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 8px 0;
      border-bottom: 1px solid #E5E7EB;
    }
    .total-row.final {
      border-bottom: none;
      font-size: 18px;
      font-weight: bold;
      color: #B8860B;
      padding-top: 12px;
    }
    .terms {
      background: #FEF3C7;
      border: 1px solid #F59E0B;
      border-radius: 8px;
      padding: 15px;
      margin-bottom: 20px;
    }
    .terms h4 {
      margin: 0 0 10px 0;
      color: #B45309;
      font-size: 12px;
    }
    .terms ul {
      margin: 0;
      padding-left: 20px;
      font-size: 11px;
      color: #92400E;
    }
    .terms li { margin: 4px 0; }
    .footer {
      text-align: center;
      padding-top: 20px;
      border-top: 1px solid #E5E7EB;
      color: #666;
      font-size: 11px;
    }
    .watermark {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-45deg);
      font-size: 100px;
      color: rgba(184, 134, 11, 0.08);
      font-weight: bold;
      pointer-events: none;
      z-index: -1;
    }
  </style>
</head>
<body onload="window.print();">
  <div class="watermark">COTIZACIÓN</div>

  <div class="header">
    <div class="logo-section">
      <img src="/logo.jpeg" onerror="this.style.display='none'" />
      <div>
        <div class="company-name">Papelería Yair</div>
        <div class="company-info">
          Prof. Narno Arcos Taquillo 30, Las Cuevitas<br/>
          39049 Chilpancingo, Guerrero<br/>
        </div>
      </div>
    </div>
    <div class="quote-info">
      <span class="quote-badge">COTIZACIÓN</span>
      <div class="quote-number">${quoteNumber}</div>
      <div style="font-size: 11px; color: #666;">
        Fecha: ${date}<br/>
        Hora: ${time}
      </div>
    </div>
  </div>

  ${customerName ? `
  <div class="customer-section">
    <h3>Datos del Cliente</h3>
    <strong>${customerName}</strong>
  </div>
  ` : ''}

  <table>
    <thead>
      <tr>
        <th>Descripción</th>
        <th>Cant.</th>
        <th>P. Unit.</th>
        <th>Importe</th>
      </tr>
    </thead>
    <tbody>
      ${items.map((item, idx) => `
        <tr>
          <td>
            <div class="product-name">
              ${item.productName}
              ${item.hasTierDiscount ? '<span class="discount-badge">MAYOREO</span>' : ''}
            </div>
            <div class="product-presentation">${item.presentationName}</div>
          </td>
          <td>${item.quantity}</td>
          <td>$${item.unitPrice.toFixed(2)}</td>
          <td>$${item.total.toFixed(2)}</td>
        </tr>
      `).join('')}
    </tbody>
  </table>

  <div class="totals-section">
    <div class="totals-box">
      <div class="total-row">
        <span>Subtotal:</span>
        <span>$${total.toFixed(2)}</span>
      </div>
      <div class="total-row final">
        <span>TOTAL:</span>
        <span>$${total.toFixed(2)}</span>
      </div>
    </div>
  </div>

  <div class="terms">
    <h4>CONDICIONES DE LA COTIZACIÓN</h4>
    <ul>
      <li>Esta cotización tiene una vigencia de <strong>7 días</strong> a partir de la fecha de emisión.</li>
      <li>Los precios están sujetos a disponibilidad de inventario.</li>
      <li>Este documento <strong>NO ES UN COMPROBANTE DE VENTA</strong>.</li>
    </ul>
  </div>

  <div class="footer">
    <p><strong>¡Gracias por su preferencia!</strong></p>
    <p>Para cualquier aclaración, comuníquese con nosotros.</p>
  </div>
</body>
</html>
`;

    const win = window.open('', 'PRINT_QUOTE', 'width=800,height=600');
    if (win) {
      win.document.write(html);
      win.document.close();
    } else {
      alert('Por favor permita las ventanas emergentes para imprimir.');
    }
  };

  const clearAll = () => {
    setInputText('');
    setLines([]);
    setCustomerName('');
    setCalculatedItems([]);
    setCalculatedTotal(0);
  };

  const confirmedCount = lines.filter(l => l.status === 'confirmed').length;
  const pendingCount = lines.filter(l => l.status === 'pending').length;
  const skippedCount = lines.filter(l => l.status === 'skipped').length;
  const hasDiscount = calculatedItems.some(item => item.hasTierDiscount);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header with parked quotes button */}
      <div className="flex justify-between items-center">
        <div></div>
        <button
          onClick={() => setShowParkedQuotes(true)}
          className="px-4 py-2 bg-white border rounded-lg text-sm font-medium hover:bg-gray-50 transition-all flex items-center gap-2"
        >
          <svg className="w-5 h-5 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
          Cotizaciones Guardadas
          {parkedQuotes.length > 0 && (
            <span className="bg-indigo-600 text-white text-xs px-2 py-0.5 rounded-full">
              {parkedQuotes.length}
            </span>
          )}
        </button>
      </div>

      {/* Input Section */}
      <div className="bg-white p-8 rounded-2xl shadow-sm border">
        <div className="flex justify-between items-start mb-2">
          <h2 className="text-2xl font-black text-gray-800 tracking-tight">
            Cotizar Lista
          </h2>
          {lines.length > 0 && (
            <button
              onClick={clearAll}
              className="text-sm text-gray-500 hover:text-red-500 transition-colors"
            >
              Limpiar todo
            </button>
          )}
        </div>
        <p className="text-gray-500 mb-6 text-sm">
          Pega la lista de la mamá (papel o WhatsApp). El sistema buscará coincidencias y tú confirmas cada una.
        </p>

        <div className="space-y-4">
          <textarea
            className="w-full h-48 p-4 bg-gray-50 border rounded-xl font-mono text-sm focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
            placeholder="Ejemplo:&#10;2 cuadernos cuadro chico norma&#10;1 resistol&#10;3 lapices mirado&#10;1 caja de colores 12"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
          />
          <button
            onClick={processList}
            disabled={!inputText.trim() || isProcessing}
            className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isProcessing ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
            ) : (
              <ICONS.AI />
            )}
            {isProcessing ? 'BUSCANDO COINCIDENCIAS...' : 'BUSCAR PRODUCTOS'}
          </button>
        </div>
      </div>

      {/* Results Section */}
      {lines.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border overflow-hidden">
          {/* Header with stats */}
          <div className="p-4 bg-gray-50 border-b flex justify-between items-center flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <h3 className="font-bold text-gray-700">Resultados</h3>
              <div className="flex gap-2 text-xs">
                <span className="px-2 py-1 bg-green-100 text-green-700 rounded-full font-bold">
                  {confirmedCount} confirmados
                </span>
                <span className="px-2 py-1 bg-yellow-100 text-yellow-700 rounded-full font-bold">
                  {pendingCount} pendientes
                </span>
                {skippedCount > 0 && (
                  <span className="px-2 py-1 bg-red-100 text-red-700 rounded-full font-bold">
                    {skippedCount} sin match
                  </span>
                )}
              </div>
            </div>
            <button
              onClick={confirmAll}
              className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg text-sm font-bold hover:bg-gray-300 transition-all"
            >
              Confirmar Todos
            </button>
          </div>

          {/* Lines */}
          <div className="divide-y max-h-[400px] overflow-y-auto">
            {lines.map((line) => (
              <div
                key={line.id}
                className={`p-4 transition-all ${
                  line.status === 'confirmed' ? 'bg-green-50' :
                  line.status === 'skipped' ? 'bg-red-50/50' : ''
                }`}
              >
                <div className="flex items-start gap-4">
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-gray-400 uppercase">Lista original:</span>
                      <span className="font-mono text-sm bg-gray-100 px-2 py-1 rounded">
                        {line.rawText}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-gray-400 uppercase">Producto:</span>
                      {line.suggestions.length > 0 ? (
                        <select
                          value={line.selectedSuggestion?.presentation_id || ''}
                          onChange={(e) => handleSuggestionChange(line.id, e.target.value)}
                          className={`flex-1 min-w-[200px] max-w-md px-3 py-2 border rounded-lg text-sm font-medium focus:ring-2 focus:ring-indigo-500 outline-none ${
                            line.status === 'confirmed' ? 'bg-green-100 border-green-300' : 'bg-white'
                          }`}
                        >
                          <option value="">-- No seleccionar --</option>
                          {line.suggestions.map((sug) => {
                            // Show calculated price if available, otherwise base price
                            const calcItem = calculatedItems.find(ci => ci.presentationId === sug.presentation_id);
                            const displayPrice = calcItem?.unitPrice ?? Number(sug.price);
                            return (
                              <option key={sug.presentation_id} value={sug.presentation_id}>
                                {sug.product_name} - {sug.presentation_name} (${displayPrice.toFixed(2)}) [{Math.round(Number(sug.score) * 100)}%]
                              </option>
                            );
                          })}
                        </select>
                      ) : (
                        <span className="text-red-500 text-sm font-medium">
                          Sin coincidencias
                        </span>
                      )}
                      <button
                        onClick={() => openManualSearch(line.id)}
                        className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg text-sm font-medium transition-all flex items-center gap-1"
                        title="Buscar producto manualmente"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                        Buscar
                      </button>
                    </div>

                    {line.selectedSuggestion && line.status === 'confirmed' && (() => {
                      // Find calculated item to show tier pricing
                      const calcItem = calculatedItems.find(
                        ci => ci.presentationId === line.selectedSuggestion?.presentation_id
                      );
                      const originalPrice = Number(line.selectedSuggestion.price);
                      const finalPrice = calcItem?.unitPrice ?? originalPrice;
                      const hasDiscount = calcItem?.hasTierDiscount || false;
                      const finalTotal = calcItem?.total ?? (line.qty * originalPrice);

                      return (
                        <div className="flex items-center gap-4 text-sm">
                          <span className="text-gray-500">
                            {line.qty} x
                            {hasDiscount ? (
                              <>
                                <span className="line-through text-gray-400 ml-1">${originalPrice.toFixed(2)}</span>
                                <span className="text-green-600 font-bold ml-1">${finalPrice.toFixed(2)}</span>
                              </>
                            ) : (
                              <span className="ml-1">${originalPrice.toFixed(2)}</span>
                            )}
                            {' '}=
                          </span>
                          <span className={`font-bold ${hasDiscount ? 'text-green-600' : 'text-indigo-600'}`}>
                            ${finalTotal.toFixed(2)}
                          </span>
                          {hasDiscount && (
                            <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded font-bold">
                              MAYOREO
                            </span>
                          )}
                        </div>
                      );
                    })()}
                    {line.selectedSuggestion && line.status !== 'confirmed' && (
                      <div className="flex items-center gap-4 text-sm">
                        <span className="text-gray-500">
                          {line.qty} x ${Number(line.selectedSuggestion.price).toFixed(2)} =
                        </span>
                        <span className="font-bold text-indigo-600">
                          ${(line.qty * Number(line.selectedSuggestion.price)).toFixed(2)}
                        </span>
                        <span className="text-xs text-gray-400 italic">(confirma para ver precio mayoreo)</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-center">
                      <p className="text-[10px] text-gray-400 font-bold uppercase mb-1">Cant.</p>
                      <input
                        type="number"
                        min="1"
                        max="9999"
                        value={line.qty}
                        onChange={(e) => handleQtyChange(line.id, parseInt(e.target.value) || 1)}
                        className="w-16 px-2 py-1 text-center font-bold text-lg border rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </div>
                    <button
                      onClick={() => toggleLineConfirm(line.id)}
                      disabled={!line.selectedSuggestion}
                      className={`p-3 rounded-xl border-2 transition-all ${
                        line.status === 'confirmed'
                          ? 'bg-green-500 border-green-500 text-white shadow-lg shadow-green-200'
                          : line.selectedSuggestion
                            ? 'border-gray-300 text-gray-400 hover:border-green-400 hover:text-green-500'
                            : 'border-gray-200 text-gray-200 cursor-not-allowed'
                      }`}
                      title={line.status === 'confirmed' ? 'Click para desconfirmar' : 'Click para confirmar'}
                    >
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Footer with quote actions */}
          {confirmedCount > 0 && (
            <div className="p-4 bg-gradient-to-r from-indigo-50 to-purple-50 border-t">
              <div className="mb-4">
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">
                  Nombre del cliente (opcional)
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ej: María García"
                  className="w-full max-w-xs px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div className="flex justify-between items-center flex-wrap gap-4">
                <div>
                  <p className="text-sm text-gray-600">
                    <span className="font-bold">{confirmedCount}</span> productos en la cotización
                    {hasDiscount && (
                      <span className="ml-2 text-green-600 text-xs font-bold bg-green-100 px-2 py-0.5 rounded">
                        Incluye precio mayoreo
                      </span>
                    )}
                  </p>
                  <div className="flex items-center gap-2">
                    <p className="text-2xl font-black text-indigo-600">
                      Total: ${calculatedTotal.toFixed(2)}
                    </p>
                    {isCalculating && (
                      <div className="w-4 h-4 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
                    )}
                  </div>
                </div>

                <div className="flex gap-2 flex-wrap">
                  {/* Save quote */}
                  <button
                    onClick={saveQuote}
                    disabled={isSaving}
                    className="px-4 py-3 bg-white border-2 border-gray-300 text-gray-700 rounded-xl font-bold hover:bg-gray-50 transition-all flex items-center gap-2"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
                    </svg>
                    Guardar
                  </button>

                  {/* Print ticket */}
                  <button
                    onClick={() => openQuotePreview('ticket')}
                    className="px-4 py-3 bg-white border-2 border-indigo-600 text-indigo-600 rounded-xl font-bold hover:bg-indigo-50 transition-all flex items-center gap-2"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    Ticket
                  </button>

                  {/* Print A4 */}
                  <button
                    onClick={() => openQuotePreview('a4')}
                    className="px-4 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all flex items-center gap-2"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                    </svg>
                    Nota A4
                  </button>

                  {/* Send to cart */}
                  <button
                    onClick={() => sendToCart()}
                    className="px-4 py-3 bg-green-600 text-white rounded-xl font-bold hover:bg-green-700 transition-all flex items-center gap-2 shadow-lg shadow-green-200"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                    Enviar a Venta
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Manual Search Modal */}
      {searchingLineId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="p-4 border-b bg-gray-50 flex justify-between items-center">
              <h3 className="font-bold text-lg">Buscar Producto</h3>
              <button
                onClick={() => setSearchingLineId(null)}
                className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-4">
              <div className="relative">
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Escribe el nombre del producto..."
                  className="w-full px-4 py-3 pl-10 border rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                />
                <svg className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                {isSearching && (
                  <div className="absolute right-3 top-1/2 -translate-y-1/2">
                    <div className="w-5 h-5 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
                  </div>
                )}
              </div>

              <div className="mt-4 max-h-[300px] overflow-y-auto">
                {searchResults.length === 0 && searchQuery && !isSearching && (
                  <p className="text-center text-gray-500 py-8">
                    No se encontraron productos
                  </p>
                )}
                {searchResults.length === 0 && !searchQuery && (
                  <p className="text-center text-gray-400 py-8">
                    Escribe para buscar productos
                  </p>
                )}
                {searchResults.map((result) => (
                  <button
                    key={result.presentation_id}
                    onClick={() => selectManualProduct(result)}
                    className="w-full p-3 text-left hover:bg-indigo-50 rounded-lg transition-all border-b last:border-b-0"
                  >
                    <div className="font-medium text-gray-800">{result.product_name}</div>
                    <div className="flex justify-between items-center mt-1">
                      <span className="text-sm text-gray-500">{result.presentation_name}</span>
                      <span className="font-bold text-indigo-600">${Number(result.price).toFixed(2)}</span>
                    </div>
                    {result.barcode && (
                      <div className="text-xs text-gray-400 mt-1">Código: {result.barcode}</div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Parked Quotes Modal */}
      {showParkedQuotes && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden">
            <div className="p-4 border-b bg-gray-50 flex justify-between items-center">
              <h3 className="font-bold text-lg">Cotizaciones Guardadas</h3>
              <button
                onClick={() => setShowParkedQuotes(false)}
                className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-4 max-h-[400px] overflow-y-auto">
              {parkedQuotes.length === 0 ? (
                <p className="text-center text-gray-500 py-8">
                  No hay cotizaciones guardadas
                </p>
              ) : (
                <div className="space-y-3">
                  {parkedQuotes.map((quote) => (
                    <div
                      key={quote.id}
                      className="p-4 border rounded-xl hover:bg-gray-50 transition-all"
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-bold text-gray-800">{quote.label}</p>
                          {quote.customerName && (
                            <p className="text-sm text-gray-500">Cliente: {quote.customerName}</p>
                          )}
                          <p className="text-xs text-gray-400 mt-1">
                            {new Date(quote.created_at).toLocaleString()} • {quote.itemCount} productos
                          </p>
                        </div>
                        <p className="text-lg font-bold text-indigo-600">
                          ${Number(quote.total).toFixed(2)}
                        </p>
                      </div>
                      <div className="flex gap-2 mt-3">
                        <button
                          onClick={() => restoreQuote(quote)}
                          className="flex-1 px-3 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200 transition-all flex items-center justify-center gap-1"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                          Editar
                        </button>
                        <button
                          onClick={() => sendToCart(quote)}
                          className="flex-1 px-3 py-2 bg-green-600 text-white rounded-lg text-sm font-bold hover:bg-green-700 transition-all flex items-center justify-center gap-1"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                          </svg>
                          A Venta
                        </button>
                        <button
                          onClick={() => deleteQuote(quote.id)}
                          className="px-3 py-2 bg-red-100 text-red-600 rounded-lg text-sm font-medium hover:bg-red-200 transition-all"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Quote Preview Modal */}
      {showQuotePreview && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-4 border-b flex justify-between items-center bg-gray-50">
              <div>
                <h3 className="font-bold text-lg">Vista previa de cotización</h3>
                <p className="text-sm text-gray-500">
                  Formato: {quoteFormat === 'ticket' ? 'Ticket (80mm)' : 'Nota A4'}
                </p>
              </div>
              <button
                onClick={() => setShowQuotePreview(false)}
                className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-auto p-6 bg-gray-100">
              <div
                ref={printRef}
                className={`bg-white shadow-lg mx-auto ${quoteFormat === 'ticket' ? 'w-[300px]' : 'w-full max-w-2xl'}`}
                style={{ fontFamily: quoteFormat === 'ticket' ? 'monospace' : 'inherit' }}
              >
                {quoteFormat === 'ticket' ? (
                  <div className="p-4 text-xs">
                    <div className="text-center mb-4">
                      <div className="font-bold text-sm">Papelería Yair</div>
                      <div className="text-[10px] text-gray-600">
                        Prof. Narno Arcos Taquillo 30<br/>
                        39049 Chilpancingo, Gro.
                      </div>
                    </div>

                    <div className="text-center mb-3">
                      <span className="bg-black text-white px-3 py-1 text-[10px] font-bold">
                        COTIZACIÓN
                      </span>
                    </div>

                    {customerName && (
                      <div className="mb-2 text-[11px]">
                        <strong>Cliente:</strong> {customerName}
                      </div>
                    )}

                    <div className="border-t border-dashed border-gray-400 my-2"></div>

                    {calculatedItems.map((item, idx) => (
                      <div key={idx} className="mb-2">
                        <div className="flex justify-between">
                          <span className="font-bold">{item.quantity}x {item.productName}</span>
                          <span>${item.total.toFixed(2)}</span>
                        </div>
                        <div className="text-[10px] text-gray-500 pl-2">
                          {item.presentationName} @ ${item.unitPrice.toFixed(2)}
                          {item.hasTierDiscount && <span className="text-green-600"> (Mayoreo)</span>}
                        </div>
                      </div>
                    ))}

                    <div className="border-t border-dashed border-gray-400 my-2"></div>

                    <div className="flex justify-between font-bold text-sm">
                      <span>TOTAL:</span>
                      <span>${calculatedTotal.toFixed(2)}</span>
                    </div>

                    <div className="border-t border-dashed border-gray-400 my-2"></div>

                    <div className="text-center text-[10px] text-gray-500">
                      <p className="font-bold">*** NO ES TICKET DE VENTA ***</p>
                      <p>Vigencia: 7 días</p>
                      <p>Precios sujetos a disponibilidad</p>
                    </div>
                  </div>
                ) : (
                  <div className="p-8">
                    <div className="flex justify-between items-start border-b-4 border-gray-900 pb-4 mb-6">
                      <div>
                        <div className="text-2xl font-bold text-gray-900">Papelería Yair</div>
                        <div className="text-sm text-gray-500">
                          Prof. Narno Arcos Taquillo 30, Las Cuevitas<br/>
                          39049 Chilpancingo, Guerrero
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="bg-gray-900 text-amber-500 px-3 py-1 rounded text-xs font-bold">
                          COTIZACIÓN
                        </span>
                        <div className="text-lg font-bold text-amber-600 mt-2">
                          COT-{Date.now().toString().slice(-8)}
                        </div>
                        <div className="text-sm text-gray-500">
                          {new Date().toLocaleDateString('es-MX')}
                        </div>
                      </div>
                    </div>

                    {customerName && (
                      <div className="bg-amber-50 p-4 rounded-lg mb-6 border border-amber-200">
                        <div className="text-sm font-bold text-amber-700 mb-1">Cliente</div>
                        <div className="font-medium">{customerName}</div>
                      </div>
                    )}

                    <table className="w-full mb-6">
                      <thead>
                        <tr className="bg-gray-900 text-amber-500">
                          <th className="p-3 text-left">Descripción</th>
                          <th className="p-3 text-center">Cant.</th>
                          <th className="p-3 text-right">P. Unit.</th>
                          <th className="p-3 text-right">Importe</th>
                        </tr>
                      </thead>
                      <tbody>
                        {calculatedItems.map((item, idx) => (
                          <tr key={idx} className="border-b">
                            <td className="p-3">
                              <div className="font-medium">
                                {item.productName}
                                {item.hasTierDiscount && (
                                  <span className="ml-2 text-xs bg-green-100 text-green-600 px-2 py-0.5 rounded">
                                    MAYOREO
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-gray-500">{item.presentationName}</div>
                            </td>
                            <td className="p-3 text-center">{item.quantity}</td>
                            <td className="p-3 text-right">${item.unitPrice.toFixed(2)}</td>
                            <td className="p-3 text-right font-medium">${item.total.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className="flex justify-end mb-6">
                      <div className="bg-amber-50 p-4 rounded-lg w-64 border border-amber-200">
                        <div className="flex justify-between text-lg font-bold text-amber-700">
                          <span>TOTAL:</span>
                          <span>${calculatedTotal.toFixed(2)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="bg-yellow-50 border border-yellow-300 rounded-lg p-4 text-sm">
                      <div className="font-bold text-yellow-800 mb-2">Condiciones:</div>
                      <ul className="list-disc pl-5 text-yellow-700 space-y-1">
                        <li>Cotización válida por 7 días</li>
                        <li>Precios sujetos a disponibilidad</li>
                        <li>Este documento NO es comprobante de venta</li>
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 border-t bg-gray-50 flex justify-between items-center">
              <div className="flex gap-2">
                <button
                  onClick={() => setQuoteFormat('ticket')}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    quoteFormat === 'ticket'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white border text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  Ticket
                </button>
                <button
                  onClick={() => setQuoteFormat('a4')}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    quoteFormat === 'a4'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white border text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  Nota A4
                </button>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowQuotePreview(false)}
                  className="px-5 py-2 border rounded-lg font-medium hover:bg-gray-100 transition-all"
                >
                  Cancelar
                </button>
                <button
                  onClick={printQuote}
                  className="px-5 py-2 bg-green-600 text-white rounded-lg font-bold hover:bg-green-700 transition-all flex items-center gap-2"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                  </svg>
                  Imprimir Cotización
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SchoolListImport;
