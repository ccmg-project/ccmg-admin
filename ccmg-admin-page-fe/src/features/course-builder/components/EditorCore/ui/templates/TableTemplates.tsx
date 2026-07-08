import React from "react";
import { Table } from "../../components"; // Import component Table của bạn
import { getThumbnailThemeColor } from "./utils/themeHelper";

// base style
const BASE_STYLE = {
  color: "#333333",
  borderColor: "#e5e7eb",
  borderWidth: "1px",
  borderStyle: "solid",
  textAlign: "left",
  verticalAlign: "middle",
  fontWeight: "normal",
  headerBgColor: "#f3f4f6",
  headerTextColor: "#111827",
  evenRowColor: "#ffffff",
  oddRowColor: "#f9fafb",
  cellPadding: "12px",
  zIndex: 0,
};

// Tạo nhanh cấu trúc data cho Table
const createTableData = (rows: string[][],) => {
  return rows.map((row) =>
    row.map((text) => ({
      value: text,
      rowSpan: 1,
      colSpan: 1,
      visible: true,
      layout: "vertical",
      image: null,
      imageWidth: "100px",
    })),
  );
};

// Type Definition
type TableConfig = {
  name: string;
  category: string;
  data: string[][];
  hasHeader?: boolean;
  style?: {
    default?: Partial<typeof BASE_STYLE & { [key: string]: any }>;
    hover?: any;
  };
};

// Factory Function
const createTableTemplate = (config: TableConfig) => {
  // Merge Style
  const mergedStyle = {
    default: {
      ...BASE_STYLE,
      ...config.style?.default,
    },
    hover: config.style?.hover || {},
  };

  const {
    headerBgColor,
    headerTextColor,
    evenRowColor,
    oddRowColor,
    borderColor,
    borderWidth,
    borderStyle,
    color,
    textAlign,
  } = mergedStyle.default;

  const hasHeader = config.hasHeader !== undefined ? config.hasHeader : true;
  const tableData = createTableData(config.data);

  // Component thật
  const component = (
    <Table
      content={{
        data: tableData,
        hasHeader: hasHeader,
        activeCell: null,
        actions: [],
      }}
      style={mergedStyle}
    />
  );

  //Thumbnail
  const thumbnail = (
    <div className="w-full h-full flex items-center justify-center p-2 overflow-hidden bg-white dark:bg-transparent transition-colors">
      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: "6px", // Font siêu nhỏ cho thumbnail
          tableLayout: "fixed",
          color: getThumbnailThemeColor(color, "text"),
        }}
      >
        <tbody>
          {/* render 3 dòng để demo style */}
          {config.data.slice(0, 3).map((row, rIndex) => {
            const isHeaderRow = hasHeader && rIndex === 0;
            let bg = evenRowColor;
            if (isHeaderRow) bg = headerBgColor;
            else if (rIndex % 2 !== 0) bg = oddRowColor;

            return (
              <tr key={rIndex} style={{ backgroundColor: getThumbnailThemeColor(bg, "bg") }}>
                {row.map((text, cIndex) => (
                  <td
                    key={cIndex}
                    style={{
                      border: `${borderWidth} ${borderStyle} ${getThumbnailThemeColor(
                        borderColor,
                        "border"
                      )}`,
                      padding: "2px",
                      fontWeight: isHeaderRow ? "bold" : "normal",
                      color: isHeaderRow
                        ? getThumbnailThemeColor(headerTextColor, "text")
                        : getThumbnailThemeColor(color, "text"),
                      textAlign: textAlign as any,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                    }}
                  >
                    {text}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return { component, thumbnail };
};

// table templates
const TABLE_TEMPLATES: TableConfig[] = [
  // --- NHÓM 1: BASIC TABLES ---
  {
    category: "Basic Tables",
    name: "Simple Grid",
    hasHeader: true,
    data: [
      ["Product", "Price", "Stock"],
      ["Laptop X", "$999", "10"],
      ["Mouse Y", "$25", "50"],
    ],
    style: {
      default: {
        borderColor: "#d1d5db",
        headerBgColor: "#f3f4f6",
        evenRowColor: "#ffffff",
        oddRowColor: "#ffffff", // Không so le màu
      },
    },
  },
  {
    category: "Basic Tables",
    name: "Striped Rows",
    hasHeader: true,
    data: [
      ["#", "Full Name", "Role"],
      ["1", "John Doe", "Admin"],
      ["2", "Jane Smith", "Editor"],
      ["3", "Bob Johnson", "Viewer"],
    ],
    style: {
      default: {
        headerBgColor: "#e5e7eb",
        evenRowColor: "#ffffff",
        oddRowColor: "#f9fafb", // Màu so le nhẹ
        borderColor: "#e5e7eb",
      },
    },
  },

  // --- NHÓM 2: MARKETING / PRICING ---
  {
    category: "Marketing",
    name: "Pricing Comparison",
    hasHeader: true,
    data: [
      ["Feature", "Basic", "Pro"],
      ["Users", "1", "Unlimited"],
      ["Storage", "10GB", "1TB"],
      ["Support", "Email", "24/7"],
    ],
    style: {
      default: {
        textAlign: "center", // Căn giữa cho bảng giá
        headerBgColor: "#3b82f6", // Header xanh dương
        color: "#1f2937",
        evenRowColor: "#eff6ff", // Xanh nhạt xen kẽ
        oddRowColor: "#ffffff",
        borderColor: "#bfdbfe",
        fontWeight: "500",
      },
    },
  },
  {
    category: "Marketing",
    name: "Dark Header",
    hasHeader: true,
    data: [
      ["Rank", "Team", "Points"],
      ["1", "Dragon", "980"],
      ["2", "Phoenix", "850"],
    ],
    style: {
      default: {
        headerBgColor: "#111827", // Header đen
        headerTextColor: "#ffffff",
        evenRowColor: "#f3f4f6",
        oddRowColor: "#ffffff",
        borderColor: "#d1d5db",
      },
    },
  },

  // --- NHÓM 3: MINIMAL ---
  {
    category: "Minimal",
    name: "Horizontal Lines",
    hasHeader: true,
    data: [
      ["Project", "Status", "Due"],
      ["Website", "Done", "Oct 20"],
      ["Mobile App", "In Progress", "Nov 15"],
    ],
    style: {
      default: {
        borderWidth: "0px", // Ẩn viền xung quanh
        // Component Table của bạn áp dụng border cho td/th
        // Để làm kiểu chỉ có gạch ngang, cần CSS tùy biến (border-bottom)
        // Với setup hiện tại, ta có thể làm viền rất nhạt hoặc màu trắng cho viền dọc (khó hơn)
        // Tạm thời làm bảng viền mỏng tinh tế:
        borderColor: "#f3f4f6",
        headerBgColor: "#ffffff",
        evenRowColor: "#ffffff",
        oddRowColor: "#ffffff",
        cellPadding: "16px", // Thoáng hơn
      },
    },
  },
];

// export group template
export const TableTemplateGroups = Object.entries(
  TABLE_TEMPLATES.reduce(
    (acc, config) => {
      if (!acc[config.category]) {
        acc[config.category] = [];
      }
      const { component, thumbnail } = createTableTemplate(config);
      acc[config.category].push({
        name: config.name,
        component: component,
        thumbnail: thumbnail,
      });
      return acc;
    },
    {} as Record<
      string,
      Array<{
        name: string;
        component: React.ReactNode;
        thumbnail: React.ReactNode;
      }>
    >,
  ),
).map(([category, items]) => ({
  category,
  items,
}));
