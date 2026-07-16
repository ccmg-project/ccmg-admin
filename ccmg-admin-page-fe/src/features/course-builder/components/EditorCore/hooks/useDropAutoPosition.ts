import { useNode, useEditor } from "@craftjs/core";
import { useEffect, useRef } from "react";
import { useCursor } from "../contexts/CursorContext";
import { useDevice } from "../contexts/DeviceContext";

const SNAP_THRESHOLD = 5; // Khoảng cách hít (pixel)

export const useDropAutoPosition = (isNew: boolean) => {
  const { id } = useNode();
  const { actions, query } = useEditor();
  const { cursorPos } = useCursor();
  const { device } = useDevice();

  const hasPositioned = useRef(false);

  useEffect(() => {
    if (isNew && !hasPositioned.current) {
      const node = query.node(id).get();
      const parentId = node.data.parent;
      if (!parentId) return;

      const parentNode = query.node(parentId).get();
      const parentDom = parentNode.dom;

      if (parentDom) {
        const parentRect = parentDom.getBoundingClientRect();

        // 1. Tính tọa độ thô từ chuột (Raw Position)
        let newLeft = cursorPos.current.x - parentRect.left;
        let newTop = cursorPos.current.y - parentRect.top;

        // 2. LOGIC HÍT NAM CHÂM (MAGNETIC SNAPPING)
        const siblings = parentNode.data.nodes || [];

        siblings.forEach((siblingId) => {
          if (siblingId === id) return; // Bỏ qua chính nó

          const siblingNode = query.node(siblingId).get();
          const siblingDom = siblingNode.dom;

          if (siblingDom) {
            const sibLeft = siblingDom.offsetLeft;
            const sibTop = siblingDom.offsetTop;
            const sibWidth = siblingDom.offsetWidth;
            const sibHeight = siblingDom.offsetHeight;
            const sibRight = sibLeft + sibWidth;
            const sibBottom = sibTop + sibHeight;

            // -- XỬ LÝ SNAP CHIỀU NGANG (X) --

            // Hít cạnh trái vào cạnh trái (Left to Left)
            if (Math.abs(newLeft - sibLeft) < SNAP_THRESHOLD) {
              newLeft = sibLeft;
            }
            // Hít cạnh trái vào cạnh phải (Left to Right - đặt sát bên cạnh)
            else if (Math.abs(newLeft - sibRight) < SNAP_THRESHOLD) {
              newLeft = sibRight;
            }

            // -- XỬ LÝ SNAP CHIỀU DỌC (Y) --

            // Hít cạnh trên vào cạnh trên (Top to Top)
            if (Math.abs(newTop - sibTop) < SNAP_THRESHOLD) {
              newTop = sibTop;
            }
            // Hít cạnh trên vào cạnh dưới (Top to Bottom - đặt ngay bên dưới)
            else if (Math.abs(newTop - sibBottom) < SNAP_THRESHOLD) {
              newTop = sibBottom;
            }
          }
        });

        // 3. Cập nhật Props với tọa độ đã được "làm tròn"
        actions.setProp(id, (props: any) => {
          // Handle Position
          if (props.layout && typeof props.layout === "object") {
            if (device === "mobile") {
              if (!props.layout.mobile) props.layout.mobile = {};
              props.layout.mobile.left = `${newLeft}px`;
              props.layout.mobile.top = `${newTop}px`;
              props.layout.mobile.position = "absolute";
              if (props.mobile) delete props.mobile;
            } else {
              props.layout.left = `${newLeft}px`;
              props.layout.top = `${newTop}px`;
              props.layout.position = "absolute";
            }
          } else {
            if (device === "mobile") {
              if (!props.mobile) props.mobile = {};
              props.mobile.left = `${newLeft}px`;
              props.mobile.top = `${newTop}px`;
              props.mobile.position = "absolute";
            } else {
              props.left = `${newLeft}px`;
              props.top = `${newTop}px`;
              props.position = "absolute";
            }
          }

          // Handle isNew flag
          if (props.content && props.content.isNew !== undefined) {
            props.content.isNew = false;
          } else {
            props.isNew = false;
          }
        });

        hasPositioned.current = true;
      }
    }
  }, [isNew, id, actions, query, cursorPos, device]);
};
