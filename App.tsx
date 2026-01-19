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

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Mock Background Sync Worker
  useEffect(() => {
    if (isOnline && syncQueue.length > 0) {
      const timer = setTimeout(() => {
        // Simulating processing the first item in queue
        setSyncQueue(prev => prev.slice(1));
      }, 3000); // 3 seconds per item for visual effect
      return () => clearTimeout(timer);
    }
  }, [isOnline, syncQueue]);

  const addToSyncQueue = (item: Omit<SyncQueueItem, 'status' | 'attempts'>) => {
    setSyncQueue(prev => [...prev, { ...item, status: 'pending', attempts: 0 }]);
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <Dashboard syncCount={syncQueue.length} />;
      case 'pos':
        return <PosTerminal onSaleComplete={(sale) => addToSyncQueue({
          id: sale.id,
          type: 'sale',
          payload: sale
        })} />;
      case 'salesHistory':
        return <SalesHistory />;
      case 'inventory':
        return <Inventory />;
      case 'purchases':
        return <Purchases />;
      case 'listas':
        return <SchoolListImport />;
      case 'customers':
        return <Customers />;
      case 'accountsReceivable':
        return <AccountsReceivable />;
      case 'ai':
        return <AIAssistant />;
      default:
        return <PosTerminal onSaleComplete={() => {}} />;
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
