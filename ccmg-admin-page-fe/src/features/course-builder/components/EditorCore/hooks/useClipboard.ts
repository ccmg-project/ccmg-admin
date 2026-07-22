import { useCallback } from "react";
import { useEditor } from "@craftjs/core";
import { message } from "antd";

import { isEditorRecord } from "../types";
import { isLastSection } from "../utils/editorCheck";

const getNumber = (value: unknown) => parseFloat(String(value)) || 0;

export const useClipboard = () => {
  const { actions, query, selectedIds } = useEditor((state) => ({
    selectedIds: Array.from(state.events.selected),
  }));

  // --- HÀM COPY (HỖ TRỢ MULTI) ---
  const copy = useCallback(
    (id?: string) => {
      // 1. Xác định danh sách ID cần copy
      // Nếu có id truyền vào -> Copy id đó.
      // Nếu không -> Copy toàn bộ item đang được chọn (Multi-select)
      let targets = id ? [id] : selectedIds;

      // Lọc bỏ ROOT ra khỏi danh sách
      targets = targets.filter((tid) => tid !== "ROOT");

      if (targets.length === 0) return;

      // 2. Serialize tất cả các node
      const serializedNodes = targets.map((tid) =>
        query.node(tid).toSerializedNode(),
      );

      // 3. Lưu mảng vào LocalStorage
      // Dạng dữ liệu: [Node1, Node2, Node3...]
      localStorage.setItem("craft_clipboard", JSON.stringify(serializedNodes));

      // Reset paste counter khi copy mới
      localStorage.setItem("craft_paste_count", "0");

      message.success(`Đã sao chép ${targets.length} phần tử`);
    },
    [query, selectedIds],
  );

  // --- HÀM CUT (HỖ TRỢ MULTI) ---
  const cut = useCallback(
    (id?: string) => {
      // 1. Xác định danh sách
      let targets = id ? [id] : selectedIds;
      targets = targets.filter((tid) => tid !== "ROOT");

      if (targets.length === 0) return;

      // 2. Kiểm tra điều kiện xóa (Last Section)
      // Nếu bất kỳ item nào là Section duy nhất -> Chặn
      const hasLastSection = targets.some((tid) => isLastSection(query, tid));
      if (hasLastSection) {
        message.error("Không thể cắt Section duy nhất còn lại!");
        return;
      }

      // 3. Thực hiện Copy trước
      const serializedNodes = targets.map((tid) =>
        query.node(tid).toSerializedNode(),
      );
      localStorage.setItem("craft_clipboard", JSON.stringify(serializedNodes));

      // Reset paste counter khi cut mới
      localStorage.setItem("craft_paste_count", "0");

      // 4. Xóa các node gốc
      targets.forEach((tid) => {
        actions.delete(tid);
      });
    },
    [actions, query, selectedIds],
  );

  // --- HÀM PASTE (HỖ TRỢ MULTI) ---
  const paste = useCallback(
    (targetId: string | null) => {
      const clipboardData = localStorage.getItem("craft_clipboard");
      if (!clipboardData) return;

      try {
        const parsed = JSON.parse(clipboardData);
        const nodesData = Array.isArray(parsed) ? parsed : [parsed];

        // lấy paste counter và tăng lên
        const pasteCount = parseInt(
          localStorage.getItem("craft_paste_count") || "0",
          10,
        );
        const newPasteCount = pasteCount + 1;
        localStorage.setItem("craft_paste_count", newPasteCount.toString());

        // tính offset dựa trên số lần paste (20px * paste count)
        const offset = 20 * newPasteCount;

        let parentId = "ROOT";
        let baseIndex = undefined;

        if (targetId) {
          const targetNode = query.node(targetId).get();

          // Nếu target là Canvas (Vùng chứa, bao gồm cả Section)
          // Thì ta paste trực tiếp vào bên trong nó.
          if (targetNode.data.isCanvas) {
            parentId = targetId;
            baseIndex = targetNode.data.nodes.length;
          } else {
            // Nếu target không phải Canvas
            // Thì tìm cha của nó để paste vào
            parentId = targetNode.data.parent ?? "ROOT";
            const parentNode = query.node(parentId).get();
            const currentPos = parentNode.data.nodes.indexOf(targetId);
            baseIndex = currentPos + 1;
          }
        }

        const nodesToAdd = nodesData.map((serializedNode: unknown) => {
          const newNode = query
            .parseSerializedNode(
              serializedNode as Parameters<typeof query.parseSerializedNode>[0],
            )
            .toNode();
          const { props } = newNode.data;

          // --- LOGIC CỘNG OFFSET (TOẠ ĐỘ) ---
          // Xử lý cho Desktop (props.layout)
          if (isEditorRecord(props.layout)) {
            const hasLeft = props.layout.left !== undefined;
            const hasTop = props.layout.top !== undefined;

            if (hasLeft)
              props.layout.left = getNumber(props.layout.left) + offset;
            if (hasTop) props.layout.top = getNumber(props.layout.top) + offset;
          }

          // Xử lý cho Mobile
          if (
            isEditorRecord(props.layout) &&
            isEditorRecord(props.layout.mobile)
          ) {
            const hasMobLeft = props.layout.mobile.left !== undefined;
            const hasMobTop = props.layout.mobile.top !== undefined;

            if (hasMobLeft)
              props.layout.mobile.left =
                getNumber(props.layout.mobile.left) + offset;
            if (hasMobTop)
              props.layout.mobile.top =
                getNumber(props.layout.mobile.top) + offset;
          }

          return newNode;
        });

        // Thực hiện thêm Node vào Editor
        actions.add(nodesToAdd, parentId, baseIndex);
      } catch (err) {
        console.error("Paste failed:", err);
      }
    },
    [actions, query],
  );

  return { copy, cut, paste };
};
