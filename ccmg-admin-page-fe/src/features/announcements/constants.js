// Constants cho module thông báo

// Các loại thông báo
export const ANNOUNCEMENT_TYPES = {
    EXAM: 'exam',       // Lịch thi
    NEWS: 'news',       // Tin tức
    SYSTEM: 'system',   // Hệ thống
};

// Style cho từng loại thông báo
export const ANNOUNCEMENT_TYPE_LABELS = {
    [ANNOUNCEMENT_TYPES.EXAM]: { label: 'Lịch thi', color: 'var(--color-primary-light)', bgColor: '#f3e8ff' },
    [ANNOUNCEMENT_TYPES.NEWS]: { label: 'Tin tức', color: '#10b981', bgColor: '#d1fae5' },
    [ANNOUNCEMENT_TYPES.SYSTEM]: { label: 'Hệ thống', color: '#f59e0b', bgColor: '#fef3c7' },
};

// Dữ liệu mẫu cho development
export const INITIAL_ANNOUNCEMENTS = [
    {
        id: '1',
        title: 'Lịch thi sát hạch BĐS Tháng 10/2024',
        coverUrl: 'https://images.unsplash.com/photo-1517048676732-d65bc937f952?w=800&auto=format&fit=crop&q=60',
        targetUrl: 'https://example.com/exam-schedule-oct',
        order: 1,
        status: 'active',
                startDate: '2024-10-01T08:00:00',
        endDate: '2024-10-31T17:00:00',
        type: 'exam',
    },
    {
        id: '2',
        title: 'Thông báo bảo trì hệ thống định kỳ',
        coverUrl: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&auto=format&fit=crop&q=60',
        targetUrl: 'https://example.com/maintenance',
        order: 2,
        status: 'active',
                startDate: '2024-09-25T22:00:00',
        endDate: '2024-09-26T02:00:00',
        type: 'system',
    },
    {
        id: '3',
        title: 'Cập nhật tính năng mới: Bộ đề tự luyện',
        coverUrl: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=800&auto=format&fit=crop&q=60',
        targetUrl: 'https://example.com/new-features',
        order: 3,
        status: 'inactive',
                startDate: '2024-09-20T09:00:00',
        endDate: null,
        type: 'news',
    },
    {
        id: '4',
        title: 'Cập nhật tính năng mới: Bộ đề tự luyện',
        coverUrl: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=800&auto=format&fit=crop&q=60',
        targetUrl: 'https://example.com/new-features',
        order: 3,
        status: 'inactive',
                startDate: '2024-09-20T09:00:00',
        endDate: null,
        type: 'news',
    },
    {
        id: '5',
        title: 'Cập nhật tính năng mới: Bộ đề tự luyện',
        coverUrl: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=800&auto=format&fit=crop&q=60',
        targetUrl: 'https://example.com/new-features',
        order: 3,
        status: 'inactive',
                startDate: '2024-09-20T09:00:00',
        endDate: null,
        type: 'news',
    },
];
