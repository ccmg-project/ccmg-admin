import React, { useEffect } from 'react';
import PropTypes from 'prop-types';
import { FiX } from 'react-icons/fi';
import './MobileDrawer.css';

const MobileDrawer = ({ isOpen, onClose, title, children, className = '' }) => {
    // Prevent body scroll when drawer is open
    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
        return () => {
            document.body.style.overflow = '';
        };
    }, [isOpen]);

    return (
        <div className={`mobile-drawer-root ${isOpen ? 'open' : ''} ${className}`}>
            <div className="drawer-overlay" onClick={onClose} />
            <div className="drawer-content">
                <div className="drawer-header">
                    <h3>{title}</h3>
                    <button className="close-drawer-btn" onClick={onClose} aria-label="Đóng">
                        <FiX />
                    </button>
                </div>
                <div className="drawer-body">
                    {children}
                </div>
            </div>
        </div>
    );
};

MobileDrawer.propTypes = {
    isOpen: PropTypes.bool.isRequired,
    onClose: PropTypes.func.isRequired,
    title: PropTypes.string,
    children: PropTypes.node
};

export default MobileDrawer;
