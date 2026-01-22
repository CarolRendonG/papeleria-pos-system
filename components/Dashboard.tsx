import React, { useState, useEffect } from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend } from 'recharts';
import { apiService } from '../services/apiService';

interface DashboardProps {
  syncCount: number;
}

interface DashboardStats {
  salesToday: number;
  salesTrend: number;
  transactions: number;
  criticalItems: number;
}

interface ChartData {
  name: string;
  sales: number;
}

interface ProfitChartData {
  name: string;
  revenue: number;
  cost: number;
  profit: number;
}

interface TopProduct {
  name: string;
  units: number;
  revenue: number;
  percentage: number;
}

interface ProfitMarginProduct {
  name: string;
  costPrice: number;
  minSalePrice: number;
  totalUnits: number;
  totalRevenue: number;
  totalCost: number;
  totalProfit: number;
  marginPercent: number;
}

interface ProfitSummary {
  totalRevenue: number;
  totalCost: number;
  totalProfit: number;
  marginPercent: number;
}

type TimeRange = 'week' | 'month' | 'year' | 'custom';
type ChartView = 'sales' | 'profit';

const Dashboard: React.FC<DashboardProps> = ({ syncCount }) => {
  const [reindexing, setReindexing] = useState(false);
  const [lastReindex, setLastReindex] = useState<string | null>(null);

  // Dashboard data
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [chartData, setChartData] = useState<ChartData[]>([]);
  const [profitChartData, setProfitChartData] = useState<ProfitChartData[]>([]);
  const [topProducts, setTopProducts] = useState<TopProduct[]>([]);
  const [profitMarginProducts, setProfitMarginProducts] = useState<ProfitMarginProduct[]>([]);
  const [profitSummary, setProfitSummary] = useState<ProfitSummary | null>(null);
  const [loading, setLoading] = useState(true);

  // Time range selection
  const [timeRange, setTimeRange] = useState<TimeRange>('week');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [showCustomDatePicker, setShowCustomDatePicker] = useState(false);

  // Chart view toggle
  const [chartView, setChartView] = useState<ChartView>('sales');

  // Load dashboard data
  useEffect(() => {
    loadDashboardData();
  }, [timeRange, customStartDate, customEndDate]);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      // Load stats (always today's data)
      const statsData = await apiService.getDashboardStats();
      setStats(statsData);

      // Load data based on time range
      let chartResult;
      let profitChartResult;
      let topProductsResult;
      let profitMarginResult;
      let profitSummaryResult;

      if (timeRange === 'custom' && customStartDate && customEndDate) {
        [chartResult, profitChartResult, topProductsResult, profitMarginResult, profitSummaryResult] = await Promise.all([
          apiService.getSalesChartData('custom', customStartDate, customEndDate),
          apiService.getProfitChartData('custom', customStartDate, customEndDate),
          apiService.getTopProducts('custom', customStartDate, customEndDate),
          apiService.getProfitMarginProducts('custom', customStartDate, customEndDate),
          apiService.getProfitSummary('custom', customStartDate, customEndDate)
        ]);
      } else if (timeRange !== 'custom') {
        [chartResult, profitChartResult, topProductsResult, profitMarginResult, profitSummaryResult] = await Promise.all([
          apiService.getSalesChartData(timeRange),
          apiService.getProfitChartData(timeRange),
          apiService.getTopProducts(timeRange),
          apiService.getProfitMarginProducts(timeRange),
          apiService.getProfitSummary(timeRange)
        ]);
      } else {
        chartResult = [];
        profitChartResult = [];
        topProductsResult = [];
        profitMarginResult = [];
        profitSummaryResult = { totalRevenue: 0, totalCost: 0, totalProfit: 0, marginPercent: 0 };
      }

      setChartData(chartResult.map((item: any) => ({
        name: item.name,
        sales: parseFloat(item.sales) || 0
      })));

      setProfitChartData(profitChartResult);
      setTopProducts(topProductsResult);
      setProfitMarginProducts(profitMarginResult);
      setProfitSummary(profitSummaryResult);
    } catch (err) {
      console.error('Error loading dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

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

  const handleTimeRangeChange = (range: TimeRange) => {
    setTimeRange(range);
    if (range === 'custom') {
      setShowCustomDatePicker(true);
    } else {
      setShowCustomDatePicker(false);
      setCustomStartDate('');
      setCustomEndDate('');
    }
  };

  const handleApplyCustomDates = () => {
    if (customStartDate && customEndDate) {
      loadDashboardData();
    }
  };

  const getTimeRangeLabel = () => {
    switch (timeRange) {
      case 'week': return 'Última Semana';
      case 'month': return 'Último Mes';
      case 'year': return 'Último Año';
      case 'custom': return customStartDate && customEndDate
        ? `${customStartDate} - ${customEndDate}`
        : 'Personalizado';
      default: return '';
    }
  };

  const formatCurrency = (value: number) => `$${value.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`;

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          title="Ventas Hoy"
          value={stats ? formatCurrency(stats.salesToday) : '-'}
          trend={stats ? `${stats.salesTrend >= 0 ? '+' : ''}${stats.salesTrend.toFixed(1)}%` : '-'}
          isUp={stats ? stats.salesTrend >= 0 : true}
          loading={loading}
        />
        <StatCard
          title="Transacciones"
          value={stats ? stats.transactions.toString() : '-'}
          trend="Hoy"
          isUp={true}
          loading={loading}
        />
        <StatCard
          title="Utilidad del Período"
          value={profitSummary ? formatCurrency(profitSummary.totalProfit) : '-'}
          trend={profitSummary ? `${profitSummary.marginPercent.toFixed(1)}% margen` : '-'}
          isUp={profitSummary ? profitSummary.totalProfit > 0 : true}
          loading={loading}
          color="green"
        />
        <StatCard
          title="Artículos Críticos"
          value={stats ? stats.criticalItems.toString() : '-'}
          trend={stats && stats.criticalItems > 0 ? 'Revisar' : 'OK'}
          isUp={stats ? stats.criticalItems === 0 : true}
          loading={loading}
        />
        <div className="bg-indigo-600 p-4 rounded-2xl shadow-sm text-white">
          <p className="text-xs font-bold uppercase opacity-70">Salud de Nube</p>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="text-2xl font-black">{syncCount === 0 ? 'AL DÍA' : syncCount}</p>
            <span className="text-[10px] font-bold bg-white/20 px-2 py-1 rounded">
              {syncCount === 0 ? 'SYNC OK' : 'EN COLA'}
            </span>
          </div>
        </div>
      </div>

      {/* Time Range Selector */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium text-gray-600">Período:</span>
          <div className="flex gap-2">
            {(['week', 'month', 'year', 'custom'] as TimeRange[]).map((range) => (
              <button
                key={range}
                onClick={() => handleTimeRangeChange(range)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  timeRange === range
                    ? 'bg-indigo-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {range === 'week' && 'Semana'}
                {range === 'month' && 'Mes'}
                {range === 'year' && 'Año'}
                {range === 'custom' && 'Personalizado'}
              </button>
            ))}
          </div>

          {showCustomDatePicker && (
            <div className="flex items-center gap-2 ml-4">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="px-3 py-2 border rounded-lg text-sm"
              />
              <span className="text-gray-500">-</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="px-3 py-2 border rounded-lg text-sm"
              />
              <button
                onClick={handleApplyCustomDates}
                disabled={!customStartDate || !customEndDate}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:bg-gray-300"
              >
                Aplicar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Sales Chart */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-gray-800">Ventas - {getTimeRangeLabel()}</h3>
            {loading && (
              <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
            )}
          </div>
          <div className="h-64">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.1} />
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} fontSize={12} />
                  <YAxis axisLine={false} tickLine={false} tickFormatter={(value) => `$${(value/1000).toFixed(0)}k`} fontSize={12} />
                  <Tooltip formatter={(value: number) => [formatCurrency(value), 'Ventas']} />
                  <Area type="monotone" dataKey="sales" stroke="#4f46e5" strokeWidth={3} fillOpacity={1} fill="url(#colorSales)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-gray-400">
                {loading ? 'Cargando...' : 'No hay datos para este período'}
              </div>
            )}
          </div>
        </div>

        {/* Profit Chart */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-gray-800">Utilidad - {getTimeRangeLabel()}</h3>
            {loading && (
              <div className="w-5 h-5 border-2 border-green-500 border-t-transparent rounded-full animate-spin"></div>
            )}
          </div>
          <div className="h-64">
            {profitChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={profitChartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} fontSize={12} />
                  <YAxis axisLine={false} tickLine={false} tickFormatter={(value) => `$${(value/1000).toFixed(0)}k`} fontSize={12} />
                  <Tooltip
                    formatter={(value: number, name: string) => [
                      formatCurrency(value),
                      name === 'revenue' ? 'Ingresos' : name === 'cost' ? 'Costo' : 'Utilidad'
                    ]}
                  />
                  <Legend
                    formatter={(value) => value === 'revenue' ? 'Ingresos' : value === 'cost' ? 'Costo' : 'Utilidad'}
                  />
                  <Bar dataKey="revenue" fill="#6366f1" name="revenue" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="cost" fill="#f59e0b" name="cost" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="profit" fill="#10b981" name="profit" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-gray-400">
                {loading ? 'Cargando...' : 'No hay datos para este período'}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top Products by Sales */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-gray-800">Top Ventas</h3>
            {loading && (
              <div className="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
            )}
          </div>
          <div className="space-y-4">
            {topProducts.length > 0 ? (
              topProducts.map((product, index) => (
                <TopItem
                  key={index}
                  label={product.name}
                  percentage={product.percentage}
                  value={`${product.units.toLocaleString()} uds`}
                  subValue={formatCurrency(product.revenue)}
                  color="indigo"
                />
              ))
            ) : (
              <p className="text-gray-400 text-sm text-center py-4">
                {loading ? 'Cargando...' : 'No hay datos'}
              </p>
            )}
          </div>
        </div>

        {/* Top Products by Profit Margin */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-bold text-gray-800">Mayor Margen</h3>
            {loading && (
              <div className="w-4 h-4 border-2 border-green-500 border-t-transparent rounded-full animate-spin"></div>
            )}
          </div>
          <div className="space-y-4">
            {profitMarginProducts.length > 0 ? (
              profitMarginProducts.slice(0, 5).map((product, index) => (
                <TopItem
                  key={index}
                  label={product.name}
                  percentage={Math.min(product.marginPercent, 100)}
                  value={`${product.marginPercent.toFixed(1)}%`}
                  subValue={`Utilidad: ${formatCurrency(product.totalProfit)}`}
                  color="green"
                />
              ))
            ) : (
              <p className="text-gray-400 text-sm text-center py-4">
                {loading ? 'Cargando...' : 'No hay datos (requiere costo de productos)'}
              </p>
            )}
          </div>
        </div>

        {/* Search Engine + Profit Summary */}
        <div className="flex flex-col gap-6">
          {/* Profit Summary Card */}
          {profitSummary && (
            <div className="bg-gradient-to-br from-green-500 to-emerald-600 p-6 rounded-2xl shadow-sm text-white">
              <h3 className="text-sm font-bold uppercase opacity-80 mb-4">Resumen Utilidad</h3>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="opacity-80">Ingresos:</span>
                  <span className="font-bold">{formatCurrency(profitSummary.totalRevenue)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-80">Costos:</span>
                  <span className="font-bold">{formatCurrency(profitSummary.totalCost)}</span>
                </div>
                <div className="border-t border-white/20 pt-2 mt-2">
                  <div className="flex justify-between text-lg">
                    <span className="font-bold">Utilidad:</span>
                    <span className="font-black">{formatCurrency(profitSummary.totalProfit)}</span>
                  </div>
                  <p className="text-right text-sm opacity-80 mt-1">
                    Margen: {profitSummary.marginPercent.toFixed(1)}%
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Search Engine Rebuild */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border">
            <h3 className="text-lg font-bold mb-4 text-gray-800">Motor de Búsqueda</h3>
            <p className="text-sm text-gray-500 mb-4">Reconstruye el índice de búsqueda.</p>
            <button
              onClick={handleReindex}
              disabled={reindexing}
              className={`w-full py-3 rounded-xl font-bold transition-all flex items-center justify-center gap-2 ${
                reindexing ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 'bg-slate-800 text-white hover:bg-slate-900'
              }`}
            >
              {reindexing ? (
                <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
              ) : 'REINDEXAR'}
            </button>
            {lastReindex && (
              <p className="text-[10px] text-gray-400 mt-2 text-center uppercase tracking-widest font-bold">
                Último: {lastReindex}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const StatCard = ({
  title,
  value,
  trend,
  isUp,
  loading,
  color = 'default'
}: {
  title: string;
  value: string;
  trend: string;
  isUp: boolean;
  loading?: boolean;
  color?: 'default' | 'green';
}) => (
  <div className={`p-4 rounded-2xl shadow-sm border ${color === 'green' ? 'bg-green-50 border-green-200' : 'bg-white'}`}>
    <p className="text-sm font-medium text-gray-500">{title}</p>
    <div className="mt-2 flex items-baseline justify-between">
      {loading ? (
        <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
      ) : (
        <>
          <p className={`text-2xl font-bold ${color === 'green' ? 'text-green-700' : 'text-gray-900'}`}>{value}</p>
          <span className={`text-xs font-bold px-2 py-1 rounded-full ${isUp ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
            {trend}
          </span>
        </>
      )}
    </div>
  </div>
);

const TopItem = ({
  label,
  percentage,
  value,
  subValue,
  color = 'indigo'
}: {
  label: string;
  percentage: number;
  value: string;
  subValue: string;
  color?: 'indigo' | 'green';
}) => (
  <div className="space-y-2">
    <div className="flex justify-between text-sm">
      <span className="font-medium text-gray-700 truncate max-w-[50%]" title={label}>{label}</span>
      <span className="font-bold text-gray-900">{value}</span>
    </div>
    <div className="w-full bg-gray-100 rounded-full h-2">
      <div
        className={`h-2 rounded-full transition-all duration-300 ${color === 'green' ? 'bg-green-500' : 'bg-indigo-600'}`}
        style={{ width: `${Math.min(percentage, 100)}%` }}
      ></div>
    </div>
    <p className="text-xs text-gray-500 text-right">{subValue}</p>
  </div>
);

export default Dashboard;