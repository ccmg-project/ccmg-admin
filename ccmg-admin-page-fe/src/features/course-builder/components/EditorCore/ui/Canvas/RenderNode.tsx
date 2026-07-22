import { useNode, useEditor } from "@craftjs/core";
import { useEffect } from "react";
import type { ReactNode } from "react";

type RenderNodeProps = {
  render: ReactNode;
};

export const RenderNode = ({ render }: RenderNodeProps) => {
  const { id } = useNode();

  // lấy trạng thái enabled từ Editor
  const { enabled } = useEditor((state) => ({
    enabled: state.options.enabled,
  }));
  // Kiểm tra trạng thái active
  const { isActive } = useEditor((state) => ({
    isActive: state.events.selected.has(id),
  }));

  // Lấy DOM và Tên component (để lọc Section)
  const { isHover, dom, name } = useNode((node) => ({
    isHover: node.events.hovered,
    dom: node.dom,
    name: node.data.custom.displayName || node.data.displayName,
  }));

  useEffect(() => {
    if (dom) {
      // 1. GÁN ID HỆ THỐNG (BẮT BUỘC)
      // Để Selecto/Moveable có thể lấy được ID từ DOM element
      dom.dataset.craftId = id;

      // 2. PHÂN LOẠI ELEMENT CHO SELECTO
      // Chỉ thêm class ".selector-item" cho các item con.
      // KHÔNG thêm cho "Section" hoặc "ROOT" để tránh việc Selecto quét trúng nền.
      if (name !== "Section" && id !== "ROOT") {
        dom.classList.add("selector-item");
      } else {
        // Đảm bảo xóa class nếu lỡ bị dính (khi component update)
        dom.classList.remove("selector-item");
      }

      // 3. VISUAL CLASSES (Hiệu ứng viền xanh khi chọn/hover)
      if (isActive && enabled) dom.classList.add("component-selected");
      else dom.classList.remove("component-selected");

      if (isHover && enabled) dom.classList.add("component-hover");
      else dom.classList.remove("component-hover");
    }
  }, [dom, isActive, isHover, id, name, enabled]);

  return <>{render}</>;
};
