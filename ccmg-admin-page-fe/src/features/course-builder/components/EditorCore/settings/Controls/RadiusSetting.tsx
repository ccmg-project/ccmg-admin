import {
  InputNumber,
  Tooltip,
  Typography,
} from "antd";
import { Link2, Link2Off } from "lucide-react";
import { useState, useEffect } from "react";
import { SliderSetting } from "./SliderSetting";

const { Text } = Typography;

interface RadiusSettingProps {
  label?: string;
  values: {
    tl: number;
    tr: number;
    bl: number;
    br: number;
  };
  onChange: (newValues: {
    tl: number;
    tr: number;
    bl: number;
    br: number;
  }) => void;
}

export const RadiusSetting = ({
  label,
  values = { tl: 0, tr: 0, bl: 0, br: 0 },
  onChange,
}: RadiusSettingProps) => {
  const [isLinked, setIsLinked] = useState(
    values.tl === values.tr &&
      values.tr === values.br &&
      values.br === values.bl
  );

  useEffect(() => {
    if (
      values.tl !== values.tr ||
      values.tr !== values.br ||
      values.br !== values.bl
    )
      setIsLinked(false);
  }, [values]);

  const handleCommonChange = (val: number | null) => {
    const value = val || 0;
    onChange({ tl: value, tr: value, bl: value, br: value });
  };

  const handleIndividualChange = (
    key: keyof typeof values,
    val: number | null
  ) => {
    const newValues = { ...values, [key]: val || 0 };
    onChange(newValues);
  };

  const toggleLink = () => {
    const newLinkState = !isLinked;
    setIsLinked(newLinkState);
    // Khi bấm link, đồng bộ tất cả theo giá trị của Top-Left
    if (newLinkState) {
      handleCommonChange(values?.tl || 0);
    }
  };

  
  // ---- HELPER RENDER 
  // render input ở góc
  const renderCornerInput = (
    key: keyof typeof values,
    labelStr: string
  ) => (
    <div className="flex flex-col items-center w-[60px]">
      <InputNumber
        value={values[key]}
        onChange={(v) => handleIndividualChange(key, v)}
        className="w-full text-center text-xs px-0 !bg-white shadow-sm border-gray-200"
        size="small"
        controls={false}
        placeholder="0"
        min={0}
      />
      <span className="text-[9px] text-gray-400 mt-1 font-medium tracking-wider">
        {labelStr}
      </span>
    </div>
  );

  // component box ở chính giữa
  const PreviewBox = () => (
    <div
      className="flex-1 h-16 mx-2 bg-blue-50 border-2 border-blue-400 flex items-center justify-center transition-all duration-300 ease-in-out"
      style={{
        borderRadius: `${values.tl}px ${values.tr}px ${values.br}px ${values.bl}px`,
      }}
    >
      <div className="w-6 h-6 rounded-full bg-blue-200 opacity-30"></div>
    </div>
  );

  // render box model view 
  const renderBoxModelView = () => (
    <div className="bg-gray-100 p-3 rounded-lg border border-gray-200 mt-2">
      {/* Hàng trên: TL - TR */}
      <div className="flex justify-between">
        {renderCornerInput("tl", "TL")}
        {renderCornerInput("tr", "TR")}
      </div>

      {/* Hàng giữa: Preview Box */}
      <div className="flex my-1">
        <PreviewBox />
      </div>

      {/* Hàng dưới: BL - BR */}
      <div className="flex justify-between">
        {renderCornerInput("bl", "BL")}
        {renderCornerInput("br", "BR")}
      </div>
    </div>
  );

  return (
    <div className="mb-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-1">
        {label && (
          <Text className="text-xs font-semibold text-gray-700">{label}</Text>
        )}

        <Tooltip
          title={
            isLinked
              ? "Hủy liên kết (Chỉnh từng góc)"
              : "Liên kết (Chỉnh tất cả)"
          }
        >
          <button
            onClick={toggleLink}
            className={`p-1 rounded transition-colors ${
              isLinked
                ? "bg-blue-50 text-blue-600"
                : "text-gray-400 hover:text-gray-600 hover:bg-gray-100"
            }`}
          >
            {isLinked ? <Link2 size={16} /> : <Link2Off size={16} />}
          </button>
        </Tooltip>
      </div>

      <div>
        {isLinked ? (
          /*  LINKED  */
          <div className="mt-1">
            <SliderSetting
              value={values?.tl || 0} 
              onChange={handleCommonChange}
              min={0}
              max={100} 
              unit="px"
            />
          </div>
        ) : (
          /*  UNLINKED */
          renderBoxModelView()
        )}
      </div>
    </div>
  );
};
