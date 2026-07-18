import { useEditor } from "@craftjs/core";

import { getEditorComponentMeta } from "../helper/getEditorComponentMeta";

export const useSelectedComponentMeta = () => {
  const { selectedIds, activeNodeId, nodes, query } = useEditor((state) => {
    const ids = Array.from(state.events.selected).filter(
      (id) => id !== "ROOT" && Boolean(state.nodes[id]),
    );

    return {
      selectedIds: ids,
      activeNodeId: ids.length === 1 ? ids[0] : null,
      nodes: state.nodes,
    };
  });

  if (!activeNodeId) {
    return {
      selectedIds,
      activeNodeId,
      selectedNode: null,
      componentMeta: null,
    };
  }

  const selectedNode = nodes[activeNodeId];
  let isDeletable = true;

  try {
    isDeletable = query.node(activeNodeId).isDeletable();
  } catch {
    isDeletable = false;
  }

  return {
    selectedIds,
    activeNodeId,
    selectedNode,
    componentMeta: getEditorComponentMeta(activeNodeId, selectedNode, isDeletable),
  };
};
