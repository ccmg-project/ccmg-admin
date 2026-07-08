export const parseUnit = (
  value: string | number,
  defaultUnit: string = "px"
) => {
  if (typeof value === "number") return { value: value, unit: defaultUnit };
  const match = String(value).match(/^(-?\d*\.?\d+)(.*)$/);

  if (!match) {
    return { value: 0, unit: defaultUnit };
  }

  return {
    value: parseFloat(match[1]), 
    unit: match[2] || defaultUnit,
  };
};

export const parseText = (text: string, data: any): string => {
  console.log(data);
  if (!text || typeof text !== "string") return text || "";
  if (!data) return text;

  // Regex tìm chuỗi nằm trong {{ }}
  return text.replace(/\{\{(.*?)\}\}/g, (match, key) => {
    const path = key.trim(); // VD: "user.phone"
    
    // Hàm lấy giá trị từ object lồng nhau (VD: data["user"]["phone"])
    const value = path.split('.').reduce((obj: any, k: string) => {
      return (obj || {})[k];
    }, data);

    // Nếu tìm thấy giá trị thì trả về, không thì giữ nguyên {{...}}
    return value !== undefined && value !== null ? String(value) : match;
  });
};
