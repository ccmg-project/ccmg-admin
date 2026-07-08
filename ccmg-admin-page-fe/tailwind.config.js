/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['selector', '[data-theme="dark"]'],
  content: ["./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: "#1890ff",
        "primary-light": "#40a9ff",
        "accent-pink": "#ff4d6a",
        "text-secondary": "#8c8c8c",
        "border-default": "#f0f0f0",
        "bg-sidebar": "#fafafa",
        "bg-content": "#f5f5f5",
      },
      backgroundImage: {
        "bg-header": "linear-gradient(135deg, #1890ff 0%, #40a9ff 100%)",
        "gradient-primary": "linear-gradient(135deg, #1890ff 0%, #40a9ff 100%)",
        "gradient-blue-light": "linear-gradient(135deg, #e6f7ff 0%, #bae7ff 100%)",
      },
      boxShadow: {
        primary: "0 2px 6px rgba(24, 144, 255, 0.3)",
        "primary-lg": "0 2px 8px rgba(24, 144, 255, 0.4)",
      },
      spacing: {
        sidebar: "240px",
        select: "160px",
      },
      borderRadius: {
        button: "6px",
        card: "8px",
        logo: "10px",
      },
      fontSize: {
        xs: "12px",
        base: "16px",
        lg: "18px",
      },
      gap: {
        2.5: "10px",
        3: "12px",
        4: "16px",
        6: "24px",
      },
      padding: {
        2: "8px",
        4: "16px",
        6: "24px",
      },
      margin: {
        1: "4px",
        2: "8px",
        6: "24px",
      },
      height: {
        9: "36px",
        15: "60px",
      },
      width: {
        9: "36px",
        40: "160px",
        sidebar: "240px",
      },
      fontWeight: {
        medium: 500,
        semibold: 600,
        bold: 700,
      },
    },
  },
  plugins: [],
};
