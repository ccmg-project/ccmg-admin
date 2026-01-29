// Hook theo dõi thời gian không hoạt động của user
import { useState, useEffect, useRef } from 'react';

export const useIdleTimeout = ({ onIdle, idleTimeout }) => {
    const [isIdle, setIsIdle] = useState(false);
    const timerRef = useRef(null);

    // Reset timer khi user hoạt động
    const resetTimer = () => {
        if (timerRef.current) {
            clearTimeout(timerRef.current);
        }
        timerRef.current = setTimeout(() => {
            setIsIdle(true);
            onIdle();
        }, idleTimeout);
    };

    // Xử lý khi có hoạt động
    const handleActivity = () => {
        if (isIdle) {
            setIsIdle(false);
        }
        resetTimer();
    };

    useEffect(() => {
        resetTimer();

        // Theo dõi các sự kiện người dùng
        const activityEvents = [
            'mousemove',
            'keydown',
            'mousedown',
            'scroll',
            'touchstart',
        ];

        activityEvents.forEach((event) => {
            window.addEventListener(event, handleActivity);
        });

        return () => {
            if (timerRef.current) {
                clearTimeout(timerRef.current);
            }
            activityEvents.forEach((event) => {
                window.removeEventListener(event, handleActivity);
            });
        };
    }, [idleTimeout, onIdle]);

    return isIdle;
};
