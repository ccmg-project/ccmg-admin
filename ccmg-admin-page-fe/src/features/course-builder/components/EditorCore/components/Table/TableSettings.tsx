import { useNode } from "@craftjs/core";
import { Typography } from "antd";
import {
  Plus,
  Trash2,
  Merge,
  Split,
  Layout,
  Component,
  Maximize,
  Image as ImageIcon,
} from "lucide-react";

import {
  ColorSetting,
  SliderSetting,
  SelectSetting,
  ImageUploadSetting,
  VerticalAlignSetting,
  LayerSettings,
} from "../../settings/Controls";
import { TextAlignSetting } from "../../settings/Controls/TextAlignSetting";
import { SettingsSection } from "../../settings/Common/SettingsSection";
import { SettingsTabWrapper } from "../../settings/Common/SettingsTabWrapper";
import { useDevice } from "../../contexts/DeviceContext";
import { useResponsiveProp } from "../../hooks/useResponsiveProp";

const { Text } = Typography;

export const TableSettings = () => {
  const {
    data,
    hasHeader,
    activeCell,
    zIndex,
    actions: { setProp },
  } = useNode((node) => ({
    data: node.data.props.content?.data,
    hasHeader: node.data.props.content?.hasHeader,
    activeCell: node.data.props.content?.activeCell,
    zIndex: node.data.props.style?.default?.zIndex,
  }));

  const { propValue: color, setValue: setColor } = useResponsiveProp("color");
  const { propValue: borderColor, setValue: setBorderColor } =
    useResponsiveProp("borderColor");
  const { propValue: borderWidth, setValue: setBorderWidth } =
    useResponsiveProp("borderWidth");
  const { propValue: borderStyle, setValue: setBorderStyle } =
    useResponsiveProp("borderStyle");
  const { propValue: textAlign, setValue: setTextAlign } =
    useResponsiveProp("textAlign");
  const { propValue: headerBgColor, setValue: setHeaderBgColor } =
    useResponsiveProp("headerBgColor");
  const { propValue: evenRowColor, setValue: setEvenRowColor } =
    useResponsiveProp("evenRowColor");
  const { propValue: oddRowColor, setValue: setOddRowColor } =
    useResponsiveProp("oddRowColor");
  const { propValue: cellPadding, setValue: setCellPadding } =
    useResponsiveProp("cellPadding");
  const { propValue: fontWeight, setValue: setFontWeight } =
    useResponsiveProp("fontWeight");
  const { propValue: verticalAlign, setValue: setVerticalAlign } =
    useResponsiveProp("verticalAlign");

  // check device
  const { device } = useDevice();

  // Helper to resolve active cell data based on device
  const getActiveCellData = () => {
    if (!activeCell) return null;
    const cell = data[activeCell.row][activeCell.col];
    if (!cell) return null;

    if (typeof cell === "string") {
      return { value: cell, rowSpan: 1, colSpan: 1, visible: true };
    }

    // Default object
    let cellData = { ...cell };

    // Merge mobile props
    if (device === "mobile" && cell.mobile) {
      if (cell.mobile.image !== undefined) cellData.image = cell.mobile.image;
      if (cell.mobile.imageWidth !== undefined)
        cellData.imageWidth = cell.mobile.imageWidth;
      if (cell.mobile.layout !== undefined)
        cellData.layout = cell.mobile.layout;
    }

    return cellData;
  };

  const activeCellData = getActiveCellData();

  const hasImage =
    activeCellData &&
    typeof activeCellData === "object" &&
    activeCellData.image;

  // helper update cell
  const updateCellProp = (key: string, value: any) => {
    if (!activeCell) return;
    const { row, col } = activeCell;

    setProp((props: any) => {
      // Ensure content.data exists
      if (!props.content) props.content = {};

      let cell = props.content.data[row][col];

      const contentValue = ["value", "image"];

      if (contentValue.includes(key)) {
        cell[key] = value;
      } else {
        // logic Responsive
        if (device === "mobile") {
          if (!cell.mobile) cell.mobile = {};
          cell.mobile[key] = value;
        } else {
          cell[key] = value;
        }
      }
    });
  };

  // hàm thêm hàng
  const handleAddRow = () => {
    setProp((props: any) => {
      const cols = props.content.data[0].length;
      const newRow = Array.from({ length: cols }, () => ({
        value: "New Cell",
        rowSpan: 1,
        colSpan: 1,
        visible: true,
      }));
      props.content.data.push(newRow);
    });
  };

  // hàm thêm cột
  const handleAddCol = () => {
    setProp((props: any) => {
      props.content.data.forEach((row: any) => {
        row.push({
          value: "New Cell",
          rowSpan: 1,
          colSpan: 1,
          visible: true,
        });
      });
    });
  };

  // hàm xóa hàng
  const handleDeleteRow = () => {
    if (!activeCell) return;
    setProp((props: any) => {
      if (props.content.data.length > 1) {
        props.content.data.splice(activeCell.row, 1);
        props.content.activeCell = null;
      }
    });
  };

  // hàm xóa cột
  const handleDeleteCol = () => {
    if (!activeCell) return;
    setProp((props: any) => {
      if (props.content.data[0].length > 1) {
        props.content.data.forEach((row: any) => row.splice(activeCell.col, 1));
        props.content.activeCell = null;
      }
    });
  };

  // hàm merge sang phải
  const handleMergeRight = () => {
    if (!activeCell) return;
    const { row, col } = activeCell;

    setProp((props: any) => {
      const currentRow = props.content.data[row];
      const currentCell = currentRow[col];

      const currentSpan = currentCell.colSpan || 1;
      // index tiếp theo = index hiện tại + span
      const nextIndex = col + currentSpan;

      // kiểm tra xem có thể merge không
      if (nextIndex < currentRow.length) {
        const nextCell = currentRow[nextIndex];

        // logic merge sang phải
        if (nextCell && nextCell.visible !== false) {
          // Span mới = Span cũ + Span cột bên phải
          currentCell.colSpan =
            (currentCell.colSpan || 1) + (nextCell.colSpan || 1);
          nextCell.visible = false;
          nextCell.colSpan = 0;

          nextCell.data = "";
        }
      }
    });
  };

  // hàm merge xuống
  const handleMergeDown = () => {
    if (!activeCell) return;
    const { row, col } = activeCell;

    setProp((props: any) => {
      // kiểm tra xem có thể merge không
      const currentCell = props.content.data[row][col];
      const currentSpan = currentCell.rowSpan || 1;

      // index tiếp theo = index hiện tại + span
      const nextIndex = row + currentSpan;
      if (nextIndex < props.content.data.length) {
        const nextCell = props.content.data[nextIndex][col];

        // logic merge xuống
        if (nextCell && nextCell.visible !== false) {
          // Span mới = Span cũ + Span hàng bên dưới
          currentCell.rowSpan =
            (currentCell.rowSpan || 1) + (nextCell.rowSpan || 1);
          nextCell.visible = false;
          nextCell.rowSpan = 0;

          nextCell.data = "";
        }
      }
    });
  };

  // hàm split cell
  const handleSplitCell = () => {
    if (!activeCell) return;
    const { row, col } = activeCell;

    setProp((props: any) => {
      const currentCell = props.content.data[row][col];
      if (currentCell.colSpan > 1 || currentCell.rowSpan > 1) {
        // logic split cell
        const originalColSpan = currentCell.colSpan || 1;
        const originalRowSpan = currentCell.rowSpan || 1;

        currentCell.colSpan = 1;
        currentCell.rowSpan = 1;

        // logic split cell
        for (let i = 0; i < originalRowSpan; i++) {
          for (let j = 0; j < originalColSpan; j++) {
            if (i === 0 && j === 0) continue;
            const targetRow = props.content.data[row + i];
            if (targetRow && targetRow[col + j]) {
              targetRow[col + j].visible = true;
              targetRow[col + j].colSpan = 1;
              targetRow[col + j].rowSpan = 1;
            }
          }
        }
      }
    });
  };

  // hàm chèn ảnh vào ô
  const handleInsertImage = (url: string) => {
    // set url ảnh
    updateCellProp("image", url);
    // set kích thước ảnh
    updateCellProp("imageWidth", "100px");
  };

  // hàm xóa ảnh
  const handleRemoveImage = () => {
    updateCellProp("image", null);
    updateCellProp("imageWidth", "");
  };

  // hàm thay đổi kích thước ảnh
  const handleImageWidthChange = (width: number) => {
    updateCellProp("imageWidth", `${width}px`);
  };

  // hàm thay đổi bố cục ảnh
  const handleImageLayoutChange = (layout: string) => {
    updateCellProp("layout", layout);
  };

  // CONTENT TAB
  const contentTab = (
    <div className="space-y-2">
      <SettingsSection title="Structure" icon={<Layout size={16} />}>
        <div className="space-y-4">
          <div>
            <Text className="text-xs font-semibold text-gray-700 min-w-[80px] flex-shrink-0">
              Add & Delete
            </Text>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <button
                onClick={handleAddRow}
                className="flex items-center justify-center p-2 bg-gray-100 rounded hover:bg-gray-200 text-xs gap-1"
              >
                <Plus size={14} /> Row
              </button>
              <button
                onClick={handleAddCol}
                className="flex items-center justify-center p-2 bg-gray-100 rounded hover:bg-gray-200 text-xs gap-1"
              >
                <Plus size={14} /> Col
              </button>
              <button
                onClick={handleDeleteRow}
                className="flex items-center justify-center p-2 bg-red-50 border border-red-200 rounded hover:bg-red-100 text-xs gap-1 text-red-600"
              >
                <Trash2 size={14} /> Row
              </button>
              <button
                onClick={handleDeleteCol}
                className="flex items-center justify-center p-2 bg-red-50 border border-red-200 rounded hover:bg-red-100 text-xs gap-1 text-red-600"
              >
                <Trash2 size={14} /> Col
              </button>
            </div>
          </div>

          {activeCell ? (
            <div>
              <Text className="text-xs font-semibold text-gray-700 min-w-[80px] flex-shrink-0">
                Merge & Split
              </Text>
              <div className="grid grid-cols-2 gap-2 mb-2">
                <button
                  onClick={handleMergeRight}
                  className="flex items-center justify-center p-2 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 text-xs gap-1 text-blue-700"
                  title="Merge Right"
                >
                  <Merge size={14} className="rotate-90" /> Right
                </button>
                <button
                  onClick={handleMergeDown}
                  className="flex items-center justify-center p-2 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 text-xs gap-1 text-blue-700"
                  title="Merge Down"
                >
                  <Merge size={14} className="rotate-180" /> Down
                </button>
                <button
                  onClick={handleSplitCell}
                  className="flex items-center justify-center p-2 bg-gray-50 border border-gray-200 rounded hover:bg-gray-100 text-xs gap-1 col-span-2"
                >
                  <Split size={14} /> Split Cell
                </button>
              </div>
            </div>
          ) : (
            <div className="text-xs text-gray-400 italic text-center py-2 bg-gray-50 rounded">
              Select a cell to show merge/delete options
            </div>
          )}
        </div>
      </SettingsSection>

      {activeCell && (
        <SettingsSection title="Cell Content" icon={<ImageIcon size={16} />}>
          {hasImage ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Text className="text-xs text-gray-600">Image Settings</Text>
                <button
                  onClick={handleRemoveImage}
                  className="text-red-500 hover:text-red-700 text-xs flex items-center gap-1"
                >
                  <Trash2 size={12} /> Remove
                </button>
              </div>

              <SelectSetting
                label="Layout"
                value={activeCellData.layout || "vertical"}
                options={[
                  { value: "vertical", label: "Vertical" },
                  { value: "horizontal", label: "Horizontal" },
                ]}
                onChange={handleImageLayoutChange}
              />

              <SliderSetting
                label="Image Width"
                value={parseInt(activeCellData.imageWidth) || 100}
                min={20}
                max={500}
                onChange={handleImageWidthChange}
              />
            </div>
          ) : (
            <>
              <ImageUploadSetting
                label="Insert Image"
                value=""
                onChange={handleInsertImage}
              />
              <Text className="text-xs text-gray-500 italic">
                Image will be appended to current cell content.
              </Text>
            </>
          )}
        </SettingsSection>
      )}
    </div>
  );

  // STYLE TAB
  const styleTab = (
    <div className="space-y-2">
      <SettingsSection title="Appearance" icon={<Component size={16} />}>
        <div className="flex items-center justify-between mb-4">
          <Text className="text-xs font-semibold text-gray-700 min-w-[80px] flex-shrink-0">
            Show Header
          </Text>
          <input
            type="checkbox"
            checked={hasHeader}
            onChange={(e) =>
              setProp(
                (props: any) => (props.content.hasHeader = e.target.checked)
              )
            }
            className="toggle-checkbox"
          />
        </div>

        <ColorSetting
          label="Text Color"
          value={color}
          onChange={(val: any) => setColor(val)}
        />

        <SelectSetting
          label="Font Weight"
          value={fontWeight}
          options={[
            { value: "normal", label: "Normal" },
            { value: "500", label: "Medium" },
            { value: "bold", label: "Bold" },
          ]}
          onChange={(val: any) => setFontWeight(val)}
        />

        <ColorSetting
          label="Header Background"
          value={headerBgColor}
          onChange={(val: any) => setHeaderBgColor(val)}
        />

        <ColorSetting
          label="Even Row Background"
          value={evenRowColor}
          onChange={(val: any) => setEvenRowColor(val)}
        />

        <ColorSetting
          label="Odd Row Background"
          value={oddRowColor}
          onChange={(val: any) => setOddRowColor(val)}
        />
      </SettingsSection>

      <SettingsSection title="Style & Border" icon={<Maximize size={16} />}>
        <div className="space-y-4">
          <TextAlignSetting
            value={textAlign}
            onChange={(val: any) => setTextAlign(val)}
          />
          <VerticalAlignSetting
            value={verticalAlign || "flex-start"}
            onChange={(val: any) => setVerticalAlign(val)}
          />
          <SelectSetting
            label="Border Style"
            value={borderStyle}
            onChange={(val: any) => setBorderStyle(val)}
            options={[
              {
                value: "solid",
                label: (
                  <div className="flex justify-center items-center w-full min-w-[100px] h-6">
                    <div className="w-full border-b-2 border-solid border-black"></div>
                  </div>
                ),
              },
              {
                value: "dashed",
                label: (
                  <div className="flex justify-center items-center w-full min-w-[100px] h-6">
                    <div className="w-full border-b-2 border-dashed border-black"></div>
                  </div>
                ),
              },
              {
                value: "dotted",
                label: (
                  <div className="flex justify-center items-center w-full min-w-[100px] h-6">
                    <div className="w-full border-b-[3px] border-dotted border-black"></div>
                  </div>
                ),
              },
              {
                value: "double",
                label: (
                  <div className="flex justify-center items-center w-full min-w-[100px] h-6">
                    <div className="w-full border-b-4 border-double border-black"></div>
                  </div>
                ),
              },
            ]}
          />
          <SliderSetting
            label="Border Width"
            value={parseInt(borderWidth) || 0}
            min={0}
            max={10}
            onChange={(val: any) => setBorderWidth(`${val}px`)}
          />
          <ColorSetting
            label="Border Color"
            value={borderColor}
            onChange={(val: any) => setBorderColor(val)}
          />
          <SliderSetting
            label="Cell Padding"
            value={parseInt(cellPadding) || 0}
            min={0}
            max={40}
            onChange={(val: any) => setCellPadding(`${val}px`)}
            unit="px"
          />
        </div>
      </SettingsSection>
    </div>
  );

  // ADVANCED TAB
  const advancedTab = (
    <div className="space-y-2">
      <LayerSettings zIndex={zIndex} />
    </div>
  );

  return (
    <SettingsTabWrapper
      content={contentTab}
      style={styleTab}
      advanced={advancedTab}
    />
  );
};
