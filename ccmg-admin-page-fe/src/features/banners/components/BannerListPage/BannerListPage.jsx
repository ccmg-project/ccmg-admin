// Trang quản lý banner quảng cáo
import React, { useState } from 'react';
import { FiPlus } from 'react-icons/fi';
import './BannerListPage.css';

import { INITIAL_BANNERS } from '../../constants';
import BannerCard from '../BannerCard/BannerCard';
import BannerModal from '../BannerModal/BannerModal';
import ConfirmationModal from '../../../../components/common/ConfirmationModal';
import Pagination from '../../../../components/common/Pagination';

const BannerListPage = () => {
    const [banners, setBanners] = useState(INITIAL_BANNERS);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [currentBanner, setCurrentBanner] = useState(null);
    const [deleteModal, setDeleteModal] = useState({ isOpen: false, banner: null });

    // Phân trang
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 6;

    const paginatedBanners = banners.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
    );

    // Mở modal thêm/sửa
    const handleOpenModal = (banner = null) => {
        setCurrentBanner(banner);
        setIsModalOpen(true);
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setCurrentBanner(null);
    };

    // Lưu banner
    const handleSubmit = (formData) => {
        if (formData.id) {
            // Sửa banner
            setBanners(prev => prev.map(b => b.id === formData.id ? formData : b));
        } else {
            // Thêm mới
            setBanners(prev => [{ ...formData, id: Date.now() }, ...prev]);
        }
        handleCloseModal();
    };

    // Xóa banner
    const handleDelete = (id) => {
        const banner = banners.find(b => b.id === id);
        if (banner) {
            setDeleteModal({ isOpen: true, banner });
        }
    };

    const onConfirmDelete = () => {
        const { banner } = deleteModal;
        if (!banner) return;

        setBanners(prev => prev.filter(b => b.id !== banner.id));
        setDeleteModal({ isOpen: false, banner: null });
    };

    return (
        <div className="banner-management-page">
            {/* Header */}
            <div className="banner-header">
                <h2>Quản lý Ads</h2>
                <button className="add-banner-btn" onClick={() => handleOpenModal()}>
                    <FiPlus size={20} />
                    <span>Thêm Banner Quảng Cáo</span>
                </button>
            </div>

            {/* Danh sách banner */}
            <div className="banner-grid">
                {paginatedBanners.map(banner => (
                    <BannerCard
                        key={banner.id}
                        banner={banner}
                        onEdit={handleOpenModal}
                        onDelete={handleDelete}
                    />
                ))}
            </div>

            {/* Phân trang */}
            <Pagination
                total={banners.length}
                page={currentPage}
                limit={itemsPerPage}
                onPageChange={(page) => setCurrentPage(page)}
            />

            {/* Modal thêm/sửa */}
            {isModalOpen && (
                <BannerModal
                    banner={currentBanner}
                    onClose={handleCloseModal}
                    onSubmit={handleSubmit}
                />
            )}

            {/* Modal xác nhận xóa */}
            <ConfirmationModal
                isOpen={deleteModal.isOpen}
                onClose={() => setDeleteModal({ isOpen: false, banner: null })}
                onConfirm={onConfirmDelete}
                title="Xóa Banner"
                message={`Bạn có chắc chắn muốn xóa banner "${deleteModal.banner?.title}"? Hành động này không thể hoàn tác.`}
                confirmLabel="Xóa Banner"
                isDanger={true}
            />
        </div>
    );
};

export default BannerListPage;
