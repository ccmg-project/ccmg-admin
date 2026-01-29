// Component hiển thị thống kê số liệu người dùng
import React from 'react';
import { FiUsers, FiUserCheck, FiUserX } from 'react-icons/fi';

const UserStats = ({ stats }) => {
    return (
        <div className="stats-container">
            {stats.map((stat, index) => (
                <div key={index} className={`stat-card ${stat.color}`}>
                    <div className="stat-info">
                        <h6>{stat.label}</h6>
                        <h2>{stat.value}</h2>
                    </div>
                    <div className="stat-icon">
                        {stat.icon}
                    </div>
                </div>
            ))}
        </div>
    );
};

export default UserStats;
