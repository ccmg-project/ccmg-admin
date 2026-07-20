import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useEditor } from "@craftjs/core";
import Moveable from "react-moveable";
import Selecto from "react-selecto";

import {
  updateLabelPosition,
  updateToolbarPosition,
} from "../../helper/updatePosition";
import { useDevice } from "../../contexts/DeviceContext";
import { useAlignment } from "../../hooks/useAlignment";
import { useClipboard } from "../../hooks/useClipboard";
import { useContextualToolbarActions } from "../../hooks/useContextualToolbarActions";
import { useGrouping } from "../../hooks/useGrouping";
import { useLayerActions } from "../../hooks/useLayerActions";
import { useSelectedComponentMeta } from "../../hooks/useSelectedComponentMeta";
import QuickToolbar from "./QuickToolbar";

const LAYOUT_KEYS = [
  "top",
  "left",
  "width",
  "height",
  "zIndex",
  "position",
  "display",
];

export const MovableLayer = () => {
  // --- LẤY THÔNG TIN CÁC NODE ĐANG ĐƯỢC CHỌN ---
  const { selectedIds, actions, query, enabled } = useEditor((state) => {
    // state.events.selected là 1 Set chứa các ID của nodes đang được chọn
    const ids = Array.from(state.events.selected).filter(
      (id) => !!state.nodes[id]
    );

    // Lấy thông tin chi tiết chỉ khi single select (để hiển thị Label/Toolbar)
    let currentElementId = undefined; // HTML ID
    let currentDisplayName = undefined; // Tên hiển thị

    if (ids.length === 1) {
      const nodeId = ids[0];
      if (state.nodes[nodeId]) {
        // Lấy HTML element ID (người dùng tự đặt trong LayerSettings)
        currentElementId = state.nodes[nodeId].data.props.elementId;

        // Lấy tên hiển thị: Ưu tiên custom name, nếu không có thì lấy default name
        currentDisplayName =
          state.nodes[nodeId].data.custom.displayName || // Tên custom (người dùng đặt)
          state.nodes[nodeId].data.displayName; // Tên mặc định (Text, Button, etc.)
      }
    }

    // Return các giá trị cần dùng
    return {
      selectedIds: ids, // Mảng các ID đang được chọn (có thể nhiều)
      elementId: currentElementId, // HTML ID
      displayName: currentDisplayName, // Tên hiển thị
      enabled: state.options.enabled,
    };
  });

  // lấy trạng thái của thiết bị hiện tại
  const { device } = useDevice();
  const { componentMeta } = useSelectedComponentMeta();

  // logic căn lề
  const { alignNodes } = useAlignment();

  // State quản lý danh sách targets
  const [targets, setTargets] = useState<HTMLElement[]>([]);
  // state quản lý danh sách guidelines
  const [guidelines, setGuidelines] = useState<HTMLElement[]>([]);

  // refs
  const moveableRef = useRef<Moveable>(null);
  const selectoRef = useRef<Selecto>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const shouldBlockClickRef = useRef(false);
  const resizeFrameRef = useRef<number | null>(null);

  // --- LẤY THÔNG TIN ITEM CHÍNH (Để hiển thị Label/Toolbar khi chọn 1) ---
  const primaryNodeId = selectedIds.length === 1 ? selectedIds[0] : null;
  const nodes = query.getNodes();
  const primaryNode =
    primaryNodeId && nodes[primaryNodeId]
      ? query.node(primaryNodeId).get()
      : null;
  const { top, left, width, height, rotate } = primaryNode?.data.props || {};

  // Logic hooks (Copy/Paste/Z-Index)
  const { copy, paste } = useClipboard();
  const { bringToFront, sendToBack } = useLayerActions(primaryNodeId);
  const { handleGroup, handleUngroup } = useGrouping();

  // CHUYỂN ĐỔI: CRAFT IDs -> DOM ELEMENTS
  useEffect(() => {
    const newTargets: HTMLElement[] = [];
    const newGuidelines: HTMLElement[] = [];

    // Tạo danh sách targets
    selectedIds.forEach((id) => {
      const node = query.getNodes()[id] ? query.node(id).get() : null;
      if (node && node.dom && id !== "ROOT") {
        newTargets.push(node.dom);
      }
    });

    // Tạo danh sách guidelines
    const allNodes = query.getNodes();
    Object.keys(allNodes).forEach((nodeId) => {
      if (!selectedIds.includes(nodeId) && nodeId !== "ROOT") {
        const node = allNodes[nodeId] ? query.node(nodeId).get() : null;
        if (node?.dom && node.dom.isConnected) {
          newGuidelines.push(node.dom);
        }
      }
    });

    setTargets(newTargets);
    setGuidelines(newGuidelines);
  }, [selectedIds, query]);

  // Cập nhật khung khi targets hoặc props thay đổi
  useEffect(() => {
    let animationFrameId: number;
    let startTime: number;

    const animateMoveable = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const elapsed = timestamp - startTime;

      moveableRef.current?.updateRect();
      if (targets.length > 0) {
        updateToolbarPosition(targets, toolbarRef);
        updateLabelPosition(targets, labelRef);
      }

      // Tiếp tục cập nhật trong 400ms để bắt kịp CSS transition mượt mà
      if (elapsed < 400) {
        animationFrameId = requestAnimationFrame(animateMoveable);
      }
    };

    if (moveableRef.current) {
      animationFrameId = requestAnimationFrame(animateMoveable);
    }

    return () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    };
  }, [targets, top, left, width, height, rotate, device]);

  // ==> BLOCK CLICK
  useEffect(() => {
    const captureClick = (e: MouseEvent) => {
      if (shouldBlockClickRef.current) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        shouldBlockClickRef.current = false; // Tắt bẫy sau khi bắt được
      }
    };
    window.addEventListener("click", captureClick, true);
    return () => window.removeEventListener("click", captureClick, true);
  }, []);

  useEffect(() => {
    return () => {
      if (resizeFrameRef.current !== null) {
        cancelAnimationFrame(resizeFrameRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const syncSelectionOverlay = () => {
      moveableRef.current?.updateRect();
      if (targets.length > 0) {
        updateToolbarPosition(targets, toolbarRef);
        updateLabelPosition(targets, labelRef);
      }
    };

    window.addEventListener(
      "editor-mobile-viewport-scroll",
      syncSelectionOverlay
    );

    return () => {
      window.removeEventListener(
        "editor-mobile-viewport-scroll",
        syncSelectionOverlay
      );
    };
  }, [targets]);

  const syncMoveableAfterResize = useCallback(() => {
    if (resizeFrameRef.current !== null) {
      cancelAnimationFrame(resizeFrameRef.current);
    }

    resizeFrameRef.current = requestAnimationFrame(() => {
      moveableRef.current?.updateRect();
      resizeFrameRef.current = null;
    });
  }, []);

  // helper lưu props theo device
  const updatePropsByDevice = (props: any, data: any) => {
    const hasLayout = props.layout !== undefined;

    if (device === "mobile") {
      if (hasLayout) {
        // structure mới layout.mobile
        if (!props.layout.mobile) props.layout.mobile = {};
        Object.keys(data).forEach((key) => {
          props.layout.mobile[key] = data[key];
        });
        if (props.style?.default) {
          if (data.width !== undefined) delete props.style.default.width;
          if (data.height !== undefined) delete props.style.default.height;
        }
        if (
          props.layout.mobile.position === "static" ||
          !props.layout.mobile.position
        ) {
          props.layout.mobile.position = "absolute";
        }
        if (props.mobile) {
          delete props.mobile;
        }
      } else {
        if (!props.mobile) props.mobile = {};
        Object.keys(data).forEach((key) => {
          props.mobile[key] = data[key];
        });
        if (props.mobile.position === "static" || !props.mobile.position) {
          props.mobile.position = "absolute";
        }
      }
    } else {
      if (hasLayout) {
        // 1. Structure Mới: Đẩy vào props.layout
        Object.keys(data).forEach((key) => {
          if (LAYOUT_KEYS.includes(key)) {
            // Nếu là top, left, width... -> Đẩy vào layout
            props.layout[key] = data[key];
          } else {
            if (props.content && key === "text") {
              props.content.text = data[key];
            } else {
              props[key] = data[key];
            }
          }
        });

        if (props.style?.default) {
          if (data.width !== undefined) delete props.style.default.width;
          if (data.height !== undefined) delete props.style.default.height;
        }

        // Đảm bảo position absolute cho Desktop Drag & Drop
        if (!props.layout.position || props.layout.position === "static") {
          props.layout.position = "absolute";
        }
      } else {
        // 2. Structure Cũ: Lưu vào root (Fallback)
        Object.keys(data).forEach((key) => {
          props[key] = data[key];
        });
      }
    }
  };

  // ==> DRAG
  const onDrag = useCallback(
    ({ target, left, top }: any) => {
      target.style.left = `${left}px`;
      target.style.top = `${top}px`;

      // Luôn update Toolbar theo thời gian thực (cho cả Single và Multi)
      if (toolbarRef.current) updateToolbarPosition(targets, toolbarRef);

      // Label chỉ hiện khi Single
      if (targets.length === 1 && labelRef.current) {
        updateLabelPosition(targets, labelRef);
      }

      syncMoveableAfterResize();
    },
    [syncMoveableAfterResize, targets]
  );

  const onDragGroup = useCallback(
    ({ events }: any) => {
      events.forEach(({ target, left, top }: any) => {
        target.style.left = `${left}px`;
        target.style.top = `${top}px`;
      });

      // QUAN TRỌNG: Phải update vị trí Toolbar khi kéo cả nhóm
      if (toolbarRef.current) updateToolbarPosition(targets, toolbarRef);
      if (labelRef.current) updateLabelPosition(targets, labelRef);

      syncMoveableAfterResize();
    },
    [syncMoveableAfterResize, targets]
  );

  const onDragGroupEnd = useCallback(
    ({ events }: any) => {
      events.forEach(({ target, lastEvent }: any) => {
        const id = target.dataset.craftId || target.id;
        if (id && lastEvent) {
          actions.setProp(id, (props: any) => {
            updatePropsByDevice(props, {
              left: target.offsetLeft,
              top: target.offsetTop,
            });
          });
        }
      });

      syncMoveableAfterResize();
    },
    [actions, device, syncMoveableAfterResize]
  );

  // ==> RESIZE
  const onResize = useCallback(
    ({ target, width, height, drag }: any) => {
      target.style.minWidth = "0px";
      target.style.maxWidth = "none";
      target.style.width = `${width}px`;
      target.style.height = `${height}px`;
      target.style.left = `${drag.left}px`;
      target.style.top = `${drag.top}px`;

      if (toolbarRef.current) updateToolbarPosition(targets, toolbarRef);

      if (targets.length === 1 && labelRef.current) {
        updateLabelPosition(targets, labelRef);
      }
    },
    [targets]
  );

  const onResizeGroup = useCallback(
    ({ events }: any) => {
      events.forEach(({ target, width, height, drag }: any) => {
        target.style.minWidth = "0px";
        target.style.maxWidth = "none";
        target.style.width = `${width}px`;
        target.style.height = `${height}px`;
        target.style.left = `${drag.left}px`;
        target.style.top = `${drag.top}px`;
      });

      if (toolbarRef.current) updateToolbarPosition(targets, toolbarRef);
      if (labelRef.current) updateLabelPosition(targets, labelRef);
    },
    [targets]
  );

  const onResizeGroupEnd = useCallback(
    ({ events }: any) => {
      events.forEach(({ target, lastEvent }: any) => {
        const id = target.dataset.craftId || target.id;
        if (id && lastEvent) {
          actions.setProp(id, (props: any) => {
            updatePropsByDevice(props, {
              width: lastEvent.width,
              height: lastEvent.height,
              left: lastEvent.drag.left,
              top: lastEvent.drag.top,
            });
          });
        }
      });
    },
    [actions, device]
  );

  // ==> ROTATE
  const onRotate = useCallback(
    ({ target, transform }: any) => {
      target.style.transform = transform;

      if (toolbarRef.current) updateToolbarPosition(targets, toolbarRef);

      if (targets.length === 1 && labelRef.current) {
        updateLabelPosition(targets, labelRef);
      }
    },
    [targets]
  );

  const onRotateGroup = useCallback(
    ({ events }: any) => {
      events.forEach(({ target, transform }: any) => {
        target.style.transform = transform;
      });

      if (toolbarRef.current) updateToolbarPosition(targets, toolbarRef);
      if (labelRef.current) updateLabelPosition(targets, labelRef);
    },
    [targets]
  );

  const onRotateGroupEnd = useCallback(
    ({ events }: any) => {
      events.forEach(({ target, lastEvent }: any) => {
        const id = target.dataset.craftId || target.id;
        if (id && lastEvent) {
          actions.setProp(id, (props: any) => {
            updatePropsByDevice(props, {
              rotate: lastEvent.rotation,
            });
          });
        }
      });
    },
    [actions, device]
  );

  // --- 3. HANDLERS CHO SELECTO (KÉO CHỌN) ---
  const onDragStart = (e: any) => {
    const target = e.inputEvent.target as HTMLElement;

    // A. Nếu click vào Moveable Control -> Dừng Selecto
    if (moveableRef.current?.isMoveableElement(target)) {
      e.stop();
      return;
    }

    // B. Nếu click vào Item con (Icon/Button) -> Dừng Selecto để Moveable kéo item đi
    const clickedItem = target.closest(".selector-item");
    if (clickedItem) {
      e.stop();
      return;
    }
    shouldBlockClickRef.current = false;
  };

  const onSelect = () => {
    shouldBlockClickRef.current = true;
  };

  const onSelectEnd = (e: any) => {
    // 1. Lấy danh sách ID quét được
    const selectedDOMs = e.selected;
    const ids: string[] = [];
    
    // Lấy danh sách tất cả các node hợp lệ hiện có trong CraftJS
    const validNodes = query.getNodes();

    selectedDOMs.forEach((dom: HTMLElement) => {
      const craftId = dom.dataset.craftId || dom.id;
      // CHỈ thêm vào danh sách chọn nếu craftId hợp lệ và THỰC SỰ TỒN TẠI trong state
      if (craftId && craftId !== "ROOT" && validNodes[craftId]) {
        ids.push(craftId);
      }
    });

    // 2. LOGIC QUYẾT ĐỊNH CHẶN CLICK
    if (ids.length > 0) {
      // --- TRƯỜNG HỢP A: CÓ CHỌN ĐƯỢC ITEM ---

      shouldBlockClickRef.current = true;

      // Giữ 100ms để tiêu diệt cú click ma, sau đó tắt đi
      setTimeout(() => {
        shouldBlockClickRef.current = false;
      }, 100);

      // Thực hiện chọn
      if (e.inputEvent?.shiftKey) {
        actions.selectNode([...selectedIds, ...ids]);
      } else {
        actions.selectNode(ids);
      }
    } else {
      // --- TRƯỜNG HỢP B: KHÔNG CHỌN ĐƯỢC GÌ ---
      shouldBlockClickRef.current = false;

      // Nếu là Drag (Kéo) nhưng không trúng gì -> Bỏ chọn tất cả
      if (e.isDragStart) {
        actions.clearEvents();
      }

      // Nếu là Click đơn (!isDragStart) -> Không làm gì cả -> Để Click lọt xuống Section
    }
  };

  // --- HANDLERS CHO TOOLBAR ---
  const handleDelete = () => {
    // Xóa tất cả item đang chọn
    if (selectedIds.length > 0) {
      selectedIds.forEach((id) => actions.delete(id));
    }
  };

  const handleDuplicate = () => {
    let targetParentId = null;
    if (selectedIds.length > 0) {
      const firstNodeId = selectedIds[0];
      if (!query.getNodes()[firstNodeId]) return;

      const firstNode = query.node(firstNodeId).get();
      targetParentId = firstNode.data.parent;
    }

    // TRƯỜNG HỢP 1: Multi-select (Chọn nhiều)
    if (selectedIds.length > 1) {
      copy();
      paste(targetParentId);
    }
    // TRƯỜNG HỢP 2: Single-select (Chọn 1)
    else if (primaryNodeId) {
      copy(primaryNodeId);
      paste(targetParentId);
    }
  };

  const handleBringToFront = () => {
    if (primaryNodeId) {
      bringToFront();
    }
  };

  const handleSendToBack = () => {
    if (primaryNodeId) {
      sendToBack();
    }
  };

  const handleAlign = (alignment: string) => {
    alignNodes(alignment);
  };

  const handleOpenSettings = useCallback(() => {
    window.dispatchEvent(new CustomEvent("course-builder:open-settings"));
  }, []);

  const toolbarHandlers = useMemo(
    () => ({
      onDelete: handleDelete,
      onDuplicate: handleDuplicate,
      onBringToFront: handleBringToFront,
      onSendToBack: handleSendToBack,
      onAlign: handleAlign,
      onGroup: handleGroup,
      onUngroup: handleUngroup,
      onOpenSettings: handleOpenSettings,
    }),
    [
      handleDelete,
      handleDuplicate,
      handleBringToFront,
      handleSendToBack,
      handleAlign,
      handleGroup,
      handleUngroup,
      handleOpenSettings,
    ],
  );

  // START: functions handled by useGrouping hook
  // END: functions handled by useGrouping hook

  // --- LOGIC HIỂN THỊ LABEL & TOOLBAR ---
  // Xác định chế độ
  const isMulti = targets.length > 1;

  const isRealRoot = targets.length === 1 && targets[0].id === "ROOT";

  const isSection =
    targets.length === 1 && primaryNode?.data.name === "Section";

  // Check if selected item is a Group
  const isSelectedGroup =
    targets.length === 1 &&
    (!!primaryNode?.data.props?.isGroup ||
      primaryNode?.data.displayName === "Group");

  const isBackground = isRealRoot || isSection;
  const isCompactSelection =
    targets.length === 1 &&
    !isSection &&
    ((targets[0]?.offsetWidth || 0) < 96 ||
      (targets[0]?.offsetHeight || 0) < 36);

  const shouldShowToolbar = targets.length > 0 && !isRealRoot;

  // Label: Chỉ ẩn cho ROOT, vẫn hiển thị cho Section
  const shouldShowLabel =
    targets.length > 0 && !isRealRoot && !isSection && !isCompactSelection;
  const shouldShowMoveable = targets.length > 0 && !isSection;
  const toolbarOrientation = isSection ? "vertical" : "horizontal";
  const toolbarActions = useContextualToolbarActions({
    componentMeta,
    handlers: toolbarHandlers,
    isMultiSelect: isMulti,
    isGroup: isSelectedGroup,
  });

  let labelText = "";
  let displayId = null;

  if (isMulti) {
    // Chế độ Multi: Chỉ hiện số lượng
    labelText = `${targets.length} items selected`;
  } else if (primaryNode) {
    const name =
      primaryNode.data.custom.displayName || primaryNode.data.displayName;
    const systemIdSuffix = primaryNode.id ? primaryNode.id.substring(0, 4) : "";
    labelText = `${name}#${systemIdSuffix}`;
    displayId = primaryNode.data.props.elementId;
  }

  // Logic: Ẩn khi đang Preview HOẶC khi không chọn gì cả
  if (!enabled) return null;

  return (
    <>
      <Selecto
        ref={selectoRef}
        dragContainer={".craftjs-renderer"}
        container={
          (document.querySelector(".craftjs-renderer") as HTMLElement | null) ||
          document.body
        }
        selectableTargets={[".selector-item"]} // Đảm bảo RenderNode đã gán class này
        hitRate={0}
        selectByClick={false}
        selectFromInside={true}
        toggleContinueSelect={["shift"]}
        // logic kéo chọn
        onSelect={onSelect}
        onDragStart={onDragStart}
        onSelectEnd={onSelectEnd}
      />

      {shouldShowMoveable && (
        <Moveable
          key={selectedIds.join("-")} // Quan trọng: Re-render khi số lượng item thay đổi
          ref={moveableRef}
          target={targets} // Truyền mảng targets
          useResizeObserver={true}
          useMutationObserver={true}
          origin={false}
          draggable={!isBackground}
          resizable={!isRealRoot}
          rotatable={!isBackground}
          // Single Handlers
          onDrag={onDrag}
          onDragEnd={({ lastEvent }) => {
            if (targets.length === 1 && lastEvent)
              onDragGroupEnd({ events: [{ target: targets[0], lastEvent }] });
          }}
          onResize={onResize}
          onResizeEnd={({ lastEvent }) => {
            if (targets.length === 1 && lastEvent)
              onResizeGroupEnd({ events: [{ target: targets[0], lastEvent }] });
          }}
          onRotate={onRotate}
          onRotateEnd={({ lastEvent }) => {
            if (targets.length === 1 && lastEvent)
              onRotateGroupEnd({ events: [{ target: targets[0], lastEvent }] });
          }}
          // Group Handlers (Multi)
          onDragGroup={onDragGroup}
          onDragGroupEnd={onDragGroupEnd}
          onResizeGroup={onResizeGroup}
          onResizeGroupEnd={onResizeGroupEnd}
          onRotateGroup={onRotateGroup}
          onRotateGroupEnd={onRotateGroupEnd}
          // Configs
          throttleDrag={0}
          throttleResize={0}
          throttleRotate={0}
          rotationPosition={"top"}
          snapRotationDegrees={[0, 90, 180, 270]}
          renderDirections={["nw", "n", "ne", "w", "e", "sw", "s", "se"]}
          snappable={true}
          snapThreshold={5}
          isDisplaySnapDigit={true}
          snapGap={true}
          elementGuidelines={guidelines}
          snapDirections={{
            top: true,
            left: true,
            bottom: true,
            right: true,
            center: true,
            middle: true,
          }}
          elementSnapDirections={{
            top: true,
            left: true,
            bottom: true,
            right: true,
            center: true,
            middle: true,
          }}
          className={`${
            isBackground ? "moveable-root-selected" : "custom-moveable"
          } ${targets.length > 1 ? "group-selected" : ""}`}
        />
      )}

      {/* --- QUICK TOOLBAR --- */}
      {shouldShowToolbar && (
        <QuickToolbar
          ref={toolbarRef}
          actions={toolbarActions}
          componentMeta={componentMeta}
          orientation={toolbarOrientation}
          onDelete={handleDelete}
          onDuplicate={handleDuplicate}
          onBringToFront={handleBringToFront}
          onSendToBack={handleSendToBack}
          onAlign={handleAlign}
          onGroup={handleGroup}
          onUngroup={handleUngroup}
          isMultiSelect={isMulti}
          isGroup={isSelectedGroup}
        />
      )}

      {/* --- LABEL --- */}
      {shouldShowLabel && (
        <div
          ref={labelRef}
          className="fixed z-[3000] text-white text-[10px] px-2 py-0.5 pointer-events-none flex items-center gap-2 shadow-sm transition-none bg-blue-600"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            height: "24px",
            whiteSpace: "nowrap",
            borderRadius: isSection ? "0 4px 4px 0" : "4px 4px 4px 0",
          }}
        >
          {/* Tên hoặc Số lượng */}
          <span className="font-bold">{labelText}</span>

          {/* ID */}
          {!isMulti && displayId && (
            <span className="opacity-80 font-normal ml-1 bg-black/20 px-1 rounded text-[9px]">
              #{displayId}
            </span>
          )}
        </div>
      )}
    </>
  );
};
