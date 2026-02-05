import React from 'react';
import PropTypes from 'prop-types';
import './MobileFab.css';

const MobileFab = ({ onClick, icon, title = "Menu" }) => {
    return (
        <button
            className="mobile-fab-btn"
            onClick={onClick}
            title={title}
        >
            {icon}
        </button>
    );
};

MobileFab.propTypes = {
    onClick: PropTypes.func.isRequired,
    icon: PropTypes.node.isRequired,
    title: PropTypes.string
};

export default MobileFab;
