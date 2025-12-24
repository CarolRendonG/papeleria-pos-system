
import React, { useState } from 'react';
import { askInventoryAI } from '../services/geminiService';
import { MOCK_PRODUCTS } from '../constants';

const AIAssistant: React.FC = () => {
  const [prompt, setPrompt] = useState('');
  const [history, setHistory] = useState<{ role: 'user' | 'ai', text: string }[]>([]);
  const [loading, setLoading] = useState(false);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    const userMsg = prompt;
    setPrompt('');
    setHistory(prev => [...prev, { role: 'user', text: userMsg }]);
    setLoading(true);

    const context = {
      products: MOCK_PRODUCTS.map(p => ({
        name: p.name,
        stock: p.stockInBaseUnits,
        minStock: p.minStock
      })),
      timestamp: new Date().toISOString()
    };

    const response = await askInventoryAI(userMsg, context);
    setHistory(prev => [...prev, { role: 'ai', text: response || '' }]);
    setLoading(false);
  };

  return (
    <div className="max-w-4xl mx-auto h-full flex flex-col gap-6">
      <div className="bg-indigo-600 rounded-2xl p-8 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10">
          <h2 className="text-3xl font-black mb-2 tracking-tight">Papelería Inteligente</h2>
          <p className="opacity-90 max-w-lg">
            Pregúntame sobre tus niveles de stock, sugerencias de pedidos o análisis de tus productos más vendidos.
          </p>
        </div>
        <div className="absolute top-0 right-0 p-8 opacity-20 -mr-10">
           <svg className="w-48 h-48" fill="currentColor" viewBox="0 0 24 24">
             <path d="M13 10V3L4 14h7v7l9-11h-7z" />
           </svg>
        </div>
      </div>

      <div className="flex-1 bg-white rounded-2xl border shadow-sm flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-gray-50/50">
          {history.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-gray-400 italic">Prueba preguntando: "¿Qué productos debo comprar pronto?"</p>
            </div>
          ) : (
            history.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] px-4 py-3 rounded-2xl ${
                  msg.role === 'user' 
                    ? 'bg-indigo-600 text-white shadow-md' 
                    : 'bg-white border text-gray-800 shadow-sm'
                }`}>
                  <p className="text-sm whitespace-pre-wrap">{msg.text}</p>
                </div>
              </div>
            ))
          )}
          {loading && (
            <div className="flex justify-start animate-pulse">
              <div className="bg-gray-200 h-10 w-24 rounded-2xl"></div>
            </div>
          )}
        </div>

        <form onSubmit={handleAsk} className="p-4 border-t bg-white">
          <div className="relative">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Haz una consulta de inventario..."
              className="w-full border rounded-xl pl-4 pr-12 py-3 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              disabled={loading}
            />
            <button
              type="submit"
              disabled={loading}
              className="absolute right-2 top-1/2 -translate-y-1/2 bg-indigo-600 text-white p-2 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AIAssistant;
