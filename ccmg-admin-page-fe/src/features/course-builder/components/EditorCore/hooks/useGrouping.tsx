import { useEditor, Element } from "@craftjs/core";

import { Group } from "../components/Group/Group";
import { useDevice } from "../contexts/deviceContextState";
import { getBoundingBox } from "../helper/updatePosition";
import {
  isEditorRecord,
  type EditorComponentProps,
  type EditorRecord,
} from "../types";

const getLayoutProps = (props: EditorComponentProps): EditorRecord => {
  if (!isEditorRecord(props.layout)) props.layout = {};
  return props.layout;
};

const getMobileProps = (props: EditorComponentProps): EditorRecord => {
  if (!isEditorRecord(props.mobile)) props.mobile = {};
  return props.mobile;
};

const getNumber = (value: unknown) => parseFloat(String(value)) || 0;

export const useGrouping = () => {
  const { device } = useDevice();
  const { query, actions, selectedIds } = useEditor((state) => ({
    selectedIds: Array.from(state.events.selected),
  }));

  const handleGroup = () => {
    // 1. Kiểm tra đầu vào
    if (selectedIds.length < 2) {
      console.warn("Need at least 2 items");
      return;
    }

    // Lấy DOM elements thực tế từ danh sách ID
    const targets: HTMLElement[] = [];
    const nodes = selectedIds.map((id) => query.node(id).get());

    // Check xem tất cả có cùng cha không
    const parentId = nodes[0].data.parent;
    if (!nodes.every((n) => n.data.parent === parentId)) {
      console.warn("Chỉ được group các phần tử cùng cấp!");
      return;
    }
    if (!parentId) {
      console.error("Parent ID is missing");
      return;
    }
    // Lấy DOM
    selectedIds.forEach((id) => {
      const dom = query.node(id).get().dom as HTMLElement | null;
      if (dom) targets.push(dom);
    });

    if (targets.length !== selectedIds.length) return; // Chưa load xong DOM

    // 2. Tính toán khung bao (Bounding Box)
    const groupRect = getBoundingBox(targets);
    if (!groupRect) return;

    // 3. Lấy thông tin Cha để tính tọa độ tương đối
    const parentNode = query.node(parentId).get();
    const parentDom = parentNode.dom;

    if (!parentDom) return;
    const parentRect = parentDom.getBoundingClientRect();

    // Tọa độ của Group mới (Relative với Cha)
    const groupLeft = groupRect.left - parentRect.left;
    const groupTop = groupRect.top - parentRect.top;

    // 4. Tạo Node Group
    const nodeTree = query
      .parseReactElement(
        <Element
          is={Group}
          canvas
          layout={{
            left: groupLeft,
            top: groupTop,
            position: "absolute",
            width: groupRect.width,
            height: groupRect.height,
          }}
          style={{
            default: {
              padding: 0,
              background: "transparent",
            },
          }}
          // Ensure defaults just in case
          backgroundColor="transparent"
          padding={0}
          isGroup={true}
        />
      )
      .toNodeTree();

    const groupId = nodeTree.rootNodeId;

    // 5. Thêm Group vào Editor
    const groupNode = nodeTree.nodes[groupId];
    actions.add(groupNode, parentId);

    // 6. Di chuyển con vào & Tính lại tọa độ
    nodes.forEach((node) => {
      const childDom = query.node(node.id).get().dom as HTMLElement | null;
      if (!childDom) return;

      const childRect = childDom.getBoundingClientRect();

      // Di chuyển vào trong Group
      actions.move(node.id, groupId, nodes.length);

      // FIX: Trừ đi Border (1px) nếu Container có class 'border'
      const groupBorderWidth = 1;

      const newRelativeLeft =
        childRect.left - groupRect.left - groupBorderWidth;
      const newRelativeTop = childRect.top - groupRect.top - groupBorderWidth;

      actions.setProp(node.id, (props: EditorComponentProps) => {
        const layout = getLayoutProps(props);

        // Cần đảm bảo vị trí mới không bị âm quá nhỏ
        layout.left = newRelativeLeft;
        layout.top = newRelativeTop;
        layout.position = "absolute";

        if (device === "mobile") {
          if (!isEditorRecord(layout.mobile)) layout.mobile = {};
          layout.mobile.left = newRelativeLeft;
          layout.mobile.top = newRelativeTop;
          layout.mobile.position = "absolute";
        }
      });
    });

    // 7. Chọn Group mới
    setTimeout(() => {
      actions.selectNode(groupId);
    }, 200);
  };

  const handleUngroup = () => {
    if (selectedIds.length !== 1) return;

    const groupNodeId = selectedIds[0];
    const groupNode = query.node(groupNodeId).get();

    // Check isGroup prop
    if (!groupNode.data.props.isGroup) {
      console.warn("Not a group");
      return;
    }

    const parentId = groupNode.data.parent;
    if (!parentId) return;

    const childrenIds = [...groupNode.data.nodes];
    if (childrenIds.length === 0) {
      actions.delete(groupNodeId);
      return;
    }

    const gProps = groupNode.data.props;
    const isMobile = device === "mobile";
    const gLayout = isMobile
      ? gProps.mobile
      : gProps.layout
      ? gProps.layout
      : gProps;

    const gLeft = parseFloat(gLayout.left) || 0;
    const gTop = parseFloat(gLayout.top) || 0;

    // Move children
    actions.move(childrenIds, parentId, 0);

    childrenIds.forEach((childId) => {
      actions.setProp(childId, (props: EditorComponentProps) => {
        const cLayout = isMobile
          ? isEditorRecord(props.mobile)
            ? props.mobile
            : {}
          : isEditorRecord(props.layout)
          ? props.layout
          : {};
        const cLeft = getNumber(cLayout.left);
        const cTop = getNumber(cLayout.top);

        const newLeft = gLeft + cLeft;
        const newTop = gTop + cTop;

        if (isMobile) {
          const mobile = getMobileProps(props);
          mobile.left = newLeft;
          mobile.top = newTop;
          mobile.position = "absolute";
        } else {
          const layout = getLayoutProps(props);
          layout.left = newLeft;
          layout.top = newTop;
          layout.position = "absolute";
        }
      });
    });

    actions.delete(groupNodeId);
    setTimeout(() => actions.selectNode(childrenIds), 0);
  };

  return { handleGroup, handleUngroup };
};
