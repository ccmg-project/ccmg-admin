import { useEditor, useNode } from "@craftjs/core";
import styled from "styled-components";

import { TableSettings } from "./TableSettings";
import { useDevice } from "../../contexts/DeviceContext";
import { resolveStyles } from "../../utils/styleResolver";
import ContentEditableComponent from "../../settings/ContentEditable";

// Styled Components
const TableWrapper = styled.div`
  width: 100%;
  overflow-x: auto;
  position: relative; /* Để định vị Drag Handle */

  /* Hiệu ứng hiển thị Drag Handle khi hover */
  &:hover .drag-handle {
    opacity: 1;
    pointer-events: all;
  }

  /* Khi component được chọn (active), luôn hiện handle */
  &.selected .drag-handle {
    opacity: 1;
    pointer-events: all;
  }
`;

const CellContent = styled.div<{
  $textAlign: string;
  $layout: string;
  $verticalAlign: string;
}>`
  display: flex;
  // hướng sắp xếp
  flex-direction: ${(p) => (p.$layout === "horizontal" ? "row" : "column")};
  width: 100%;
  height: 100%;
  gap: 5px;

  /* Căn chỉnh theo textAlign và layout và verticalAlign */
  ${(p) =>
    p.$layout === "horizontal"
      ? `
      align-items: ${p.$verticalAlign}; 
      justify-content: ${
        p.$textAlign === "center"
          ? "center"
          : p.$textAlign === "right"
            ? "flex-end"
            : "flex-start"
      };
    `
      : `
      align-items: ${
        p.$textAlign === "center"
          ? "center"
          : p.$textAlign === "right"
            ? "flex-end"
            : "flex-start"
      };
      justify-content: ${p.$verticalAlign};
    `}
`;

const CellImage = styled.img`
  max-width: 100%;
  height: auto;
  border-radius: 4px;
  display: block;
  object-fit: contain;
`;

const StyledTable = styled.table<{
  $borderColor: string;
  $borderWidth: string;
  $borderStyle: string;
  $textAlign: string;
  $color: string;
  $headerBg: string;
  $headerTextColor: string;
  $evenBg: string;
  $oddBg: string;
  $padding: string;
  $fontWeight: string;
}>`
  width: 100%;
  border-collapse: collapse;
  color: ${(p) => p.$color};
  font-weight: ${(p) => p.$fontWeight};

  th,
  td {
    border-width: ${(p) => p.$borderWidth};
    border-style: ${(p) => p.$borderStyle};
    border-color: ${(p) => p.$borderColor};
    padding: ${(p) => p.$padding};
    text-align: ${(p) => p.$textAlign};
    min-width: 50px;
    position: relative;
    vertical-align: top;
  }

  thead th {
    background-color: ${(p) => p.$headerBg};
    color: ${(p) => p.$headerTextColor};
    font-weight: bold;
  }

  tbody tr:nth-child(even) {
    background-color: ${(p) => p.$evenBg};
  }
  tbody tr:nth-child(odd) {
    background-color: ${(p) => p.$oddBg};
  }

  .editable-cell:focus {
    outline: 2px solid #3b82f6;
    background-color: rgba(59, 130, 246, 0.1);
    z-index: 10;
  }
  .editable-cell {
    width: 100%;
    text-align: inherit;
    outline: none;
    justify-content: ${(p) =>
      p.$textAlign === "center"
        ? "center"
        : p.$textAlign === "right"
          ? "flex-end"
          : "flex-start"};
  }
`;

