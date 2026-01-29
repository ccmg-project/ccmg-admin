// Component phân trang
import React from 'react';
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import './Pagination.css';

const Pagination = ({ total, page, limit, onPageChange }) => {
    const totalPages = Math.ceil(total / limit);

    // Không hiển thị nếu chỉ có 1 trang
    if (total === 0 || totalPages <= 1) return null;

    const handlePrev = () => {
        if (page > 1) onPageChange(page - 1);
    };

    const handleNext = () => {
        if (page < totalPages) onPageChange(page + 1);
    };

    // Render số trang với logic rút gọn (1 ... 3 4 5 ... 10)
    const renderPageNumbers = () => {
        const pages = [];

        // Luôn hiển thị trang 1
        pages.push(
            <button
                key={1}
                className={`page-btn ${page === 1 ? 'active' : ''}`}
                onClick={() => onPageChange(1)}
            >
                1
            </button>
        );

        let start = Math.max(2, page - 1);
        let end = Math.min(totalPages - 1, page + 1);

        if (page <= 3) {
            end = Math.min(totalPages - 1, 4);
        }
        if (page >= totalPages - 2) {
            start = Math.max(2, totalPages - 3);
        }

        if (start > 2) {
            pages.push(<span key="dots-start" className="px-2">...</span>);
        }

        for (let i = start; i <= end; i++) {
            pages.push(
                <button
                    key={i}
                    className={`page-btn ${page === i ? 'active' : ''}`}
                    onClick={() => onPageChange(i)}
                >
                    {i}
                </button>
            );
        }

        if (end < totalPages - 1) {
            pages.push(<span key="dots-end" className="px-2">...</span>);
        }

        // Luôn hiển thị trang cuối
        if (totalPages > 1) {
            pages.push(
                <button
                    key={totalPages}
                    className={`page-btn ${page === totalPages ? 'active' : ''}`}
                    onClick={() => onPageChange(totalPages)}
                >
                    {totalPages}
                </button>
            );
        }

        return pages;
    };

    return (
        <div className="pagination-container">
            <div className="pagination-controls">
                <button
                    className="page-btn"
                    onClick={handlePrev}
                    disabled={page === 1}
                >
                    <FiChevronLeft />
                </button>

                {renderPageNumbers()}

                <button
                    className="page-btn"
                    onClick={handleNext}
                    disabled={page === totalPages}
                >
                    <FiChevronRight />
                </button>
            </div>
        </div>
    );
};

export default Pagination;
