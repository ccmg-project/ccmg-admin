// Section thông tin cho câu hỏi tự luận
import React from 'react';
import PropTypes from 'prop-types';
import { Controller } from 'react-hook-form';

const EssaySection = ({ control, errors, isSaving, onClearGroupError }) => {
    return (
        <div className="essay-section">
            <div className="essay-grid">
                <div className="essay-card">
                    {/* Thể loại câu hỏi */}
                    <div className="mb-4">
                        <label className="form-label text-muted" htmlFor="essay-group-input">
                            Thể loại câu hỏi
                        </label>
                        <Controller
                            name="category"
                            control={control}
                            rules={{ required: 'Vui lòng nhập thể loại câu hỏi.' }}
                            render={({ field }) => (
                                <input
                                    {...field}
                                    id="essay-group-input"
                                    type="text"
                                    className={`form-control essay-group-input ${errors.category ? 'is-invalid' : ''}`}
                                    placeholder="Ví dụ: Kỹ năng mềm, An toàn, Tổng quan..."
                                    maxLength={200}
                                    disabled={isSaving}
                                    onChange={(event) => {
                                        field.onChange(event.target.value);
                                        onClearGroupError();
                                    }}
                                />
                            )}
                        />
                        {errors.category && <div className="invalid-feedback d-block">{errors.category.message}</div>}
                        <small className="text-muted d-block mt-1">
                            Dùng để phân nhóm câu hỏi theo chủ đề hoặc chương trình đào tạo.
                        </small>
                    </div>

                    {/* Trạng thái kiểm duyệt */}
                    <div className="mb-4">
                        <label className="form-label text-muted">
                            Đã duyệt nội dung
                        </label>
                        <Controller
                            name="isVerified"
                            control={control}
                            render={({ field }) => (
                                <div className="form-check form-switch">
                                    <input
                                        type="checkbox"
                                        className="form-check-input"
                                        id="essay-verified-switch"
                                        checked={field.value || false}
                                        onChange={(e) => field.onChange(e.target.checked)}
                                        disabled={isSaving}
                                    />
                                    <label className="form-check-label" htmlFor="essay-verified-switch">
                                        {field.value ? 'Đã duyệt' : 'Chưa duyệt'}
                                    </label>
                                </div>
                            )}
                        />
                        <small className="text-muted d-block mt-1">
                            Đánh dấu câu hỏi đã được kiểm tra và phê duyệt nội dung.
                        </small>
                    </div>
                </div>
            </div>
        </div>
    );
};

EssaySection.propTypes = {
    control: PropTypes.object.isRequired,
    errors: PropTypes.object,
    isSaving: PropTypes.bool,
    onClearGroupError: PropTypes.func,
};

export default EssaySection;
