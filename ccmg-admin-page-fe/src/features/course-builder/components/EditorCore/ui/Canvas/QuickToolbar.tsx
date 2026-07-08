import { forwardRef, useState } from "react";
import { Button, Divider, Popover, Tooltip } from "antd";
import {
  Copy,
  Trash2,
  Layers,
  BringToFront,
  SendToBack,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  Group,
  Ungroup,
} from "lucide-react";

const QuickToolbar = forwardRef(
  (
    {
      onDelete,
      onDuplicate,
      onBringToFront,
      onSendToBack,
      onAlign,
      onGroup,
      onUngroup,
      isMultiSelect,
      isGroup,
    }: any,
    ref: any
  ) => {
    const [popoverOpen, setPopoverOpen] = useState(false);
    const [tooltipOpen, setTooltipOpen] = useState(false);
    console.log("is group?",isGroup);
    
    // Style chung cho icon
    const iconBtnStyle = {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: 4,
      height: 28,
      width: 28,
    };

    const handlePopoverChange = (newOpen: boolean) => {
      setPopoverOpen(newOpen);
      if (newOpen) {
        setTooltipOpen(false);
      }
    };

    const handleTooltipChange = (newOpen: boolean) => {
      setTooltipOpen(newOpen);
      if (newOpen) {
        setPopoverOpen(false);
      }
    };

    // Nội dung menu Layer
    const layerMenuContent = (
      <div className="flex flex-col gap-1 w-32">
        <Button
          type="text"
          size="small"
          icon={<BringToFront size={14} />}
          onClick={onBringToFront}
          className="flex items-center justify-start text-xs"
        >
          Lên cùng
        </Button>
        <Button
          type="text"
          size="small"
          icon={<SendToBack size={14} />}
          onClick={onSendToBack}
          className="flex items-center justify-start text-xs"
        >
          Xuống đáy
        </Button>
      </div>
    );

    return (
      <div
        ref={ref}
        className="editor-quick-toolbar absolute z-[3000] flex items-center bg-white shadow-lg rounded-md border border-gray-200 p-1 transition-none gap-1"
        style={{
          top: 0,
          left: 0,
          willChange: "transform",
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* === PHẦN MULTI-SELECT === */}
        {isMultiSelect && (
          <>
            {/* GROUP / UNGROUP */}
            <div className="flex gap-0.5">
              <Tooltip title="Nhóm lại (Group)" placement="bottom">
                <Button
                  type="text"
                  size="small"
                  style={iconBtnStyle}
                  onClick={onGroup}
                >
                  <Group size={14} />
                </Button>
              </Tooltip>
              <Tooltip title="Bỏ nhóm (Ungroup)" placement="bottom">
                <Button
                  type="text"
                  size="small"
                  style={iconBtnStyle}
                  onClick={onUngroup}
                >
                  <Ungroup size={14} />
                </Button>
              </Tooltip>
            </div>

            <Divider type="vertical" className="h-4 mx-1 bg-gray-300 dark:bg-gray-600" />

            {/* CĂN NGANG */}
            <div className="flex gap-0.5">
              <Tooltip title="Căn trái" placement="bottom">
                <Button
                  type="text"
                  size="small"
                  style={iconBtnStyle}
                  onClick={() => onAlign("left")}
                >
                  <AlignLeft size={14} />
                </Button>
              </Tooltip>
              <Tooltip title="Căn giữa" placement="bottom">
                <Button
                  type="text"
                  size="small"
                  style={iconBtnStyle}
                  onClick={() => onAlign("center")}
                >
                  <AlignCenter size={14} />
                </Button>
              </Tooltip>
              <Tooltip title="Căn phải" placement="bottom">
                <Button
                  type="text"
                  size="small"
                  style={iconBtnStyle}
                  onClick={() => onAlign("right")}
                >
                  <AlignRight size={14} />
                </Button>
              </Tooltip>
            </div>

            <Divider type="vertical" className="h-4 mx-1 bg-gray-300 dark:bg-gray-600" />

            {/* CĂN DỌC */}
            <div className="flex gap-0.5">
              <Tooltip title="Căn đỉnh" placement="bottom">
                <Button
                  type="text"
                  size="small"
                  style={iconBtnStyle}
                  onClick={() => onAlign("top")}
                >
                  <AlignVerticalJustifyStart size={14} />
                </Button>
              </Tooltip>
              <Tooltip title="Căn giữa dòng" placement="bottom">
                <Button
                  type="text"
                  size="small"
                  style={iconBtnStyle}
                  onClick={() => onAlign("middle")}
                >
                  <AlignVerticalJustifyCenter size={14} />
                </Button>
              </Tooltip>
              <Tooltip title="Căn đáy" placement="bottom">
                <Button
                  type="text"
                  size="small"
                  style={iconBtnStyle}
                  onClick={() => onAlign("bottom")}
                >
                  <AlignVerticalJustifyEnd size={14} />
                </Button>
              </Tooltip>
            </div>

            <Divider type="vertical" className="h-4 mx-1 bg-gray-300 dark:bg-gray-600" />
          </>
        )}

        {/* === PHẦN SINGLE-SELECT === */}
        {!isMultiSelect && (
          <>
            {isGroup && (
              <>
                <Tooltip title="Bỏ nhóm (Ungroup)" placement="bottom">
                  <Button
                    type="text"
                    size="small"
                    style={iconBtnStyle}
                    onClick={onUngroup}
                  >
                    <Ungroup size={14} />
                  </Button>
                </Tooltip>
                <Divider type="vertical" className="h-4 mx-1 bg-gray-300 dark:bg-gray-600" />
              </>
            )}

            <Popover
              content={layerMenuContent}
              trigger="click"
              placement="bottom"
              overlayInnerStyle={{ padding: 4 }}
              open={popoverOpen}
              onOpenChange={handlePopoverChange}
            >
              <Tooltip
                title="Sắp xếp lớp"
                placement="bottom"
                open={tooltipOpen}
                onOpenChange={handleTooltipChange}
              >
                <Button type="text" size="small" style={iconBtnStyle}>
                  <Layers size={14} />
                </Button>
              </Tooltip>
            </Popover>

            <Divider type="vertical" className="h-4 mx-1 bg-gray-300 dark:bg-gray-600" />
          </>
        )}

        {/* === NÚT XÓA & NHÂN BẢN (LUÔN HIỆN) === */}
        <Tooltip title="Nhân bản" placement="bottom">
          <Button
            type="text"
            size="small"
            style={iconBtnStyle}
            onClick={onDuplicate}
          >
            <Copy size={14} />
          </Button>
        </Tooltip>
        <Tooltip title="Xóa" placement="bottom">
          <Button
            type="text"
            danger
            size="small"
            style={iconBtnStyle}
            onClick={onDelete}
          >
            <Trash2 size={14} />
          </Button>
        </Tooltip>
      </div>
    );
  }
);

export default QuickToolbar;
