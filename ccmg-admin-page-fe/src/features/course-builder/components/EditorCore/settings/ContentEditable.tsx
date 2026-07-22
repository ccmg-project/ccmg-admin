import { useEditor } from "@craftjs/core";
import {
  useCallback,
  useState,
  useRef,
  useEffect,
  type MouseEvent,
} from "react";
import ContentEditable, {
  type ContentEditableEvent,
} from "react-contenteditable";

type ContentEditableProps = {
  connect?: (element: HTMLElement) => HTMLElement | void;
  drag?: unknown;
  tagName: string;
  html: string;
  className?: string;
  style?: React.CSSProperties;
  id?: string;
  onChange: (value: string) => void;
  // Event handlers from useActionHandler
  onClick?: (e: MouseEvent<HTMLElement>) => void;
  onMouseEnter?: (e: MouseEvent<HTMLElement>) => void;
  onDoubleClick?: (e: MouseEvent<HTMLElement>) => void;
  onMouseLeave?: (e: MouseEvent<HTMLElement>) => void;
};

const ContentEditableComponent = ({
  connect,
  drag: _drag,
  tagName,
  html,
  style,
  className,
  id,
  onChange,
  onClick,
  onMouseEnter,
  onMouseLeave,
  onDoubleClick: onDoubleClickAction,
}: ContentEditableProps) => {
  const [editable, setEditable] = useState(false);
  const contentRef = useRef<HTMLElement>(null);
  const horizontalLockFrameRef = useRef<number | null>(null);

  const { enabled } = useEditor((state) => ({
    enabled: state.options.enabled,
  }));

  const clampEditorHorizontalScroll = useCallback(() => {
    const contentElement = contentRef.current;
    const viewport = contentElement?.closest("#editor-mobile-viewport");
    const artboard = contentElement?.closest("#craft-artboard");
    const scrollContainers = new Set<Element>([
      viewport,
      artboard,
      artboard?.parentElement,
      document.documentElement,
      document.body,
      document.scrollingElement,
    ].filter(Boolean) as Element[]);

    let parent = contentElement?.parentElement || null;
    while (parent) {
      scrollContainers.add(parent);
      parent = parent.parentElement;
    }

    viewport?.querySelectorAll<HTMLElement>("*").forEach((element) => {
      scrollContainers.add(element);
    });

    scrollContainers.forEach((element) => {
      if (element.scrollLeft !== 0) {
        element.scrollLeft = 0;
      }
    });

    window.dispatchEvent(new Event("editor-mobile-viewport-scroll"));
  }, []);

  const scheduleEditorHorizontalClamp = useCallback(() => {
    clampEditorHorizontalScroll();

    if (horizontalLockFrameRef.current !== null) {
      cancelAnimationFrame(horizontalLockFrameRef.current);
    }

    horizontalLockFrameRef.current = requestAnimationFrame(() => {
      clampEditorHorizontalScroll();

      horizontalLockFrameRef.current = requestAnimationFrame(() => {
        clampEditorHorizontalScroll();
        horizontalLockFrameRef.current = null;
      });
    });
  }, [clampEditorHorizontalScroll]);

  // Auto-focus when entering edit mode
  useEffect(() => {
    if (editable && contentRef.current) {
      contentRef.current.focus({ preventScroll: true });
      scheduleEditorHorizontalClamp();

      // Place cursor at the end
      const range = document.createRange();
      const selection = window.getSelection();
      if (contentRef.current.childNodes.length > 0) {
        range.selectNodeContents(contentRef.current);
        range.collapse(false);
        selection?.removeAllRanges();
        selection?.addRange(range);
        scheduleEditorHorizontalClamp();
      }
    }
  }, [editable, scheduleEditorHorizontalClamp]);

  useEffect(() => {
    return () => {
      if (horizontalLockFrameRef.current !== null) {
        cancelAnimationFrame(horizontalLockFrameRef.current);
      }
    };
  }, []);

  const handleDoubleClick = (e: MouseEvent<HTMLElement>) => {
    // In edit mode: allow entering edit state
    if (enabled) {
      e.stopPropagation();
      setEditable(true);
    }
    // In preview mode: execute action handler if provided
    else if (onDoubleClickAction) {
      onDoubleClickAction(e);
    }
  };

  const handleBlur = () => {
    setEditable(false);
  };

  const handleChange = (evt: ContentEditableEvent) => {
    const value = evt.target.value;

    if (value === "<br>" || value === "<br/>" || value === "&nbsp;") {
      onChange("");
    } else {
      onChange(value);
    }

    scheduleEditorHorizontalClamp();
  };

  const handleMouseDown = (e: MouseEvent<HTMLElement>) => {
    if (enabled) {
      e.stopPropagation();
      if (!editable && onClick) {
        onClick(e);
      }
    }
  };
  return (
    <ContentEditable
      innerRef={(ref: HTMLElement | null) => {
        contentRef.current = ref;
        if (ref && connect) {
          connect(ref);
        }
      }}
      tagName={tagName}
      disabled={!editable}
      onChange={handleChange}
      onKeyDown={scheduleEditorHorizontalClamp}
      onInput={scheduleEditorHorizontalClamp}
      onMouseDown={handleMouseDown}
      onDoubleClick={handleDoubleClick}
      onBlur={handleBlur}
      onClick={(e: MouseEvent<HTMLElement>) => {
        if (enabled && !editable && onClick) {
          onClick(e);
          return;
        }

        if (enabled && editable) {
          e.stopPropagation();
          return;
        }

        // Only execute action handlers in preview mode
        if (!enabled && onClick) {
          onClick(e);
        }
      }}
      onMouseEnter={(e: MouseEvent<HTMLElement>) => {
        // Only execute action handlers in preview mode
        if (!enabled && onMouseEnter) {
          onMouseEnter(e);
        }
      }}
      onMouseLeave={(e: MouseEvent<HTMLElement>) => {
        // Only execute action handlers in preview mode
        if (!enabled && onMouseLeave) {
          onMouseLeave(e);
        }
      }}
      id={id || undefined}
      className={`
        editor-content-editable
        ${className || ""} 
        transition-colors box-border
        ${
          enabled
            ? editable
              ? "cursor-text outline-none !border-dashed !border-blue-500" // khi đang gõ text
              : "cursor-move hover:border-blue-500" // khi hover
            : "cursor-pointer"
        }
      `}
      style={{
        display: "flex",
        minWidth: 0,
        minHeight: "1em",
        maxWidth: "100%",
        boxSizing: "border-box",
        overflow: "hidden",
        overflowWrap: "anywhere",
        wordBreak: "break-word",
        whiteSpace: "pre-wrap",
        // position: "absolute",
        ...style,
      }}
      html={html}
    />
  );
};

export default ContentEditableComponent;
