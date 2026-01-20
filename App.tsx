import React, { useState, useEffect } from 'react';
import Layout from './components/Layout';
import PosTerminal from './components/PosTerminal';
import Inventory from './components/Inventory';
import Dashboard from './components/Dashboard';
import AIAssistant from './components/AIAssistant';
import SchoolListImport from './components/SchoolListImport';
import Customers from './components/Customers';
import AccountsReceivable from './components/AccountsReceivable';
import SalesHistory from './components/SalesHistory';
import Purchases from './components/Purchases';
import { SyncQueueItem } from './types';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState('pos');
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [syncQueue, setSyncQueue] = useState<SyncQueueItem[]>([]);

  const addToSyncQueue = (item: Omit<SyncQueueItem, 'status' | 'attempts'>) => {
    setSyncQueue(prev => [...prev, { ...item, status: 'pending', attempts: 0 }]);
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'pos':
        return <PosTerminal onSaleComplete={(sale) => addToSyncQueue({
          id: sale.id,
          type: 'sale',
          payload: sale
        })} />;
      case 'inventory':
        return <Inventory />;
      case 'dashboard':
        return <Dashboard />;
      case 'ai':
        return <AIAssistant />;
      case 'listas':
        return <SchoolListImport />;
      case 'customers':
        return <Customers />;
      case 'accountsReceivable':
        return <AccountsReceivable />;
      case 'salesHistory':
        return <SalesHistory />;
      case 'purchases':
        return <Purchases />;
      default:
        return <PosTerminal onSaleComplete={(sale) => addToSyncQueue({
          id: sale.id,
          type: 'sale',
          payload: sale
        })} />;
    }
  };

  return (
    <Layout
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      online={isOnline}
      pendingSyncCount={syncQueue.length}
    >
      {renderContent()}
    </Layout>
  );
};

export default App;

