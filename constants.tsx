import React from 'react';
import { Product } from './types';

export const MOCK_PRODUCTS: Product[] = [
  {
    id: '1',
    sku: 'PEN-001',
    name: 'Bolígrafo Bic Cristal Azul',
    baseUnit: 'Pieza',
    stockInBaseUnits: 120,
    minStock: 50,
    category: 'Escritura',
    presentations: [
      { id: 'p1', name: 'Pieza', factor: 1, price: 5.50, barcode: '7501020304051' },
      { id: 'p2', name: 'Caja (12)', factor: 12, price: 60.00, barcode: '7501020304052' }
    ]
  },
  {
    id: '2',
    sku: 'PAP-001',
    name: 'Hojas Bond Blanca A4 75g',
    baseUnit: 'Hoja',
    stockInBaseUnits: 2500,
    minStock: 1000,
    category: 'Papel',
    presentations: [
      { id: 'p3', name: 'Hoja Suelta', factor: 1, price: 0.50, barcode: '1001' },
      { id: 'p4', name: 'Paquete (500)', factor: 500, price: 180.00, barcode: '1002' },
      { id: 'p5', name: 'Caja (5 reamas)', factor: 2500, price: 850.00, barcode: '1003' }
    ]
  },
  {
    id: '3',
    sku: 'LIB-001',
    name: 'Libreta Profesional 100 Hojas',
    baseUnit: 'Pieza',
    stockInBaseUnits: 45,
    minStock: 20,
    category: 'Cuadernos',
    presentations: [
      { id: 'p6', name: 'Pieza', factor: 1, price: 28.50, barcode: '7509876543210' }
    ]
  }
];

export const ICONS = {
  Cart: () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
    </svg>
  ),
  Inventory: () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
    </svg>
  ),
  Dashboard: () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
    </svg>
  ),
  AI: () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
    </svg>
  ),
  List: () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
    </svg>
  )
};