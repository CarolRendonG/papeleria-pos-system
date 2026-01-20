// components/Autocomplete.tsx
import React, { useState, useRef, useEffect } from 'react';
import { useDebounce } from '../hooks/useDebounce';

interface AutocompleteProps<T> {
  placeholder: string;
  fetchSuggestions: (query: string) => Promise<T[]>;
  renderSuggestion: (suggestion: T) => React.ReactNode;
  onSelect: (item: T) => void;
  getSuggestionValue: (suggestion: T) => string;
  initialValue?: string;
  onAddNew?: (inputValue: string) => void; // Optional callback for adding new items
  addNewLabel?: string; // Label for "Add new" option, e.g., "Agregar proveedor"
}

export const Autocomplete = <T extends {}>({
  placeholder,
  fetchSuggestions,
  renderSuggestion,
  onSelect,
  getSuggestionValue,
  initialValue = '',
  onAddNew,
  addNewLabel = 'Agregar nuevo'
}: AutocompleteProps<T>) => {
  const [inputValue, setInputValue] = useState(initialValue);
  const [suggestions, setSuggestions] = useState<T[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const debouncedQuery = useDebounce(inputValue, 300);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setInputValue(initialValue);
  }, [initialValue]);

  useEffect(() => {
    if (debouncedQuery.length > 1) {
      setIsLoading(true);
      fetchSuggestions(debouncedQuery)
        .then(setSuggestions)
        .finally(() => setIsLoading(false));
    } else {
      setSuggestions([]);
    }
  }, [debouncedQuery, fetchSuggestions]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (item: T) => {
    setInputValue(getSuggestionValue(item));
    onSelect(item);
    setShowSuggestions(false);
    setSuggestions([]);
  };

  return (
    <div className="relative w-full" ref={containerRef}>
      <input
        type="text"
        value={inputValue}
        onChange={(e) => {
          setInputValue(e.target.value);
          setShowSuggestions(true);
        }}
        onFocus={() => setShowSuggestions(true)}
        placeholder={placeholder}
        className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
      />
      {showSuggestions && (inputValue.length > 1) && (
        <div className="absolute z-10 w-full mt-1 bg-white rounded-md shadow-lg max-h-60 overflow-auto">
          {isLoading && <div className="p-2 text-gray-500">Buscando...</div>}
          {!isLoading && suggestions.length === 0 && debouncedQuery.length > 1 && (
            <div className="p-2">
              <span className="text-gray-500">No hay resultados</span>
              {onAddNew && (
                <button
                  type="button"
                  onClick={() => {
                    onAddNew(inputValue);
                    setShowSuggestions(false);
                  }}
                  className="ml-2 text-indigo-600 hover:text-indigo-800 font-medium"
                >
                  + {addNewLabel}
                </button>
              )}
            </div>
          )}
          <ul className="divide-y divide-gray-100">
            {suggestions.map((item, index) => (
              <li
                key={index}
                onClick={() => handleSelect(item)}
                className="p-2 hover:bg-indigo-500 hover:text-white cursor-pointer"
              >
                {renderSuggestion(item)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
