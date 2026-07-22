import {
  useCallback,
  useEffect,
  useRef,
  type WheelEvent,
} from "react";
import {
  Editor,
  Frame,
  Element,
  useEditor,
  type Resolver,
} from "@craftjs/core";
import { Grid } from "antd";

import * as DefaultTools from "./components";
import { CursorProvider } from "./contexts/CursorContext";
import { DataProvider } from "./contexts/DataContext";
import { DeviceProvider } from "./contexts/DeviceContext";
import { ModalProvider } from "./contexts/ModalContext";
import { useDevice } from "./contexts/deviceContextState";
import { DataLoading } from "./core/DataLoading";
import { EditorEvents } from "./hooks/useHotKeys";
import { MovableLayer } from "./ui/Canvas/MovableLayer";
import { RenderNode } from "./ui/Canvas/RenderNode";
import { Topbar } from "./ui/Topbar/TopBar";
import { UnifiedLeftPanel } from "./ui/UnifiedLeftPanel";
import { getDesignMode } from "../../constants/editorDesign";
import type { DesignType } from "../../types/editorDesign";
import type { EditorRecord } from "./types";

import "../../styles/editorCore.css";

interface EditorLayoutProps {
  showSidebar?: boolean;
  showTopbar?: boolean;
  json?: string | null;
  designType: DesignType;
  onSave?: (json: string, name?: string, isAutoSave?: boolean) => void;
}

const { useBreakpoint } = Grid;

