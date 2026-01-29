// Mapping giữa category và courseId - lấy từ biến môi trường
export const getCourseIdForCategory = (category) => {
    const courseIdCoSo = process.env.REACT_APP_COURSE_ID_CO_SO;
    const courseIdChuyenMon = process.env.REACT_APP_COURSE_ID_CHUYEN_MON;

    if (!courseIdCoSo || !courseIdChuyenMon) {
        throw new Error('Course IDs chưa được cấu hình trong biến môi trường.');
    }

    if (category === 'co-so') {
        return courseIdCoSo;
    }

    if (category === 'chuyen-mon') {
        return courseIdChuyenMon;
    }

    throw new Error(`Vui lòng chọn lĩnh vực câu hỏi (Cơ sở hoặc Chuyên môn).`);
};

export default {
    getCourseIdForCategory,
};
