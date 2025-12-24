
import React, { useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { apiService } from '../services/apiService';

const data = [
  { name: 'Lunes', sales: 4000 },
  { name: 'Martes', sales: 3000 },
  { name: 'Miércoles', sales: 2000 },
  { name: 'Jueves', sales: 2780 },
  { name: 'Viernes', sales: 1890 },
  { name: 'Sábado', sales: 2390 },
  { name: 'Domingo', sales: 3490 },
];

interface DashboardProps {
  syncCount: number;
}

const Dashboard: React.FC<DashboardProps> = ({ syncCount }) => {
  const [reindexing, setReindexing] = useState(false);
  const [lastReindex, setLastReindex] = useState<string | null>(null);

  const handleReindex = async () => {
    if (!confirm('¿Seguro que deseas reconstruir el motor de búsqueda? Esto puede tardar unos segundos.')) return;
    
    setReindexing(true);
    try {
      await apiService.rebuildSearchCatalog();
      setLastReindex(new Date().toLocaleTimeString());
      alert('Motor de búsqueda actualizado con éxito.');
    } catch (err) {
      alert('Error al reindexar. Asegúrate de que el servidor local y Postgres estén activos.');
    } finally {
      setReindexing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <StatCard title="Ventas Hoy" value="$12,450.00" trend="+12.5%" isUp={true} />
        <StatCard title="Transacciones" value="142" trend="+3.2%" isUp={true} />
        <StatCard title="Artículos Críticos" value="8" trend="Revisión" isUp={false} />
        <div className="bg-indigo-600 p-6 rounded-2xl shadow-sm text-white">
          <p className="text-xs font-bold uppercase opacity-70">Salud de Nube</p>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="text-3xl font-black">{syncCount === 0 ? 'AL DÍA' : syncCount}</p>
            <span className="text-[10px] font-bold bg-white/20 px-2 py-1 rounded">
              {syncCount === 0 ? 'SYNC OK' : 'EN COLA'}
            </span>
          </div>
          <p className="text-[10px] mt-2 opacity-60">
            {syncCount === 0 
              ? 'Todos los datos están respaldados.' 
              : 'Sincronizando transacciones locales...'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl shadow-sm border">
          <h3 className="text-lg font-bold mb-6 text-gray-800">Ventas Semanales (Respaldo Cloud)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data}>
                <defs>
                  <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.1}/>
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} />
                <YAxis axisLine={false} tickLine={false} />
                <Tooltip />
                <Area type="monotone" dataKey="sales" stroke="#4f46e5" strokeWidth={3} fillOpacity={1} fill="url(#colorSales)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="flex flex-col gap-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm border">
            <h3 className="text-lg font-bold mb-4 text-gray-800">Motor de Búsqueda</h3>
            <p className="text-sm text-gray-500 mb-4">Reconstruye el índice de búsqueda para reflejar cambios en productos, códigos o alias.</p>
            <button 
              onClick={handleReindex}
              disabled={reindexing}
              className={`w-full py-3 rounded-xl font-bold transition-all flex items-center justify-center gap-2 ${
                reindexing ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 'bg-slate-800 text-white hover:bg-slate-900'
              }`}
            >
              {reindexing ? (
                <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
              ) : 'REINDEXAR CATÁLOGO'}
            </button>
            {lastReindex && (
              <p className="text-[10px] text-gray-400 mt-2 text-center uppercase tracking-widest font-bold">
                Último Rebuild: {lastReindex}
              </p>
            )}
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border">
            <h3 className="text-lg font-bold mb-6 text-gray-800">Top Productos</h3>
            <div className="space-y-4">
              <TopItem label="Hojas Blancas Reama" percentage={85} />
              <TopItem label="Cuadernos Norma" percentage={65} />
              <TopItem label="Pluma Bic Cristal" percentage={45} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const StatCard = ({ title, value, trend, isUp }: { title: string, value: string, trend: string, isUp: boolean }) => (
  <div className="bg-white p-6 rounded-2xl shadow-sm border">
    <p className="text-sm font-medium text-gray-500">{title}</p>
    <div className="mt-2 flex items-baseline justify-between">
      <p className="text-3xl font-bold text-gray-900">{value}</p>
      <span className={`text-xs font-bold px-2 py-1 rounded-full ${isUp ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
        {trend}
      </span>
    </div>
  </div>
);

const TopItem = ({ label, percentage }: { label: string, percentage: number }) => (
  <div className="space-y-2">
    <div className="flex justify-between text-sm">
      <span className="font-medium text-gray-700">{label}</span>
      <span className="font-bold text-gray-900">{percentage}%</span>
    </div>
    <div className="w-full bg-gray-100 rounded-full h-2">
      <div className="bg-indigo-600 h-2 rounded-full" style={{ width: `${percentage}%` }}></div>
    </div>
  </div>
);

export default Dashboard;