export const Table = (props: any) => {
  const {
    connectors: { connect },
    selected,
    actions: { setProp },
  } = useNode((state) => ({
    selected: state.events.selected,
  }));

  const { enabled } = useEditor((state) => ({
    enabled: state.options.enabled,
  }));

  const { device } = useDevice();
  const activeProps = resolveStyles(props, device, false);

  const {
    data,
    hasHeader,
    activeCell,
    color,
    borderColor,
    borderWidth,
    borderStyle,
    textAlign,
    headerBgColor,
    headerTextColor,
    evenRowColor,
    oddRowColor,
    cellPadding,
    fontWeight,
    verticalAlign,
    top,
    left,
    width,
    height,
    // Layer props
    zIndex,
    elementId,
    className,
  } = activeProps;

  // With resolveStyles, top/left are already resolved for mobile
  const resolvedTop = top === undefined ? "auto" : top;
  const resolvedLeft = left === undefined ? "auto" : left;

  // xác định position
  const positionType =
    resolvedTop === "auto" || resolvedTop === undefined
      ? "relative"
      : "absolute"; // Need to check if this logic still holds. resolveStyles sets top/left '0px' for mobile usually if handled there, but wait.

  // helper normalize cell data
  const getCell = (cell: any) => {
    if (typeof cell === "string") {
      return {
        value: cell,
        rowSpan: 1,
        colSpan: 1,
        visible: true,
        image: null,
        imageWidth: "100px",
        layout: "vertical",
      };
    }

    // cell data mặc định
    const cellData = {
      value: cell.value || "",
      image: cell.image || null, // trường chứa URL ảnh
      imageWidth: cell.imageWidth || "100px", // trường chứa size ảnh
      layout: cell.layout || "vertical", // bố cục: vertical | horizontal
      rowSpan: cell.rowSpan || 1,
      colSpan: cell.colSpan || 1,
      visible: cell.visible !== undefined ? cell.visible : true,
    };

    // merge mobile props if device is mobile
    // Note: cell.mobile is internal to cell data, not handled by resolveStyles.
    // We keep this manual merge as is because cell data structure is custom.
    if (device === "mobile" && cell.mobile) {
      if (cell.mobile.image !== undefined) cellData.image = cell.mobile.image;
      if (cell.mobile.imageWidth !== undefined)
        cellData.imageWidth = cell.mobile.imageWidth;
      if (cell.mobile.layout !== undefined)
        cellData.layout = cell.mobile.layout;
    }

    return cellData;
  };

  const handleCellChange = (
    rowIndex: number,
    colIndex: number,
    value: string,
  ) => {
    setProp((p: any) => {
      // p.content.data nested access
      if (!p.content) p.content = {};
      if (!p.content.data) return;

      const currentCell = p.content.data[rowIndex][colIndex];
      if (typeof currentCell === "string") {
        p.content.data[rowIndex][colIndex] = {
          value,
          image: null,
          layout: "vertical",
          rowSpan: 1,
          colSpan: 1,
          visible: true,
        };
      } else {
        p.content.data[rowIndex][colIndex].value = value;
      }
    }, 500);
  };

  const setActive = (row: number, col: number) => {
    setProp((p: any) => {
      if (!p.content) p.content = {};
      p.content.activeCell = { row, col };
    });
  };

  // helper render cell
  const renderCell = (
    rawCell: any,
    rIndex: number,
    cIndex: number,
    isHeader: boolean,
  ) => {
    const cell = getCell(rawCell);
    if (!cell.visible) return null;

    const isActive = activeCell?.row === rIndex && activeCell?.col === cIndex;
    const CellTag = isHeader ? "th" : "td";

    return (
      <CellTag
        key={`${rIndex}-${cIndex}`}
        colSpan={cell.colSpan}
        rowSpan={cell.rowSpan}
        onClick={(e) => {
          e.stopPropagation();
          setActive(rIndex, cIndex);
        }}
        style={{
          border: isActive && enabled ? "2px solid #abdcff" : undefined,
        }}
      >
        <CellContent
          $textAlign={textAlign}
          $layout={cell.layout}
          $verticalAlign={verticalAlign || "flex-start"}
        >
          {/* hiển thị ảnh nếu có */}
          {cell.image && (
            <CellImage
              src={cell.image}
              alt="cell-img"
              style={{ width: cell.imageWidth }}
            />
          )}

          {/* hiển thị text */}
          <ContentEditableComponent
            className="editable-cell"
            html={cell.value}
            onChange={(val) => handleCellChange(rIndex, cIndex, val)}
            tagName="div"
          />
        </CellContent>
      </CellTag>
    );
  };

  return (
    <TableWrapper
      ref={(ref: any) => connect(ref)}
      id={elementId || undefined}
      className={`p-2 border border-transparent ${
        enabled ? "hover:border-blue-500" : ""
      } transition-colors ${selected ? "selected" : ""} ${className || ""}`}
      style={{
        top: resolvedTop,
        left: resolvedLeft,
        position: positionType,
        width: width,
        height: height,
        zIndex: zIndex || 0,
      }}
    >
      <StyledTable
        $color={color}
        $borderColor={borderColor}
        $borderWidth={borderWidth}
        $borderStyle={borderStyle}
        $textAlign={textAlign}
        $headerTextColor={headerTextColor}
        $headerBg={headerBgColor}
        $evenBg={evenRowColor}
        $oddBg={oddRowColor}
        $padding={cellPadding}
        $fontWeight={fontWeight}
      >
        {/* Render Header */}
        {hasHeader && data.length > 0 && (
          <thead>
            <tr>
              {data[0].map((rawCell: any, colIndex: number) =>
                renderCell(rawCell, 0, colIndex, true),
              )}
            </tr>
          </thead>
        )}

        {/* Render Body */}
        <tbody>
          {data.slice(hasHeader ? 1 : 0).map((row: any[], rIndex: number) => {
            const actualRow = hasHeader ? rIndex + 1 : rIndex;
            return (
              <tr key={actualRow}>
                {row.map((cell: any, cIdx: number) =>
                  renderCell(cell, actualRow, cIdx, false),
                )}
              </tr>
            );
          })}
        </tbody>
      </StyledTable>
    </TableWrapper>
  );
};

Table.craft = {
  props: {
    content: {
      data: [
        [
          { value: "Tính năng", rowSpan: 1, colSpan: 1, visible: true },
          { value: "Gói Cơ bản", rowSpan: 1, colSpan: 1, visible: true },
          { value: "Gói Pro", rowSpan: 1, colSpan: 1, visible: true },
        ],
        [
          { value: "Người dùng", rowSpan: 1, colSpan: 1, visible: true },
          { value: "1 User", rowSpan: 1, colSpan: 1, visible: true },
          { value: "5 Users", rowSpan: 1, colSpan: 1, visible: true },
        ],
        [
          { value: "Dung lượng", rowSpan: 1, colSpan: 1, visible: true },
          { value: "10GB", rowSpan: 1, colSpan: 1, visible: true },
          { value: "100GB", rowSpan: 1, colSpan: 1, visible: true },
        ],
      ],
      hasHeader: true,
      activeCell: null,
      actions: [],
    },
    layout: {
      width: "600px",
      height: "auto",
      mobile: {},
    },
    style: {
      default: {
        color: "#333333",
        borderColor: "#e5e7eb",
        borderWidth: "1px",
        borderStyle: "solid",
        textAlign: "left",
        verticalAlign: "flex-start",
        fontWeight: "normal",
        headerBgColor: "#f3f4f6",
        headerTextColor: "#111827",
        evenRowColor: "#ffffff",
        oddRowColor: "#f9fafb",
        cellPadding: "12px",
        zIndex: 0,
      },
      hover: {},
      active: {},
    },
  },
  related: {
    settings: TableSettings,
  },
  displayName: "Table",
};
