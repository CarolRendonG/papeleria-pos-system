
import React, { useState } from 'react';
import { ImportLine } from '../types';
import { ICONS } from '../constants';
import { apiService } from '../services/apiService';

const SchoolListImport: React.FC = () => {
  const [inputText, setInputText] = useState('');
  const [lines, setLines] = useState<any[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const processList = async () => {
    if (!inputText.trim()) return;
    setIsProcessing(true);
    
    try {
      const results = await apiService.analyzeSchoolList(inputText);
      setLines(results);
    } catch (err) {
      alert("Error al conectar con el motor de búsqueda local.");
    } finally {
      setIsProcessing(false);
    }
  };

  const toggleLineStatus = (id: string) => {
    setLines(prev => prev.map(l => 
      l.id === id ? { ...l, status: l.status === 'confirmed' ? 'pending' : 'confirmed' } : l
    ));
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="bg-white p-8 rounded-2xl shadow-sm border">
        <h2 className="text-2xl font-black text-gray-800 mb-4 tracking-tight">Importador de Listas Escolares (K)</h2>
        <p className="text-gray-500 mb-6 italic">Pega el texto de la lista. Usamos <b>pg_trgm</b> local para encontrar coincidencias exactas y parciales.</p>
        
        <div className="space-y-4">
          <textarea
            className="w-full h-48 p-4 bg-gray-50 border rounded-xl font-mono text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
            placeholder="Ejemplo:&#10;5 Cuadernos raya&#10;2 Lápices del #2&#10;1 Sacapuntas metálico"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
          />
          <button
            onClick={processList}
            disabled={!inputText || isProcessing}
            className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-all flex items-center justify-center gap-2"
          >
            {isProcessing ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> : <ICONS.AI />}
            ANALIZAR CON MOTOR LOCAL
          </button>
        </div>
      </div>

      {lines.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border overflow-hidden">
          <div className="p-4 bg-gray-50 border-b flex justify-between items-center">
            <h3 className="font-bold text-gray-700">Resultados del Motor de Similitud</h3>
          </div>
          <div className="divide-y">
            {lines.map((line) => (
              <div key={line.id} className={`p-4 flex items-center gap-4 ${line.status === 'confirmed' ? 'bg-green-50' : ''}`}>
                <div className="flex-1">
                  <p className="text-sm font-bold text-gray-800">{line.rawText}</p>
                  {line.match ? (
                    <div className="mt-1 flex items-center gap-2">
                      <span className="text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded font-bold uppercase">
                        Sugerencia ({Math.round(line.confidence * 100)}%)
                      </span>
                      <span className="text-xs text-indigo-600 font-bold">{line.match.product_name} - {line.match.presentation_name}</span>
                    </div>
                  ) : (
                    <span className="text-[10px] text-red-500 font-bold uppercase">Sin coincidencia clara</span>
                  )}
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="text-xs text-gray-400 font-bold">CANT</p>
                    <p className="font-bold text-lg">{line.qty}</p>
                  </div>
                  <button 
                    onClick={() => toggleLineStatus(line.id)}
                    className={`p-2 rounded-lg border-2 transition-all ${
                      line.status === 'confirmed' ? 'bg-green-500 border-green-500 text-white' : 'border-gray-200 text-gray-300'
                    }`}
                  >
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" /></svg>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default SchoolListImport;
