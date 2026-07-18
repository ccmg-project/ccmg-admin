import type {
  EditorComponentMeta,
  EditorComponentType,
} from "../types/toolbar";

type CraftNodeLike = {
  id?: string;
  data?: {
    name?: string;
    displayName?: string;
    custom?: {
      displayName?: string;
    };
    props?: {
      isGroup?: boolean;
    };
    type?: unknown;
    related?: {
      settings?: unknown;
    };
  };
};

const TYPE_ALIASES: Record<string, EditorComponentType> = {
  button: "button",
  container: "container",
  group: "group",
  icon: "icon",
  image: "image",
  modal: "modal",
  page: "page",
  root: "page",
  section: "section",
  shape: "shape",
  table: "table",
  text: "text",
  title: "title",
  heading: "title",
  video: "video",
};

export const normalizeComponentType = (name?: string): EditorComponentType => {
  const normalizedName = (name || "").trim().toLowerCase();

  return TYPE_ALIASES[normalizedName] || "unknown";
};

export const getNodeDisplayName = (node?: CraftNodeLike | null) => {
  if (!node) return "Unknown";

  return (
    node.data?.custom?.displayName ||
    node.data?.displayName ||
    node.data?.name ||
    (typeof node.data?.type === "object" &&
    node.data?.type !== null &&
    "resolvedName" in node.data.type
      ? String(node.data.type.resolvedName)
      : undefined) ||
    "Unknown"
  );
};

export const getEditorComponentMeta = (
  nodeId: string,
  node?: CraftNodeLike | null,
  isDeletable = true,
): EditorComponentMeta => {
  const displayName = getNodeDisplayName(node);
  const type = normalizeComponentType(displayName || node?.data?.name);
  const isGroup =
    type === "group" ||
    node?.data?.props?.isGroup === true ||
    node?.data?.displayName === "Group";

  return {
    nodeId,
    type: isGroup ? "group" : type,
    displayName: isGroup ? "Group" : displayName,
    isSection: type === "section",
    isContainer: type === "container",
    isGroup,
    isDeletable,
    hasSettings: Boolean(node?.data?.related?.settings),
  };
};
