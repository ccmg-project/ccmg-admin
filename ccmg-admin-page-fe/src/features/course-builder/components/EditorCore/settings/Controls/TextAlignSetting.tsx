import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
} from "lucide-react";
import IconRadioGroup from "./IconRadioGroup";

export const TextAlignSetting = ({ value, onChange }: any) => {
  return (
    <IconRadioGroup
      label="Align" // Tiếng Anh ngắn gọn hoặc "Căn chỉnh"
      value={value}
      onChange={onChange}
      options={[
        { value: "left", icon: <AlignLeft size={16} />, tooltip: "Trái" },
        { value: "center", icon: <AlignCenter size={16} />, tooltip: "Giữa" },
        { value: "right", icon: <AlignRight size={16} />, tooltip: "Phải" },
        { value: "justify", icon: <AlignJustify size={16} />, tooltip: "Đều" }, // Thêm Justify cho đủ bộ
      ]}
    />
  );
};