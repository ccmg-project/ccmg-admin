import {
  InputNumber,
  Tooltip,
  Typography,
  Slider,
  Row,
  Col,
} from "antd";
import { Link2, Link2Off } from "lucide-react";
import { useState, useEffect } from "react";

const { Text } = Typography;

export type SpacingValues = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

interface SpacingControlProps {
  label?: string;
  values: SpacingValues;
  onChange: (newValues: SpacingValues) => void;
  min?: number;
  max?: number;
}

export const SpacingControl = ({
  label = "Padding",
  values,
  onChange,
  min = 0,
  max = 100,
}: SpacingControlProps) => {
  const isUniform =
    values.top === values.right &&
    values.right === values.bottom &&
    values.bottom === values.left;

  const [isLinked, setIsLinked] = useState(isUniform);

  useEffect(() => {
    if (!isUniform && isLinked) {
      setIsLinked(false);
    }
  }, [isLinked, isUniform]);

  const handleCommonChange = (val: number | null) => {
    const value = val || 0;
    onChange({ top: value, right: value, bottom: value, left: value });
  };

  const handleIndividualChange = (
    key: keyof SpacingValues,
    val: number | null
  ) => {
    const newValues = { ...values, [key]: val || 0 };
    onChange(newValues);
  };

  const toggleLink = () => {
    const newLinkState = !isLinked;
    setIsLinked(newLinkState);
    if (newLinkState) {
      handleCommonChange(values.top);
    }
  };

  // Input nhỏ gọn cho Box Model
  const BoxInput = ({
    val,
    handler,
    placeholder = "-",
  }: {
    val: number;
    handler: (v: number | null) => void;
    placeholder?: string;
  }) => (
    <InputNumber
      value={val}
      onChange={handler}
      min={min}
      max={max}
      size="small"
      controls={false}
      className="w-full text-center text-xs !bg-white shadow-sm border-gray-200"
      placeholder={placeholder}
      style={{ padding: 0 }}
    />
  );

  return (
    <div className="mb-4">
      {/* HEADER */}
      <div className="flex justify-between items-center mb-2">
        <Text className="text-xs font-semibold text-gray-700 min-w-[80px]">
          {label}
        </Text>
        <Tooltip title={isLinked ? "Hủy liên kết" : "Liên kết tất cả"}>
          <button
            onClick={toggleLink}
            className={`p-1 rounded transition-colors ${
              isLinked
                ? "bg-blue-50 text-blue-600"
                : "text-gray-400 hover:text-gray-600 hover:bg-gray-100"
            }`}
          >
            {isLinked ? <Link2 size={14} /> : <Link2Off size={14} />}
          </button>
        </Tooltip>
      </div>

      {/* BODY */}
      <div>
        {isLinked ? (
          // === MODE 1: LINKED (Slider) ===
          <Row gutter={8} align="middle">
            <Col flex="auto">
              <Slider
                min={min}
                max={max}
                value={values.top}
                onChange={handleCommonChange}
                tooltip={{ formatter: (value) => `${value}px` }}
              />
            </Col>
            <Col flex="50px">
              <InputNumber
                min={min}
                max={max}
                value={values.top}
                onChange={handleCommonChange}
                size="small"
                controls={false}
                className="w-full text-center"
              />
            </Col>
          </Row>
        ) : (
          // === MODE 2: UNLINKED (Box Model Visualizer) ===
          <div className="relative bg-[#F9FAFB] border border-gray-200 rounded-md p-3 select-none">
            {/* Grid 3x3 Layout */}
            <div className="grid grid-cols-3 gap-2 items-center justify-items-center relative z-10">
              {/* Row 1: Top */}
              <div className="col-start-2 w-full flex flex-col items-center">
                <div className="text-[9px] text-gray-400 mb-0.5 font-medium uppercase tracking-wide">
                  Top
                </div>
                <BoxInput
                  val={values.top}
                  handler={(v) => handleIndividualChange("top", v)}
                />
              </div>

              {/* Row 2: Left - Center - Right */}
              <div className="col-start-1 w-full flex flex-col items-center">
                <div className="text-[9px] text-gray-400 mb-0.5 font-medium uppercase tracking-wide">
                  Left
                </div>
                <BoxInput
                  val={values.left}
                  handler={(v) => handleIndividualChange("left", v)}
                />
              </div>

              {/* CENTER BOX (Visual Content) */}
              <div className="w-full h-10 bg-white border border-dashed border-gray-300 rounded shadow-sm flex items-center justify-center">
                <div className="w-3/4 h-1/2 bg-gray-50 rounded-sm border border-gray-100"></div>
              </div>

              <div className="col-start-3 w-full flex flex-col items-center">
                <div className="text-[9px] text-gray-400 mb-0.5 font-medium uppercase tracking-wide">
                  Right
                </div>
                <BoxInput
                  val={values.right}
                  handler={(v) => handleIndividualChange("right", v)}
                />
              </div>

              {/* Row 3: Bottom */}
              <div className="col-start-2 w-full flex flex-col items-center">
                <BoxInput
                  val={values.bottom}
                  handler={(v) => handleIndividualChange("bottom", v)}
                />
                <div className="text-[9px] text-gray-400 mt-0.5 font-medium uppercase tracking-wide">
                  Bottom
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
