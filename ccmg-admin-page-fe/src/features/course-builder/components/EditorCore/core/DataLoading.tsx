import { useEditor } from "@craftjs/core";
import { useEffect, useRef } from "react";
import { message } from "antd";

import { EDITOR_METADATA_KEY } from "features/course-builder/constants/editorDesign";

export const DataLoading = ({ json }: { json?: string | null }) => {
  const { actions } = useEditor();
  const loadedRef = useRef(false);

  useEffect(() => {
    // check json data
    if (json && !loadedRef.current) {
      try {
        // Cố gắng parse JSON từ string sang object trước khi deserialize
        let parsedData = typeof json === 'string' ? JSON.parse(json) : json;
        
        // Đề phòng trường hợp dữ liệu bị JSON.stringify 2 lần (thường gặp khi migrate)
        if (typeof parsedData === 'string') {
          parsedData = JSON.parse(parsedData);
        }

        if (parsedData && typeof parsedData === "object") {
          delete parsedData[EDITOR_METADATA_KEY];
        }
        
        actions.deserialize(parsedData);
        loadedRef.current = true; // Đánh dấu đã xong
      } catch (err: any) {
        console.error("Lỗi Deserialize:", err);
        message.error("Lỗi tải dữ liệu thiết kế: " + (err?.message || "JSON không hợp lệ"));
        loadedRef.current = true; // Đánh dấu lỗi để không loop
      }
    }
  }, [json, actions]);

  return null;
};
