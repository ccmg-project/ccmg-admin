// Thanh tab điều hướng nhanh
import React from 'react';
import PropTypes from 'prop-types';
import './Tabbar.css';

const Tabbar = ({ activeTab, onTabChange }) => {
  // Danh sách các tab
  const tabs = [
    { id: 'question-list', label: 'Danh sách câu hỏi', icon: '📝' },
    { id: 'add-question', label: 'Thêm câu hỏi', icon: '➕' },
    { id: 'preview-question', label: 'Xem trước', icon: '👁️' },
  ];

  return (
    <nav className="tabbar">
      <div className="container">
        <div className="tabbar-inner">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              className={`tabbar-item ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => onTabChange(tab.id)}
            >
              <span className="tabbar-icon">{tab.icon}</span>
              <span className="tabbar-label">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>
    </nav>
  );
};

Tabbar.propTypes = {
  activeTab: PropTypes.string.isRequired,
  onTabChange: PropTypes.func.isRequired,
};

export default Tabbar;