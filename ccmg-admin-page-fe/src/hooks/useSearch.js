import { useState, useCallback } from 'react';
import useDebounce from './useDebounce';

/**
 * Custom hook for search functionality with debounce
 * @param {string} initialValue - Initial search term
 * @param {number} delay - Debounce delay in ms
 * @returns {object} { searchTerm, debouncedSearchTerm, setSearchTerm, handleSearchChange, clearSearch }
 */
const useSearch = (initialValue = '', delay = 300) => {
    const [searchTerm, setSearchTerm] = useState(initialValue);
    const debouncedSearchTerm = useDebounce(searchTerm, delay);

    const handleSearchChange = useCallback((e) => {
        setSearchTerm(e.target.value);
    }, []);

    const clearSearch = useCallback(() => {
        setSearchTerm('');
    }, []);

    return {
        searchTerm,
        debouncedSearchTerm,
        setSearchTerm,
        handleSearchChange,
        clearSearch
    };
};

export default useSearch;
