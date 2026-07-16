export const commonIcons = [
  // --- NHÓM CƠ BẢN (Basic) ---
  { value: "Star", label: "Star (Ngôi sao)" },
  { value: "Heart", label: "Heart (Trái tim)" },
  { value: "CheckCircle", label: "Check Circle (Dấu check tròn)" },
  { value: "Check", label: "Check (Dấu check)" },
  { value: "XCircle", label: "X Circle (Dấu X tròn)" },
  { value: "AlertCircle", label: "Alert Circle (Cảnh báo)" },
  { value: "Info", label: "Info (Thông tin)" },
  
  // --- NHÓM LIÊN HỆ & MẠNG XÃ HỘI ---
  { value: "Mail", label: "Mail (Email)" },
  { value: "Phone", label: "Phone (Điện thoại)" },
  { value: "MapPin", label: "Map Pin (Địa điểm)" },
  { value: "Facebook", label: "Facebook" },
  { value: "Instagram", label: "Instagram" },
  { value: "Twitter", label: "Twitter / X" },
  { value: "Youtube", label: "YouTube" },
  { value: "TikTok", label: "TikTok" },
  { value: "LinkedIn", label: "LinkedIn" },
  { value: "Messenger", label: "Messenger" },
  { value: "WhatsApp", label: "WhatsApp" },
  { value: "Telegram", label: "Telegram" },
  
  // --- NHÓM THỜI GIAN & HỌC TẬP (Giáo dục) ---
  { value: "Calendar", label: "Calendar (Lịch)" },
  { value: "Clock", label: "Clock (Đồng hồ)" },
  { value: "Video", label: "Video (Học trực tuyến)" },
  { value: "BookOpen", label: "Book (Sách/Giáo trình)" },
  { value: "Award", label: "Award (Chứng chỉ/Giải thưởng)" },
  { value: "GraduationCap", label: "Graduation Cap (Sinh viên/Tốt nghiệp)" },
  { value: "FileText", label: "File Text (Kiến thức/Văn bản)" },
  
  // --- NHÓM KINH DOANH & PHÁP LÝ (Bất động sản) ---
  { value: "Scale", label: "Scale (Pháp luật/Cán cân)" },
  { value: "LineChart", label: "Line Chart (Thị trường/Biểu đồ)" },
  { value: "BarChart", label: "Bar Chart (Biểu đồ cột)" },
  { value: "Briefcase", label: "Briefcase (Kỹ năng/Hành nghề)" },
  { value: "Home", label: "Home (Nhà/Dự án)" },
  { value: "Building", label: "Building (Tòa nhà)" },
  { value: "House", label: "House (Nhà mẫu)" },
  { value: "Building2", label: "Building 2 (Cao ốc/Dự án)" },
  { value: "MapPinned", label: "Map Pinned (Vị trí dự án)" },
  { value: "KeyRound", label: "Key Round (Bàn giao/Chìa khóa)" },
  { value: "Landmark", label: "Landmark (Ngân hàng/Pháp lý)" },
  { value: "BadgeDollarSign", label: "Badge Dollar (Đầu tư/Tài chính)" },
  
  // --- NHÓM MARKETING & QUẢNG CÁO ---
  { value: "Megaphone", label: "Megaphone (Quảng cáo/Thông báo)" },
  { value: "Target", label: "Target (Mục tiêu/Lead)" },
  { value: "BadgePercent", label: "Badge Percent (Ưu đãi)" },
  { value: "MousePointerClick", label: "Mouse Pointer Click (CTA)" },
  { value: "Send", label: "Send (Gửi thông tin)" },
  { value: "Gift", label: "Gift (Quà tặng/Bonus)" },
  
  // --- NHÓM NGƯỜI DÙNG & TƯƠNG TÁC ---
  { value: "User", label: "User (Giảng viên/Người dùng)" },
  { value: "Users", label: "Users (Khách hàng/Đám đông)" },
  { value: "ShoppingCart", label: "Shopping Cart (Giỏ hàng)" },
  { value: "Settings", label: "Settings (Cài đặt)" },
  { value: "Search", label: "Search (Tìm kiếm)" },
  { value: "Menu", label: "Menu (Danh mục)" },
  { value: "Bell", label: "Bell (Thông báo)" },
  { value: "MessageCircle", label: "Message Circle (Tin nhắn)" },
  
  // --- NHÓM ĐIỀU HƯỚNG & HÀNH ĐỘNG ---
  { value: "Play", label: "Play (Phát)" },
  { value: "PlayCircle", label: "Play Circle (Phát tròn)" },
  { value: "ChevronRight", label: "Chevron Right (Mũi tên phải)" },
  { value: "ArrowRight", label: "Arrow Right (Mũi tên phải đặc)" },
];

