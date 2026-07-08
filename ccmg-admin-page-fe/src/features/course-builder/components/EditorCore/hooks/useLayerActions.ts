import { useEditor } from "@craftjs/core";
import { useCallback } from "react";

export const useLayerActions = (nodeId: string | null) => {
  const { actions, query } = useEditor();

  // 1. Helper lấy Z-Index của anh em
  const getSiblingZIndexes = useCallback(() => {
    if (!nodeId) return { maxZ: 0, minZ: 0, currentZ: 0 };

    const node = query.node(nodeId).get();
    const parentId = node.data.parent;
    if (!parentId) return { maxZ: 0, minZ: 0, currentZ: 0 };

    const parentNode = query.node(parentId).get();

    const zIndexes = parentNode.data.nodes
      .map((childId) => {
        const child = query.node(childId).get();
        // Nếu chưa set zIndex, coi như là 0
        // Check nested style.default.zIndex first, then legacy root zIndex
        return child.data.props.style?.default?.zIndex !== undefined
          ? child.data.props.style.default.zIndex
          : child.data.props.zIndex !== undefined
          ? child.data.props.zIndex
          : 0;
      })
      .filter((z) => typeof z === "number");

    const maxZ = zIndexes.length > 0 ? Math.max(...zIndexes) : 0;
    const minZ = zIndexes.length > 0 ? Math.min(...zIndexes) : 0;
    const currentZ =
      node.data.props.style?.default?.zIndex !== undefined
        ? node.data.props.style.default.zIndex
        : node.data.props.zIndex || 0;

    return { maxZ, minZ, currentZ };
  }, [query, nodeId]);

  // 2. Bring to Front (Lên đỉnh)
  const bringToFront = useCallback(() => {
    if (!nodeId) return;
    const { maxZ } = getSiblingZIndexes();
    actions.setProp(nodeId, (props: any) => {
      if (!props.style) props.style = {};
      if (!props.style.default) props.style.default = {};
      props.style.default.zIndex = maxZ + 1;
      // Cleanup legacy
      if (props.zIndex !== undefined) delete props.zIndex;
    });
  }, [nodeId, actions, getSiblingZIndexes]);

  // 3. Send to Back (Xuống đáy - NHƯNG KHÔNG ÂM)
  const sendToBack = useCallback(() => {
    if (!nodeId) return;
    const { minZ } = getSiblingZIndexes();

    actions.setProp(nodeId, (props: any) => {
      // Logic: Lấy số nhỏ nhất trừ 1, nhưng KHÔNG được nhỏ hơn 0
      if (!props.style) props.style = {};
      if (!props.style.default) props.style.default = {};
      props.style.default.zIndex = Math.max(0, minZ - 1);
      // Cleanup legacy
      if (props.zIndex !== undefined) delete props.zIndex;
    });
  }, [nodeId, actions, getSiblingZIndexes]);

  // 4. Lên 1 lớp
  const moveLayerUp = useCallback(() => {
    if (!nodeId) return;
    actions.setProp(nodeId, (props: any) => {
      if (!props.style) props.style = {};
      if (!props.style.default) props.style.default = {};
      const currentZ =
        props.style.default.zIndex !== undefined
          ? props.style.default.zIndex
          : props.zIndex || 0;
      props.style.default.zIndex = currentZ + 1;
      // Cleanup legacy
      if (props.zIndex !== undefined) delete props.zIndex;
    });
  }, [nodeId, actions]);

  // 5. Xuống 1 lớp (KHÔNG ÂM)
  const moveLayerDown = useCallback(() => {
    if (!nodeId) return;
    actions.setProp(nodeId, (props: any) => {
      // Giảm 1 nhưng chặn ở 0
      if (!props.style) props.style = {};
      if (!props.style.default) props.style.default = {};
      const currentZ =
        props.style.default.zIndex !== undefined
          ? props.style.default.zIndex
          : props.zIndex || 0;
      props.style.default.zIndex = Math.max(0, currentZ - 1);
      // Cleanup legacy
      if (props.zIndex !== undefined) delete props.zIndex;
    });
  }, [nodeId, actions]);

  return {
    bringToFront,
    sendToBack,
    moveLayerUp,
    moveLayerDown,
  };
};
