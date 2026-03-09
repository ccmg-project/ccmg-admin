import { useState, useCallback } from 'react';
import useDebounce from './useDebounce';

/**
 * Hook tùy chỉnh để xử lý chức năng tìm kiếm có độ trễ (debounce)
 * @param {string} initialValue - Từ khóa tìm kiếm ban đầu
 * @param {number} delay - Thời gian trễ (debounce) tính bằng ms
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
