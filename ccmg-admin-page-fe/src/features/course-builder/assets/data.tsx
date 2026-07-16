import {
  Database,
  FileText,
  FolderOpen,
  FormInput,
  LayoutDashboard,
  Library,
  Mail,
  Settings,
  Users,
  Tag,
  Presentation,
  Briefcase,
} from "lucide-react";
import { type ReactNode } from "react";

export type mainMenuItemsType = {
  key: string;
  icon: ReactNode;
  label: string;
  roles?: string[]; // Allowed roles
};

export const mainMenuItems: mainMenuItemsType[] = [
  {
    key: "/",
    icon: <LayoutDashboard size={18} />,
    label: "Tổng quan",
  },
  {
    key: "/landing-pages",
    icon: <FileText size={18} />,
    label: "Landing Pages",
    roles: ["marketing", "admin"],
  },
  {
    key: "/leads",
    icon: <Users size={18} />,
    label: "Khách hàng",
  },
  {
    key: "/sales/profile",
    icon: <Briefcase size={18} />,
    label: "Hồ sơ cá nhân",
  },
  {
    key: "/sales/projects",
    icon: <Presentation size={18} />,
    label: "Dự án của tôi",
    roles: ["sale", "admin"],
  },
  {
    key: "/resources",
    icon: <FolderOpen size={18} />,
    label: "Tài nguyên",
  },
  {
    key: "/settings",
    icon: <Settings size={18} />,
    label: "Cài đặt",
  },
];

export type subMenuItemsType = {
  key: string;
  icon: ReactNode;
  label: string;
};

export const subMenuItems: subMenuItemsType[] = [
  {
    key: "/landing-pages/pages",
    icon: <FileText size={16} />,
    label: "Pages",
  },
  {
    key: "/landing-pages/templates",
    icon: <Library size={16} />,
    label: "Thư viện mẫu",
  },
  {
    key: "/landing-pages/form-config",
    icon: <FormInput size={16} />,
    label: "Cấu hình form",
  },
  {
    key: "/landing-pages/tags",
    icon: <Tag size={16} />,
    label: "Tags",
  },
  {
    key: "/landing-pages/email",
    icon: <Mail size={16} />,
    label: "Yêu mẫu",
  },
  {
    key: "/landing-pages/data-labels",
    icon: <Database size={16} />,
    label: "Data Labels",
  },
];

export type ProjectDataType = {
  id: string;
  name: string;
  status: string;
  createdDate: string;
  views: number;
  conversions: number;
  revenue: string;
};

export const commonIcons = [
  { value: "Star", label: "Star" },
  { value: "Heart", label: "Heart" },
  { value: "CheckCircle", label: "Check Circle" },
  { value: "XCircle", label: "X Circle" },
  { value: "AlertCircle", label: "Alert Circle" },
  { value: "Info", label: "Info" },
  { value: "Mail", label: "Mail" },
  { value: "Phone", label: "Phone" },
  { value: "MapPin", label: "Map Pin" },
  { value: "Calendar", label: "Calendar" },
  { value: "Clock", label: "Clock" },
  { value: "User", label: "User" },
  { value: "Users", label: "Users" },
  { value: "ShoppingCart", label: "Shopping Cart" },
  { value: "Home", label: "Home" },
  { value: "Settings", label: "Settings" },
  { value: "Search", label: "Search" },
  { value: "Menu", label: "Menu" },
  { value: "Bell", label: "Bell" },
  { value: "MessageCircle", label: "Message Circle" },
  { value: "Facebook", label: "Facebook" },
  { value: "Instagram", label: "Instagram" },
  { value: "Twitter", label: "Twitter / X" },
  { value: "Youtube", label: "YouTube" },
  { value: "TikTok", label: "TikTok" },
  { value: "LinkedIn", label: "LinkedIn" },
  { value: "Messenger", label: "Messenger" },
  { value: "WhatsApp", label: "WhatsApp" },
  { value: "Telegram", label: "Telegram" },
  { value: "Video", label: "Video" },
  { value: "BookOpen", label: "Book Open" },
  { value: "Award", label: "Award" },
  { value: "GraduationCap", label: "Graduation Cap" },
  { value: "FileText", label: "File Text" },
  { value: "Scale", label: "Scale" },
  { value: "LineChart", label: "Line Chart" },
  { value: "BarChart", label: "Bar Chart" },
  { value: "Briefcase", label: "Briefcase" },
  { value: "House", label: "House" },
  { value: "Building", label: "Building" },
  { value: "Building2", label: "Building 2" },
  { value: "MapPinned", label: "Map Pinned" },
  { value: "KeyRound", label: "Key Round" },
  { value: "Landmark", label: "Landmark" },
  { value: "BadgeDollarSign", label: "Badge Dollar Sign" },
  { value: "Megaphone", label: "Megaphone" },
  { value: "Target", label: "Target" },
  { value: "BadgePercent", label: "Badge Percent" },
  { value: "MousePointerClick", label: "Mouse Pointer Click" },
  { value: "Send", label: "Send" },
  { value: "Gift", label: "Gift" },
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
