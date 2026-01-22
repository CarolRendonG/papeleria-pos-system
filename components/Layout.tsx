import React from 'react';
import { ICONS } from '../constants.tsx';

interface LayoutProps {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  online: boolean;
  pendingSyncCount: number;
}

const Layout: React.FC<LayoutProps> = ({ children, activeTab, setActiveTab, online, pendingSyncCount }) => {
  return (
    <div className="flex h-screen bg-gray-100 overflow-hidden">
      {/* Sidebar */}
      <aside className="w-20 md:w-64 bg-slate-900 text-white flex flex-col transition-all duration-300">
        <div className="p-6 flex items-center justify-center md:justify-start gap-3">
          <div className="bg-indigo-600 p-2 rounded-lg">
            <ICONS.Cart />
          </div>
          <span className="hidden md:block font-bold text-xl tracking-tight">Papelería Yair</span>
        </div>

        <nav className="flex-1 mt-6 px-2 space-y-1">
          <NavItem 
            icon={<ICONS.Dashboard />} 
            label="Dashboard" 
            active={activeTab === 'dashboard'} 
            onClick={() => setActiveTab('dashboard')} 
          />
          <NavItem 
            icon={<ICONS.Cart />} 
            label="Punto de Venta" 
            active={activeTab === 'pos'} 
            onClick={() => setActiveTab('pos')} 
          />
          <NavItem 
            icon={<ICONS.List />} 
            label="Cotización de lista" 
            active={activeTab === 'listas'} 
            onClick={() => setActiveTab('listas')} 
          />
          <NavItem 
            icon={<ICONS.Inventory />} 
            label="Inventario" 
            active={activeTab === 'inventory'} 
            onClick={() => setActiveTab('inventory')} 
          />
          <NavItem 
            icon={<ICONS.Purchases />} 
            label="Compras" 
            active={activeTab === 'purchases'} 
            onClick={() => setActiveTab('purchases')} 
          />
          <NavItem 
            icon={<ICONS.Customers />} 
            label="Clientes" 
            active={activeTab === 'customers'} 
            onClick={() => setActiveTab('customers')} 
          />
          <NavItem 
            icon={<ICONS.Receivables />} 
            label="Cuentas por Cobrar" 
            active={activeTab === 'accountsReceivable'} 
            onClick={() => setActiveTab('accountsReceivable')} 
          />
          <NavItem 
            icon={<ICONS.History />} 
            label="Historial de Ventas" 
            active={activeTab === 'salesHistory'} 
            onClick={() => setActiveTab('salesHistory')} 
          />
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          {pendingSyncCount > 0 && (
            <div className="flex items-center justify-between bg-indigo-900/40 p-2 rounded-lg border border-indigo-500/30">
              <span className="text-[10px] uppercase font-bold text-indigo-300">Sincronizando</span>
              <span className="bg-indigo-500 text-white text-[10px] px-2 py-0.5 rounded-full animate-pulse">
                {pendingSyncCount}
              </span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <div className={`w-3 h-3 rounded-full ${online ? 'bg-green-500' : 'bg-orange-500 animate-pulse'}`}></div>
            <span className="hidden md:block text-xs text-slate-400">
              {online ? 'Servidor Nube OK' : 'Local (Offline)'}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden relative">
        <header className="h-16 bg-white border-b flex items-center justify-between px-8 shrink-0">
          <h1 className="text-xl font-semibold text-gray-700">{
            {
              dashboard: 'Panel',
              pos: 'Punto de Venta',
              listas: 'Cotización de Lista',
              inventory: 'Inventario',
              purchases: 'Compras',
              customers: 'Clientes',
              accountsReceivable: 'Cuentas por Cobrar',
              salesHistory: 'Historial de Ventas'
            }[activeTab] || activeTab
          }</h1>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-500 hidden sm:block">Sucursal Matriz - Terminal 01</span>
            <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold">
              A
            </div>
          </div>
        </header>
        <div className="flex-1 overflow-y-auto p-4 md:p-8">
          {children}
        </div>
      </main>
    </div>
  );
};

const NavItem = ({ icon, label, active, onClick }: { icon: any, label: string, active: boolean, onClick: () => void }) => (
  <button
    onClick={onClick}
    className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
      active ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:bg-slate-800 hover:text-white'
    }`}
  >
    {icon}
    <span className="hidden md:block font-medium">{label}</span>
  </button>
);

export default Layout;
