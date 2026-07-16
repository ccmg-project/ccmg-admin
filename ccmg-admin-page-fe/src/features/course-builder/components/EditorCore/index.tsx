import { Editor, Frame, Element, useEditor } from "@craftjs/core";
import { Grid } from "antd";
import { useEffect, useRef } from "react";

import { Topbar } from "./ui/Topbar/TopBar";
import { UnifiedLeftPanel } from "./ui/UnifiedLeftPanel";
import { RenderNode } from "./ui/Canvas/RenderNode";
import { MovableLayer } from "./ui/Canvas/MovableLayer";
import { DataLoading } from "./core/DataLoading";
import * as DefaultTools from "./components";
import { DataProvider } from "./contexts/DataContext";
import { CursorProvider } from "./contexts/CursorContext";
import { ModalProvider } from "./contexts/ModalContext";
import { DeviceProvider, useDevice } from "./contexts/DeviceContext";
import { EditorEvents } from "./hooks/useHotKeys";
import { useAutoScale } from "./hooks/useAutoScale"; // Thêm hook tự động thu phóng

import "../../styles/editorCore.css"; // Custom CSS dành riêng cho EditorCore

interface EditorLayoutProps {
  showSidebar?: boolean;
  showTopbar?: boolean;
  json?: string | null;
  onSave?: (json: string, name?: string, isAutoSave?: boolean) => void;
}

const { useBreakpoint } = Grid;

const EditorLayout = ({
  showSidebar,
  showTopbar,
  json,
  onSave,
}: EditorLayoutProps) => {
  const { device, setDevice } = useDevice();

  // Lấy trạng thái enabled (Edit hay View)
  const { enabled } = useEditor((state) => ({
    enabled: state.options.enabled,
  }));

  const screens = useBreakpoint();
  const isMobile = screens.md === false;

  // Nếu đang Edit (enabled = true): Dùng logic giả lập device cũ
  // Nếu đang View (enabled = false): Trả về style tự nhiên của web (width 100%)
  const isEditing = enabled;

  // Auto-detect device in View Mode (when not editing)
  useEffect(() => {
    if (!isEditing) {
      setDevice(isMobile ? "mobile" : "desktop");
    }
  }, [isEditing, isMobile, setDevice]);

  return (
    <div
      className={`flex flex-col ${
        isEditing
          ? "h-screen overflow-hidden bg-gray-100 dark:bg-[#0b1220]"
          : "h-screen overflow-hidden bg-gray-100 dark:bg-[#0b1220]"
      }`}
    >
      <EditorEvents />

      {/* Chỉ hiện Topbar khi cần */}
      {showTopbar && <Topbar onSave={onSave} />}

      <div className="flex flex-1 h-full relative overflow-hidden">
        {/* Chỉ hiện Sidebar khi đang Edit */}
        {showSidebar && isEditing && (
          <UnifiedLeftPanel initialCollapsed={isMobile} isMobile={isMobile} />
        )}

        {/* Canvas Area Wrapper */}
        <div
          className={`flex-1 relative w-full h-full ${
            showTopbar
              ? "overflow-auto bg-gray-200 dark:bg-[#111b2e] py-8 flex justify-center transition-all duration-300"
              : "overflow-hidden"
          }`}
        >
          {/* --- ARTBOARD --- */}
          <div
            id="craft-artboard"
            className={`craftjs-renderer relative transition-all duration-300 ease-in-out flex-shrink-0
              ${
                showTopbar
                  ? "bg-white dark:bg-transparent shadow-2xl origin-top ring-1 ring-gray-300 dark:ring-gray-700"
                  : "w-full"
              } 
            `}
            style={{
              // LOGIC:
              // View Page (!showTopbar) -> 100% width.
              // Editor Desktop -> 100% width, max 1280px để không bị scale hỏng Selecto/Moveable
              // Editor Mobile -> 375px
              width: showTopbar
                ? device === "mobile"
                  ? "375px"
                  : "100%"
                : "100%",
              
              maxWidth: showTopbar && device !== "mobile" ? "1280px" : "none",

              height: showTopbar
                ? device === "mobile"
                  ? "812px"
                  : "auto"
                : "auto",

              minHeight: showTopbar
                ? device === "mobile"
                  ? "unset"
                  : "100vh"
                : "100vh",

              borderRadius: showTopbar && device === "mobile" ? "30px" : "0px",
              border:
                showTopbar && device === "mobile" ? "12px solid #333" : "none",

              // Bỏ CSS zoom và transform: scale() để tránh làm hỏng tọa độ của Selecto và Moveable.
              // Sử dụng width: 100% kết hợp maxWidth: 1280px là phương pháp chuẩn xác nhất.

              overflow:
                showTopbar && device === "mobile" ? "hidden" : "visible",
            }}
          >
            {/* Notch Simulation */}
            {showTopbar && device === "mobile" && (
              <div className="absolute top-0 left-1/2 transform -translate-x-1/2 w-[120px] h-[30px] bg-[#1f2937] z-50 rounded-b-[20px] pointer-events-none"></div>
            )}

            <div
              className={`w-full h-full relative ${
                showTopbar && device === "mobile"
                  ? "overflow-x-hidden overflow-y-auto bg-white dark:bg-[#0b1220]"
                  : ""
              }`}
            >
              <DataLoading json={json} />
              <Frame>
                <Element is={DefaultTools.Page} canvas>
                  <Element
                    is={DefaultTools.Section}
                    canvas
                    padding={40}
                  ></Element>
                </Element>
              </Frame>

              {isEditing && <MovableLayer />}
            </div>

            {/* Home Button Simulation */}
            {showTopbar && device === "mobile" && (
              <div className="absolute bottom-2 left-1/2 transform -translate-x-1/2 w-[100px] h-[5px] bg-gray-800 rounded-full z-50 pointer-events-none opacity-20"></div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export interface EditorCoreProps {
  json?: string | null; // Dữ liệu thiết kế (JSON String)
  onSave?: (json: string, name?: string, isAutoSave?: boolean) => void; // Callback khi bấm nút Save
  enabled?: boolean; // Chế độ Edit (true) hay View (false)
  enabledComponents?: any; // cho phép chọn các component mong muốn
  config?: {
    // Cấu hình giao diện
    showSidebar?: boolean;
    showTopbar?: boolean;
  };
  userData?: any; // Dữ liệu user (Sales info)
}

export const EditorCore = ({
  json,
  onSave,
  enabled = true,
  enabledComponents = {},
  config = { showSidebar: true, showTopbar: true },
  userData,
}: EditorCoreProps) => {
  const allResolvers = { ...DefaultTools, ...enabledComponents };

  return (
    // Bọc Provider cho thiết bị (Mobile/Desktop)
    <DataProvider initialData={userData}>
      <CursorProvider>
        <ModalProvider>
          <DeviceProvider>
            <Editor
              resolver={allResolvers}
              onRender={RenderNode} // Custom UI khi hover (Khung xanh)
              enabled={enabled} // Edit hay View mode
            >
              <EditorLayout
                showSidebar={config.showSidebar}
                showTopbar={config.showTopbar}
                json={json}
                onSave={onSave}
              />
            </Editor>
          </DeviceProvider>
        </ModalProvider>
      </CursorProvider>
    </DataProvider>
  );
};
