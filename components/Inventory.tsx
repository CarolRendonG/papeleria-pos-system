import React, { useState, useEffect, useMemo } from 'react';
import { apiService } from '../services/apiService';
import { ICONS } from '../constants';
import InventoryDetail from './InventoryDetail';
import AddProductModal from './AddProductModal';

interface InventoryProduct {
    id: string;
    name: string;
    stock_actual: number;
    stock_min: number;
    category: string;
    location: string;
    status: 'OK' | 'Bajo stock' | 'Sin stock';
    barcodes: string[];
}

type StatusFilter = 'all' | 'OK' | 'Bajo stock' | 'Sin stock';

const Inventory: React.FC = () => {
    const [products, setProducts] = useState<InventoryProduct[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedProduct, setSelectedProduct] = useState<InventoryProduct | null>(null);
    const [showAddModal, setShowAddModal] = useState(false);

    // Filters
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
    const [categoryFilter, setCategoryFilter] = useState<string>('all');
    const [locationFilter, setLocationFilter] = useState<string>('all');

    const fetchInventory = async () => {
        try {
            setLoading(true);
            const data = await apiService.getInventory();
            setProducts(data);
        } catch (error) {
            console.error(error);
            alert('Error al cargar el inventario.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchInventory();
    }, []);

    // Get unique categories and locations for filters
    const categories = useMemo(() => {
        const cats = new Set<string>();
        products.forEach(p => {
            if (p.category) cats.add(p.category);
        });
        return Array.from(cats).sort();
    }, [products]);

    const locations = useMemo(() => {
        const locs = new Set<string>();
        products.forEach(p => {
            if (p.location) locs.add(p.location);
        });
        return Array.from(locs).sort();
    }, [products]);

    const filteredProducts = useMemo(() => {
        return products.filter(p => {
            const term = searchTerm.toLowerCase().trim();

            // Search filter
            if (term) {
                const matchesName = p.name.toLowerCase().includes(term);
                const matchesBarcode = p.barcodes && p.barcodes.some(bc => bc.toLowerCase().includes(term));
                const matchesLocation = p.location && p.location.toLowerCase().includes(term);
                if (!matchesName && !matchesBarcode && !matchesLocation) return false;
            }

            // Status filter
            if (statusFilter !== 'all' && p.status !== statusFilter) return false;

            // Category filter
            if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;

            // Location filter
            if (locationFilter !== 'all') {
                if (locationFilter === 'sin_ubicacion') {
                    if (p.location) return false;
                } else if (p.location !== locationFilter) {
                    return false;
                }
            }

            return true;
        });
    }, [products, searchTerm, statusFilter, categoryFilter, locationFilter]);

    // Stats
    const stats = useMemo(() => {
        const total = products.length;
        const ok = products.filter(p => p.status === 'OK').length;
        const low = products.filter(p => p.status === 'Bajo stock').length;
        const out = products.filter(p => p.status === 'Sin stock').length;
        return { total, ok, low, out };
    }, [products]);

    const clearFilters = () => {
        setSearchTerm('');
        setStatusFilter('all');
        setCategoryFilter('all');
        setLocationFilter('all');
    };

    const hasActiveFilters = searchTerm || statusFilter !== 'all' || categoryFilter !== 'all' || locationFilter !== 'all';

    if (loading) {
        return <div className="flex items-center justify-center h-64">
            <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
        </div>;
    }

    if (selectedProduct) {
        return <InventoryDetail productId={selectedProduct.id} onBack={() => { setSelectedProduct(null); fetchInventory(); }} />;
    }

    return (
        <div className="p-6 bg-gray-50 min-h-full">
            {/* Header */}
            <div className="flex justify-between items-center mb-6">
                <h1 className="text-2xl font-bold">Inventario General</h1>
                <button
                    onClick={() => setShowAddModal(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors shadow-lg"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                    </svg>
                    Agregar Producto
                </button>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <div
                    className={`bg-white p-4 rounded-lg shadow cursor-pointer transition-all ${statusFilter === 'all' ? 'ring-2 ring-indigo-500' : 'hover:shadow-md'}`}
                    onClick={() => setStatusFilter('all')}
                >
                    <p className="text-sm text-gray-500">Total Productos</p>
                    <p className="text-2xl font-bold text-gray-800">{stats.total}</p>
                </div>
                <div
                    className={`bg-white p-4 rounded-lg shadow cursor-pointer transition-all ${statusFilter === 'OK' ? 'ring-2 ring-green-500' : 'hover:shadow-md'}`}
                    onClick={() => setStatusFilter(statusFilter === 'OK' ? 'all' : 'OK')}
                >
                    <p className="text-sm text-gray-500">Stock OK</p>
                    <p className="text-2xl font-bold text-green-600">{stats.ok}</p>
                </div>
                <div
                    className={`bg-white p-4 rounded-lg shadow cursor-pointer transition-all ${statusFilter === 'Bajo stock' ? 'ring-2 ring-yellow-500' : 'hover:shadow-md'}`}
                    onClick={() => setStatusFilter(statusFilter === 'Bajo stock' ? 'all' : 'Bajo stock')}
                >
                    <p className="text-sm text-gray-500">Bajo Stock</p>
                    <p className="text-2xl font-bold text-yellow-600">{stats.low}</p>
                </div>
                <div
                    className={`bg-white p-4 rounded-lg shadow cursor-pointer transition-all ${statusFilter === 'Sin stock' ? 'ring-2 ring-red-500' : 'hover:shadow-md'}`}
                    onClick={() => setStatusFilter(statusFilter === 'Sin stock' ? 'all' : 'Sin stock')}
                >
                    <p className="text-sm text-gray-500">Sin Stock</p>
                    <p className="text-2xl font-bold text-red-600">{stats.out}</p>
                </div>
            </div>

            {/* Filters */}
            <div className="bg-white p-4 rounded-lg shadow mb-6">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    {/* Search */}
                    <div className="md:col-span-2">
                        <label className="block text-xs font-medium text-gray-500 mb-1">Buscar</label>
                        <input
                            type="text"
                            placeholder="Nombre, código de barras o ubicación..."
                            className="w-full p-2 border rounded-md"
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                        />
                    </div>

                    {/* Category Filter */}
                    <div>
                        <label className="block text-xs font-medium text-gray-500 mb-1">Categoría</label>
                        <select
                            value={categoryFilter}
                            onChange={e => setCategoryFilter(e.target.value)}
                            className="w-full p-2 border rounded-md"
                        >
                            <option value="all">Todas las categorías</option>
                            {categories.map(cat => (
                                <option key={cat} value={cat}>{cat}</option>
                            ))}
                        </select>
                    </div>

                    {/* Location Filter */}
                    <div>
                        <label className="block text-xs font-medium text-gray-500 mb-1">Ubicación</label>
                        <select
                            value={locationFilter}
                            onChange={e => setLocationFilter(e.target.value)}
                            className="w-full p-2 border rounded-md"
                        >
                            <option value="all">Todas las ubicaciones</option>
                            <option value="sin_ubicacion">Sin ubicación asignada</option>
                            {locations.map(loc => (
                                <option key={loc} value={loc}>{loc}</option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* Active Filters & Clear Button */}
                {hasActiveFilters && (
                    <div className="mt-3 flex items-center justify-between">
                        <div className="text-sm text-gray-600">
                            Mostrando {filteredProducts.length} de {products.length} productos
                        </div>
                        <button
                            onClick={clearFilters}
                            className="text-sm text-indigo-600 hover:text-indigo-800 font-medium"
                        >
                            Limpiar filtros
                        </button>
                    </div>
                )}
            </div>

            {/* Table */}
            <div className="bg-white shadow-lg rounded-lg overflow-x-auto">
                <table className="w-full">
                    <thead className="bg-gray-100">
                        <tr>
                            <th className="p-3 text-left">Producto</th>
                            <th className="p-3 text-left">Categoría</th>
                            <th className="p-3 text-left">Ubicación</th>
                            <th className="p-3 text-right">Stock Actual</th>
                            <th className="p-3 text-right">Stock Mín.</th>
                            <th className="p-3 text-center">Estado</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredProducts.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="p-8 text-center text-gray-500">
                                    No se encontraron productos con los filtros seleccionados
                                </td>
                            </tr>
                        ) : (
                            filteredProducts.map(product => (
                                <tr key={product.id} onClick={() => setSelectedProduct(product)} className="border-b hover:bg-indigo-50 cursor-pointer">
                                    <td className="p-3 font-semibold">{product.name}</td>
                                    <td className="p-3 text-gray-600">{product.category || '-'}</td>
                                    <td className="p-3 text-gray-600">
                                        {product.location ? (
                                            <span className="flex items-center gap-1">
                                                <span className="text-indigo-500 text-xs">📍</span>
                                                {product.location}
                                            </span>
                                        ) : (
                                            <span className="text-gray-400">-</span>
                                        )}
                                    </td>
                                    <td className="p-3 text-right font-mono">{product.stock_actual}</td>
                                    <td className="p-3 text-right font-mono text-gray-500">{product.stock_min}</td>
                                    <td className="p-3 text-center">
                                        <span className={`px-2 py-1 text-xs font-semibold rounded-full ${
                                            product.status === 'OK' ? 'bg-green-100 text-green-800' :
                                            product.status === 'Bajo stock' ? 'bg-yellow-100 text-yellow-800' :
                                            'bg-red-100 text-red-800'
                                        }`}>
                                            {product.status}
                                        </span>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            <AddProductModal
                isOpen={showAddModal}
                onClose={() => setShowAddModal(false)}
                onProductCreated={() => {
                    fetchInventory();
                    setShowAddModal(false);
                }}
            />
        </div>
    );
};

export default Inventory;