// fonts list
type fontsProps = {
  value: string;
  label: string;
};

export const fontsList: fontsProps[] = [
  // --- NHÓM SANS-SERIF (Không chân - Hiện đại, Dễ đọc) ---
  { value: "Inter, sans-serif", label: "Inter" },
  { value: "Roboto, sans-serif", label: "Roboto" },
  { value: "'Open Sans', sans-serif", label: "Open Sans" },
  { value: "Lato, sans-serif", label: "Lato" },
  { value: "Montserrat, sans-serif", label: "Montserrat" },
  { value: "Poppins, sans-serif", label: "Poppins" },
  { value: "Nunito, sans-serif", label: "Nunito" }, // Bo tròn, thân thiện
  { value: "Raleway, sans-serif", label: "Raleway" }, // Thanh mảnh, sang trọng
  { value: "Oswald, sans-serif", label: "Oswald" }, // Mạnh mẽ, dùng cho Tiêu đề
  { value: "Quicksand, sans-serif", label: "Quicksand" }, // Bo tròn hiện đại
  { value: "'Be Vietnam Pro', sans-serif", label: "Be Vietnam Pro" }, // Rất tốt cho tiếng Việt

  // --- NHÓM SERIF (Có chân - Trang trọng, Cổ điển) ---
  { value: "'Playfair Display', serif", label: "Playfair Display" }, // Sang trọng, thời trang
  { value: "Merriweather, serif", label: "Merriweather" }, // Dễ đọc, báo chí
  { value: "Lora, serif", label: "Lora" }, // Nghệ thuật, viết lách
  { value: "'Roboto Slab', serif", label: "Roboto Slab" }, // Cứng cáp, hình học
  { value: "'PT Serif', serif", label: "PT Serif" },

  // --- NHÓM DISPLAY / HANDWRITING (Viết tay, Cách điệu) ---
  { value: "'Dancing Script', cursive", label: "Dancing Script" }, // Viết tay mềm mại
  { value: "Pacifico, cursive", label: "Pacifico" }, // Vui nhộn, kiểu retro
  { value: "Lobster, cursive", label: "Lobster" }, // Đậm, nổi bật
  { value: "'Satisfy', cursive", label: "Satisfy" }, // Giống chữ ký
  { value: "'Great Vibes', cursive", label: "Great Vibes" }, // Thư pháp, đám cưới

  // --- NHÓM MONOSPACE (Đơn lập - Code, Kỹ thuật) ---
  { value: "'Roboto Mono', monospace", label: "Roboto Mono" },
  { value: "'Fira Code', monospace", label: "Fira Code" },

  // --- SYSTEM DEFAULT (Mặc định máy) ---
  {
    value: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    label: "System Default",
  },
];

export const SYSTEM_VARIABLES = [
  // --- NHÓM THÔNG TIN SALE (USER) ---
  {
    label: "Tên nhân viên",
    value: "{{user.name}}",
    type: "text",
  },
  {
    label: "Số điện thoại (Hotline/Zalo)",
    value: "{{user.phone}}",
    type: "phone", // Dùng cho action Call & Zalo
  },
  {
    label: "Email nhân viên",
    value: "{{user.email}}",
    type: "email", // Dùng cho action Email
  },
  {
    label: "Website/Facebook cá nhân",
    value: "{{user.website}}",
    type: "url", // Dùng cho action Navigate
  },
  {
    label: "Ảnh đại diện (Avatar)",
    value: "{{user.avatar}}",
    type: "image", // Dùng cho src của thẻ img
  },

  // --- NHÓM DỰ ÁN (PROJECT) ---
  {
    label: "Tên dự án",
    value: "{{project.name}}",
    type: "text",
  },
  {
    label: "Mã dự án/Mã căn",
    value: "{{project.code}}",
    type: "text", // Dùng cho action Copy hoặc tiêu đề
  },
  {
    label: "Link Sa bàn ảo (360)",
    value: "{{project.virtual_tour}}",
    type: "url", // Dùng cho action Navigate
  },

  // --- NHÓM THANH TOÁN (PAYMENT) ---
  {
    label: "Tên Ngân hàng",
    value: "{{payment.bank_name}}",
    type: "text",
  },
  {
    label: "Số Tài Khoản",
    value: "{{payment.account_number}}",
    type: "text", // Dùng cho action Copy (Quan trọng)
  },
  {
    label: "Chủ Tài Khoản",
    value: "{{payment.bank_owner}}",
    type: "text",
  },
  {
    label: "Nội dung chuyển khoản",
    value: "{{payment.transfer_content}}",
    type: "text", // Dùng cho action Copy
  },
];