const EditorLayout = ({
  showSidebar,
  showTopbar,
  json,
  designType,
  onSave,
}: EditorLayoutProps) => {
  const { device, setDevice, lockMobileDevice } = useDevice();
  const mobileViewportRef = useRef<HTMLDivElement>(null);
  const horizontalLockFrameRef = useRef<number | null>(null);

  // Lấy trạng thái enabled (Edit hay View)
  const { enabled } = useEditor((state) => ({
    enabled: state.options.enabled,
  }));

  const screens = useBreakpoint();
  const isMobile = screens.md === false;

  // Nếu đang Edit (enabled = true): Dùng logic giả lập device cũ
  // Nếu đang View (enabled = false): Trả về style tự nhiên của web (width 100%)
  const isEditing = enabled;
  const isEditorMobile = showTopbar && device === "mobile";
  const isMobileOnly = designType === "mobile-only";
  const isFullscreenWorkspace = isEditing && showTopbar;

  // Auto-detect device in View Mode (when not editing)
  useEffect(() => {
    if (!isEditing) {
      setDevice(isMobile ? "mobile" : "desktop");
    }
  }, [isEditing, isMobile, setDevice]);

  useEffect(() => {
    if (isMobileOnly) {
      setDevice("mobile");
    }
  }, [isMobileOnly, setDevice]);

  const clampMobileViewportScroll = useCallback(() => {
    const viewport = mobileViewportRef.current;
    if (!viewport) return;

    const artboard = document.getElementById("craft-artboard");
    const scrollContainers = new Set<Element>([
      viewport,
      artboard,
      artboard?.parentElement,
      document.documentElement,
      document.body,
      document.scrollingElement,
    ].filter(Boolean) as Element[]);

    let parent = viewport.parentElement;
    while (parent) {
      scrollContainers.add(parent);
      parent = parent.parentElement;
    }

    viewport.querySelectorAll<HTMLElement>("*").forEach((element) => {
      scrollContainers.add(element);
    });

    scrollContainers.forEach((element) => {
      if (element.scrollLeft !== 0) {
        element.scrollLeft = 0;
      }
    });

    window.dispatchEvent(new Event("editor-mobile-viewport-scroll"));
  }, []);

  const scheduleMobileViewportClamp = useCallback(() => {
    if (!isEditorMobile) return;

    clampMobileViewportScroll();

    if (horizontalLockFrameRef.current !== null) {
      cancelAnimationFrame(horizontalLockFrameRef.current);
    }

    horizontalLockFrameRef.current = requestAnimationFrame(() => {
      clampMobileViewportScroll();

      horizontalLockFrameRef.current = requestAnimationFrame(() => {
        clampMobileViewportScroll();
        horizontalLockFrameRef.current = null;
      });
    });
  }, [clampMobileViewportScroll, isEditorMobile]);

  const handleMobileViewportScroll = () => {
    scheduleMobileViewportClamp();
  };

  const handleMobileViewportWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (!isEditorMobile) return;

    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
      event.preventDefault();
    }

    scheduleMobileViewportClamp();
  };

  useEffect(() => {
    if (!isEditorMobile) return;

    const viewport = mobileViewportRef.current;
    if (!viewport) return;

    const handleViewportMutation = () => {
      scheduleMobileViewportClamp();
    };

    viewport.addEventListener("input", handleViewportMutation, true);
    viewport.addEventListener("keydown", handleViewportMutation, true);
    viewport.addEventListener("keyup", handleViewportMutation, true);
    viewport.addEventListener("pointerup", handleViewportMutation, true);
    document.addEventListener("selectionchange", handleViewportMutation);
    scheduleMobileViewportClamp();

    return () => {
      viewport.removeEventListener("input", handleViewportMutation, true);
      viewport.removeEventListener("keydown", handleViewportMutation, true);
      viewport.removeEventListener("keyup", handleViewportMutation, true);
      viewport.removeEventListener("pointerup", handleViewportMutation, true);
      document.removeEventListener("selectionchange", handleViewportMutation);

      if (horizontalLockFrameRef.current !== null) {
        cancelAnimationFrame(horizontalLockFrameRef.current);
        horizontalLockFrameRef.current = null;
      }
    };
  }, [isEditorMobile, scheduleMobileViewportClamp]);

  return (
    <div
      className={`editor-core-shell ${
        isFullscreenWorkspace ? "editor-core-shell--workspace" : ""
      } flex flex-col ${
        isEditing
          ? "h-screen overflow-hidden bg-gray-100 dark:bg-[#0b1220]"
          : "h-screen overflow-hidden bg-gray-100 dark:bg-[#0b1220]"
      }`}
    >
      <EditorEvents />

      {/* Chỉ hiện Topbar khi cần */}
      {showTopbar && (
        <Topbar
          designType={designType}
          lockMobileDevice={lockMobileDevice}
          onSave={onSave}
        />
      )}

      <div className="flex flex-1 h-full relative overflow-hidden">
        {/* Chỉ hiện Sidebar khi đang Edit */}
        {showSidebar && isEditing && (
          <UnifiedLeftPanel initialCollapsed={isMobile} isMobile={isMobile} />
        )}

        {/* Canvas Area Wrapper */}
        <div
          className={`editor-canvas-workspace flex-1 relative w-full h-full ${
            showTopbar
              ? `${
                  isEditorMobile ? "overflow-hidden" : "overflow-auto"
                } bg-gray-200 dark:bg-[#111b2e] py-8 flex justify-center transition-all duration-300`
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

              overflow: isEditorMobile ? "hidden" : "visible",
              contain: isEditorMobile ? "layout paint" : undefined,
            }}
          >
            {/* Notch Simulation */}
            {showTopbar && device === "mobile" && (
              <div className="absolute top-0 left-1/2 transform -translate-x-1/2 w-[120px] h-[30px] bg-[#1f2937] z-50 rounded-b-[20px] pointer-events-none"></div>
            )}

            <div
              id="editor-mobile-viewport"
              ref={mobileViewportRef}
              onScroll={handleMobileViewportScroll}
              onWheel={handleMobileViewportWheel}
              className={`w-full h-full relative ${
                isEditorMobile
                  ? "editor-mobile-viewport overflow-x-hidden overflow-y-auto no-scrollbar bg-white dark:bg-[#0b1220]"
                  : ""
              }`}
              style={{
                overflowX: isEditorMobile ? "hidden" : undefined,
                overscrollBehaviorX: isEditorMobile ? "none" : undefined,
                scrollbarGutter: isEditorMobile ? "stable" : undefined,
                touchAction: isEditorMobile ? "pan-y" : undefined,
              }}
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
  designType?: DesignType;
  enabledComponents?: Resolver; // cho phép chọn các component mong muốn
  config?: {
    // Cấu hình giao diện
    showSidebar?: boolean;
    showTopbar?: boolean;
  };
  userData?: EditorRecord; // Dữ liệu user (Sales info)
}

export const EditorCore = ({
  json,
  onSave,
  enabled = true,
  designType,
  enabledComponents = {},
  config = { showSidebar: true, showTopbar: true },
  userData,
}: EditorCoreProps) => {
  const allResolvers = { ...DefaultTools, ...enabledComponents };
  const designMode = getDesignMode(designType);

  return (
    // Bọc Provider cho thiết bị (Mobile/Desktop)
    <DataProvider initialData={userData}>
      <CursorProvider>
        <ModalProvider>
          <DeviceProvider
            initialDevice={designMode.initialDevice}
            lockMobileDevice={designMode.lockMobileDevice}
          >
            <Editor
              resolver={allResolvers}
              onRender={RenderNode} // Custom UI khi hover (Khung xanh)
              enabled={enabled} // Edit hay View mode
            >
              <EditorLayout
                showSidebar={config.showSidebar}
                showTopbar={config.showTopbar}
                json={json}
                designType={designMode.designType}
                onSave={onSave}
              />
            </Editor>
          </DeviceProvider>
        </ModalProvider>
      </CursorProvider>
    </DataProvider>
  );
};
