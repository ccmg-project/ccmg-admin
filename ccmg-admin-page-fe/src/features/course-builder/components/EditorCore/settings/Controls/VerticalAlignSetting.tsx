import {
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
} from "lucide-react";
import  IconRadioGroup  from "./IconRadioGroup";

type VerticalAlignSettingProps = {
  value: string;
  onChange: (value: string) => void;
};

export const VerticalAlignSetting = ({ value, onChange }: VerticalAlignSettingProps) => {
  return (
    <IconRadioGroup
      label="Vertical"
      value={value}
      onChange={onChange}
      options={[
        { value: "flex-start", icon: <AlignVerticalJustifyStart size={16} />, tooltip: "Trên cùng" },
        { value: "center", icon: <AlignVerticalJustifyCenter size={16} />, tooltip: "Giữa dòng" },
        { value: "flex-end", icon: <AlignVerticalJustifyEnd size={16} />, tooltip: "Dưới cùng" },
      ]}
    />
  );
};
