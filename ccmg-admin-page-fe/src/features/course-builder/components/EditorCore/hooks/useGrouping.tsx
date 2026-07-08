import { useEditor, Element } from "@craftjs/core";
import { useDevice } from "../contexts/DeviceContext";
import { Group } from "../components/Group/Group";
import { getBoundingBox } from "../helper/updatePosition";

export const useGrouping = () => {
  const { device } = useDevice();
  const { query, actions, selectedIds } = useEditor((state) => ({
    selectedIds: Array.from(state.events.selected),
  }));

  const handleGroup = () => {
    console.log("handleGroup Start", selectedIds);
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
    console.log("Parent ID:", parentId);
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
      // @ts-ignore
      const dom = query.node(id).get().dom;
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
      // @ts-ignore
      const childDom = query.node(node.id).get().dom;
      if (!childDom) return;

      const childRect = childDom.getBoundingClientRect();

      // Di chuyển vào trong Group
      actions.move(node.id, groupId, nodes.length);

      // FIX: Trừ đi Border (1px) nếu Container có class 'border'
      const groupBorderWidth = 1;

      const newRelativeLeft =
        childRect.left - groupRect.left - groupBorderWidth;
      const newRelativeTop = childRect.top - groupRect.top - groupBorderWidth;

      actions.setProp(node.id, (props: any) => {
        if (!props.layout) props.layout = {};

        // Cần đảm bảo vị trí mới không bị âm quá nhỏ
        props.layout.left = newRelativeLeft;
        props.layout.top = newRelativeTop;
        props.layout.position = "absolute";

        if (device === "mobile") {
          if (!props.layout.mobile) props.layout.mobile = {};
          props.layout.mobile.left = newRelativeLeft;
          props.layout.mobile.top = newRelativeTop;
          props.layout.mobile.position = "absolute";
        }
      });
    });

    // 7. Chọn Group mới
    setTimeout(() => {
      actions.selectNode(groupId);
    }, 200);
  };

  const handleUngroup = () => {
    console.log("handleUngroup Start", selectedIds);
    if (selectedIds.length !== 1) return;

    const groupNodeId = selectedIds[0];
    const groupNode = query.node(groupNodeId).get();

    console.log(
      "Ungroup Node:",
      groupNode.data.displayName,
      groupNode.data.props.isGroup
    );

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
      actions.setProp(childId, (props: any) => {
        const cLayout = isMobile ? props.mobile || {} : props.layout || {};
        const cLeft = parseFloat(cLayout.left) || 0;
        const cTop = parseFloat(cLayout.top) || 0;

        const newLeft = gLeft + cLeft;
        const newTop = gTop + cTop;

        if (isMobile) {
          if (!props.mobile) props.mobile = {};
          props.mobile.left = newLeft;
          props.mobile.top = newTop;
          props.mobile.position = "absolute";
        } else {
          if (!props.layout) props.layout = {};
          props.layout.left = newLeft;
          props.layout.top = newTop;
          props.layout.position = "absolute";
        }
      });
    });

    actions.delete(groupNodeId);
    setTimeout(() => actions.selectNode(childrenIds), 0);
  };

  return { handleGroup, handleUngroup };
};
