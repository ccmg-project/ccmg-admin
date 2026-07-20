import type { RefObject } from "react";

const TOOLBAR_GAP = 8;
const TOOLBAR_SAFE_PADDING = 6;
const WORKSPACE_SELECTOR = ".craftjs-renderer";

export const getBoundingBox = (targets: (HTMLElement | SVGElement)[]) => {
  if (targets.length === 0) return null;

  const rects = targets.map((target) => target.getBoundingClientRect());
  const top = Math.min(...rects.map((rect) => rect.top));
  const left = Math.min(...rects.map((rect) => rect.left));
  const right = Math.max(...rects.map((rect) => rect.right));
  const bottom = Math.max(...rects.map((rect) => rect.bottom));

  return {
    top,
    left,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
  };
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const getWorkspaceRect = () =>
  document.querySelector(WORKSPACE_SELECTOR)?.getBoundingClientRect() || null;

type OverlayRef = RefObject<HTMLElement | null>;

export const updateLabelPosition = (
  targets: (HTMLElement | SVGElement)[],
  labelRef: OverlayRef,
) => {
  if (!labelRef.current || targets.length === 0) return;

  const rect = getBoundingBox(targets);
  const parentRect = getWorkspaceRect();

  if (!rect || !parentRect) return;

  const top = rect.top - parentRect.top;
  const labelWidth = labelRef.current.offsetWidth || 80;
  const labelHeight = labelRef.current.offsetHeight || 24;
  const left = clamp(
    rect.left - parentRect.left,
    TOOLBAR_SAFE_PADDING,
    Math.max(TOOLBAR_SAFE_PADDING, parentRect.width - labelWidth),
  );
  const labelTop = clamp(
    top < 25 ? top : top - labelHeight,
    TOOLBAR_SAFE_PADDING,
    Math.max(TOOLBAR_SAFE_PADDING, parentRect.height - labelHeight),
  );

  labelRef.current.style.transform = `translate(${left}px, ${labelTop}px)`;
};

export const updateToolbarPosition = (
  targets: (HTMLElement | SVGElement)[],
  toolbarRef: OverlayRef,
) => {
  if (!toolbarRef.current || targets.length === 0) return;

  const rect = getBoundingBox(targets);
  const parentRect = getWorkspaceRect();

  if (!rect || !parentRect) return;

  const toolbarWidth = toolbarRef.current.offsetWidth || 120;
  const toolbarHeight = toolbarRef.current.offsetHeight || 40;
  const isVerticalToolbar = toolbarRef.current.classList.contains(
    "editor-quick-toolbar--vertical",
  );
  const isCompactTarget = rect.width < 96 || rect.height < 36;

  let left = rect.right - parentRect.left;
  let top = rect.bottom - parentRect.top + TOOLBAR_GAP;

  if (isVerticalToolbar) {
    left = rect.left - parentRect.left - TOOLBAR_GAP;
    top = rect.top - parentRect.top + rect.height / 2 - toolbarHeight / 2;
  } else if (isCompactTarget) {
    left = rect.left - parentRect.left + Math.min(rect.width, toolbarWidth);
  }

  if (!isVerticalToolbar && top + toolbarHeight > parentRect.height) {
    top = rect.top - parentRect.top - toolbarHeight - TOOLBAR_GAP;
  }

  left = isVerticalToolbar
    ? clamp(
        left,
        TOOLBAR_SAFE_PADDING,
        Math.max(TOOLBAR_SAFE_PADDING, parentRect.width - toolbarWidth),
      )
    : clamp(
        left,
        toolbarWidth + TOOLBAR_SAFE_PADDING,
        parentRect.width - TOOLBAR_SAFE_PADDING,
      );
  top = clamp(top, TOOLBAR_SAFE_PADDING, parentRect.height - toolbarHeight);

  toolbarRef.current.style.transform = isVerticalToolbar
    ? `translate(${left}px, ${top}px)`
    : `translate(${left}px, ${top}px) translateX(-100%)`;
  toolbarRef.current.style.display = "flex";
};
