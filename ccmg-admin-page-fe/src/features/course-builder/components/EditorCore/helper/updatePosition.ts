// Hàm tính toán khung bao chung cho 1 hoặc nhiều phần tử
export const getBoundingBox = (targets: (HTMLElement | SVGElement)[]) => {
  if (targets.length === 0) return null;

  // Lấy rect của tất cả các phần tử
  const rects = targets.map((t) => t.getBoundingClientRect());

  // Tìm các điểm cực trị (nhỏ nhất và lớn nhất)
  const top = Math.min(...rects.map((r) => r.top));
  const left = Math.min(...rects.map((r) => r.left));
  const right = Math.max(...rects.map((r) => r.right));
  const bottom = Math.max(...rects.map((r) => r.bottom));

  return {
    top,
    left,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
  };
};

// Cập nhật vị trí Label (Góc trên - trái)
export const updateLabelPosition = (
  targets: (HTMLElement | SVGElement)[],
  labelRef: any
) => {
  if (!labelRef.current || targets.length === 0) return;

  // Tính khung bao chung
  const rect = getBoundingBox(targets);
  if (!rect) return;

  const parent = document.querySelector(".craftjs-renderer");
  const parentRect = parent?.getBoundingClientRect();

  if (!parentRect) return;

  // Tính toán vị trí góc Trên-Trái (Top-Left)
  const top = rect.top - parentRect.top;
  const left = rect.left - parentRect.left;

  // Logic Flip: Đẩy label xuống dưới nếu nó bị che ở mép trên
  const labelTop = top < 25 ? top : top - 24;

  // Cập nhật CSS
  labelRef.current.style.transform = `translate(${left}px, ${labelTop}px)`;
};

// Cập nhật vị trí Toolbar (Góc dưới - phải)
export const updateToolbarPosition = (
  targets: (HTMLElement | SVGElement)[], // Nhận mảng targets
  toolbarRef: any
) => {
  if (!toolbarRef.current || targets.length === 0) return;

  // Tính khung bao chung
  const rect = getBoundingBox(targets);
  if (!rect) return;

  const parent = document.querySelector(".craftjs-renderer");
  const parentRect = parent?.getBoundingClientRect();

  if (!parentRect) return;

  // Tính toán Left: Căn theo mép phải của khung bao (rect.right)
  // rect.right - parentRect.left = Khoảng cách từ mép trái cha đến mép phải khung bao
  const left = rect.right - parentRect.left;

  // Tính toán Top: Căn theo đáy của khung bao (rect.bottom)
  const gap = 8;
  let top = rect.bottom - parentRect.top + gap;

  // Logic Flip: Nếu Toolbar bị tràn ra khỏi mép dưới màn hình -> Đẩy lên trên đầu
  const toolbarHeight = 40; // Chiều cao ước lượng
  const containerHeight = parentRect.height;

  // Nếu vị trí dự kiến + chiều cao toolbar > chiều cao cha
  if (top + toolbarHeight > containerHeight) {
    // Đẩy lên trên đầu (trừ đi chiều cao toolbar và gap)
    top = rect.top - parentRect.top - 40; 
  }

  toolbarRef.current.style.transform = `translate(${left}px, ${top}px) translateX(-100%)`;
  toolbarRef.current.style.display = "flex";
};