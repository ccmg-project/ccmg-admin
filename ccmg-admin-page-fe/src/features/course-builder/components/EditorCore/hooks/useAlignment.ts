import { useEditor } from "@craftjs/core";
import { useCallback } from "react";

import { isEditorRecord, type EditorComponentProps } from "../types";

export type AlignType =
  | "left"
  | "center"
  | "right"
  | "top"
  | "middle"
  | "bottom"
  | string;

export const useAlignment = () => {
  const { actions, query, selectedIds } = useEditor((state) => ({
    selectedIds: Array.from(state.events.selected),
  }));

  const alignNodes = useCallback(
    (type: AlignType) => {
      if (selectedIds.length < 2) return;

      // Lấy thông tin DOM Rect của các node đang chọn
      const nodesInfo = selectedIds
        .map((id) => {
          const node = query.node(id).get();
          const dom = node.dom;
          if (!dom) return null;

          const rect = dom.getBoundingClientRect();
          return { id, rect, dom };
        })
        .filter((item) => item !== null) as {
        id: string;
        rect: DOMRect;
        dom: HTMLElement;
      }[];

      if (nodesInfo.length === 0) return;

      // Tính toán khung bao chung (Group Bounding Box)
      const minLeft = Math.min(...nodesInfo.map((i) => i.rect.left));
      const maxRight = Math.max(...nodesInfo.map((i) => i.rect.right));
      const minTop = Math.min(...nodesInfo.map((i) => i.rect.top));
      const maxBottom = Math.max(...nodesInfo.map((i) => i.rect.bottom));

      // Tính điểm giữa của nhóm
      const groupCenterX = (minLeft + maxRight) / 2;
      const groupCenterY = (minTop + maxBottom) / 2;

      // lấy thông tin cha
      const firstItem = nodesInfo[0];
      const parentDom = firstItem.dom.parentElement;
      const parentRect = parentDom?.getBoundingClientRect();

      if (!parentRect) return;

      // LOGIC CĂN LỀ
      nodesInfo.forEach((item) => {
        actions.setProp(item.id, (prop: EditorComponentProps) => {
          const target = isEditorRecord(prop.layout) ? prop.layout : prop;
          target.position = "absolute";

          switch (type) {
            // --- CĂN NGANG ---
            case "left":
              // Mép trái item = Mép trái nhóm - Mép trái cha
              target.left = minLeft - parentRect.left;
              break;
            case "center":
              // Giữa item trùng với Giữa nhóm
              // Left = (Giữa nhóm - 1/2 rộng item) - Mép trái cha
              target.left =
                groupCenterX - item.rect.width / 2 - parentRect.left;
              break;
            case "right":
              // Mép phải item = Mép phải nhóm
              // Left = (Mép phải nhóm - Rộng item) - Mép trái cha
              target.left = maxRight - item.rect.width - parentRect.left;
              break;

            // --- CĂN DỌC ---
            case "top":
              // Top = Top nhóm - Top item
              target.top = minTop - parentRect.top;
              break;
            case "middle":
              // Giữa item trùng với Giữa nhóm
              // Top = (Giữa nhóm - 1/2 cao item) - Top cha
              target.top = groupCenterY - item.rect.height / 2 - parentRect.top;
              break;
            case "bottom":
              // Bottom = Bottom nhóm - Bottom item
              target.top = maxBottom - item.rect.height - parentRect.top;
              break;
          }
        });
      });
    },
    [selectedIds, query, actions]
  );

  return { alignNodes };
};
