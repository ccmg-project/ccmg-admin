/**
 * Chuẩn hóa khoảng trắng: Xóa khoảng trắng thừa ở hai đầu và thay thế chuỗi khoảng trắng liên tiếp bằng 1 khoảng trắng duy nhất.
 * Giúp dữ liệu hiển thị gọn gàng và đồng nhất trên UI.
 */
export const normalizeSpaces = (str?: string | null): string => {
    return (str || '').replace(/\s+/g, ' ').trim();
};

/**
 * Viết hoa chữ cái đầu tiên của chuỗi, hỗ trợ tiếng Việt có dấu.
 * Thường dùng để chuẩn hóa nội dung hiển thị hoặc định dạng chữ cái của đáp án (VD: "Câu hỏi" thay vì "câu hỏi").
 */
export const capitalizeFirstCharacter = (value?: string | null): string => {
    const text = value == null ? '' : String(value);
    if (!text) return '';

    const chars = Array.from(text);
    const [firstChar, ...restChars] = chars;
    return `${firstChar.toLocaleUpperCase('vi-VN')}${restChars.join('')}`;
};

/**
 * Chuẩn hóa nội dung text cơ bản của một câu hỏi:
 * - Đưa về chuẩn Unicode NFC để tránh lỗi so sánh tiếng Việt do gõ sai chuẩn.
 * - Loại bỏ các ký tự escape bị dính vào do dữ liệu rác (như \n, \t, \r).
 * - Bỏ dấu * (thường dùng để đánh dấu đáp án đúng trong đề thô).
 * - Bỏ các ký tự ẩn (zero-width spaces) có thể gây lỗi hiển thị hoặc lỗi so sánh.
 */
export const normalizeQuestionContent = (value?: string | null): string => {
    const raw = value == null ? '' : String(value);
    const normalizedUnicode = raw.normalize('NFC');
    return normalizeSpaces(
        normalizedUnicode
            .replace(/\\[nrt]/gi, ' ')
            .replace(/\*/g, ' ')
            .replace(/[\u200B-\u200D\u2060\uFEFF]/g, ' ')
    );
};

/**
 * Chuẩn hóa nội dung có nhiều dòng (Multiline Text) như định nghĩa từ điển.
 * - Thống nhất ký tự xuống dòng về `\n`.
 * - Bỏ các khoảng trắng thừa ở cuối mỗi dòng.
 */
export const normalizeMultilineContent = (value?: string | null): string => {
    const raw = value == null ? '' : String(value);
    const normalizedUnicode = raw.normalize('NFC');

    return normalizedUnicode
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
        .split('\n')
        .map((line) => line.replace(/[ \t]+$/g, ''))
        .join('\n')
        .trim();
};

/**
 * Chuẩn hóa chuỗi ở mức độ cao nhất dùng để so trùng lặp dữ liệu (Duplicate Check).
 * - Xóa sạch các dấu câu và ký tự đặc biệt.
 * - Chuyển toàn bộ về chữ thường.
 * - Gộp các khoảng trắng thừa.
 * Nhờ đó, "Câu hỏi 1!" và "câu hỏi 1" sẽ được hệ thống hiểu là giống nhau.
 */
export const normalizeTextForDuplicateCompare = (value?: string | null): string => {
    const normalized = normalizeQuestionContent(value);
    if (!normalized) return '';

    return normalized
        .toLowerCase()
        // \p{P} và \p{S} dùng để xóa toàn bộ ký tự Punctuation (dấu câu) và Symbol (ký hiệu).
        // Sử dụng new RegExp với chuỗi String để vượt qua bộ kiểm tra cú pháp Regex ES5 của TypeScript.
        .replace(new RegExp('[\\p{P}\\p{S}]+', 'gu'), ' ')
        .replace(/\s+/g, ' ')
        .trim();
};

/**
 * Alias cho logic chuẩn hóa text tìm kiếm, tái sử dụng cùng thuật toán so trùng để đảm bảo đồng nhất.
 */
export const normalizeTextForSearchCompare = (value?: string | null): string => {
    return normalizeTextForDuplicateCompare(value);
};

/**
 * Hàm hỗ trợ kiểm tra xem nội dung của câu hỏi có chứa từ khóa (keyword) người dùng nhập hay không.
 */
export const matchesQuestionContentByKeyword = (content?: string | null, keyword?: string | null): boolean => {
    const normalizedKeyword = normalizeTextForSearchCompare(keyword);
    if (!normalizedKeyword) return true;

    const normalizedContent = normalizeTextForSearchCompare(content);
    if (!normalizedContent) return false;

    return normalizedContent.includes(normalizedKeyword);
};

/**
 * Chuẩn hóa nội dung của một đáp án (A, B, C, D) bằng cách loại bỏ các tiền tố thừa thãi.
 * VD: "A. Hà Nội" -> "Hà Nội."
 * Luôn đảm bảo đáp án kết thúc bằng một dấu câu hợp lệ.
 */
export const normalizeOptionText = (value?: string | null, expectedKey: string = ''): string => {
    const normalized = normalizeQuestionContent(value);
    if (!normalized) return '';

    // Đảm bảo đáp án kết thúc bằng dấu chấm và viết hoa chữ cái đầu
    const ensureOptionEndingPeriod = (text: string): string => {
        const normalizedText = normalizeQuestionContent(text);
        if (!normalizedText) return '';

        if (/[.!?…]$/.test(normalizedText)) return capitalizeFirstCharacter(normalizedText);

        if (/[)\]"'»”]$/.test(normalizedText)) {
            const body = normalizedText.slice(0, -1).trimEnd();
            if (/[.!?…]$/.test(body)) return capitalizeFirstCharacter(normalizedText);
        }

        return capitalizeFirstCharacter(`${normalizedText}.`);
    };

    const key = String(expectedKey || '').trim().toUpperCase();
    if (key) {
        // Regex bóc tách đúng cái key được chỉ định (VD: nếu key là B, sẽ bỏ qua "B. ", "B) ")
        const keyRegex = new RegExp(`^\\(?\\s*${key}\\s*\\)?\\s*[.:)\\-\\u2013\\u2014]\\s*`, 'i');
        return ensureOptionEndingPeriod(normalized.replace(keyRegex, ''));
    }

    // Nếu không có key cụ thể, bóc tách bất kỳ tiền tố A-Z nào ở đầu câu
    return ensureOptionEndingPeriod(
        normalized.replace(/^\(?\s*[A-Z]\s*\)?\s*[.:)\-\u2013\u2014]\s*/i, '')
    );
};

/**
 * Interface mô tả một Option truyền vào từ API hoặc Form
 */
export interface RawOption {
    key?: string;
    label?: string;
    text?: string;
    isCorrect?: boolean | string | number;
}

/**
 * Cấu trúc Option trả về sau khi chuẩn hóa
 */
export interface NormalizedOption {
    key: string;
    text: string;
    isCorrect: boolean;
}

type QuestionTranslationLookup = Record<string, { content?: string } | undefined>;

type DuplicateQuestionSource = {
    content?: string;
    translations?: QuestionTranslationLookup;
};

type SearchableQuestion = DuplicateQuestionSource & {
    id?: string | number;
};

/**
 * Chuẩn hóa toàn bộ mảng đáp án để phục vụ so sánh câu hỏi trùng lặp.
 * Tự động loại bỏ mảng rỗng, chuẩn hóa từng đáp án và sắp xếp lại theo Key/Text
 * để thứ tự không làm ảnh hưởng đến thuật toán so sánh.
 */
export const normalizeOptionsForDuplicate = (options: (RawOption | string)[]): NormalizedOption[] => {
    if (!Array.isArray(options)) return [];

    return options
        .map((option, index) => {
            const isStringOption = typeof option === 'string';
            
            // Gán key tạm thời nếu không có (A, B, C, D tương ứng index 0, 1, 2, 3)
            const optionKey = isStringOption
                ? String.fromCharCode(65 + index)
                : ((option as RawOption)?.key || (option as RawOption)?.label || String.fromCharCode(65 + index));
            
            const rawText = isStringOption ? (option as string) : (option as RawOption)?.text;
            const normalizedText = normalizeOptionText(rawText, optionKey);
            const text = normalizeTextForDuplicateCompare(normalizedText);
            
            if (!text) return null;

            return {
                key: String(optionKey || '').trim().toUpperCase(),
                text,
                isCorrect: isStringOption ? false : Boolean((option as RawOption)?.isCorrect),
            } as NormalizedOption;
        })
        .filter((opt): opt is NormalizedOption => opt !== null)
        .sort((a, b) => {
            const keyCompare = a.key.localeCompare(b.key, 'vi');
            if (keyCompare !== 0) return keyCompare;

            const textCompare = a.text.localeCompare(b.text, 'vi');
            if (textCompare !== 0) return textCompare;

            return Number(b.isCorrect) - Number(a.isCorrect);
        });
};

/**
 * Lấy ra Text đã chuẩn hóa để làm Key so sánh cho một câu hỏi cụ thể.
 * Hỗ trợ nhận cả string thô lẫn một Question Object.
 */
export const buildQuestionDuplicateKey = (
    source: string | DuplicateQuestionSource | null,
    optionsArg?: unknown
): string => {
    void optionsArg; // Tương thích ngược với lời gọi cũ
    const isSourceObject = source && typeof source === 'object' && !Array.isArray(source);
    
    let contentValue = '';
    if (isSourceObject) {
        const obj = source as DuplicateQuestionSource;
        contentValue = obj.translations?.vi?.content || obj.content || '';
    } else {
        contentValue = source as string || '';
    }

    const normalizedContent = normalizeTextForDuplicateCompare(contentValue);
    return normalizedContent || '';
};

/**
 * Chuẩn hóa chuỗi bằng cách lược bỏ toàn bộ dấu Tiếng Việt (chuyển chữ có dấu thành không dấu).
 * Phục vụ tìm kiếm không dấu (VD: Gõ "tieng viet" vẫn ra "Tiếng Việt").
 */
export const toSearchableString = (str?: string | null): string => {
    return (str || '').toLowerCase()
        .normalize('NFD') // Tách các ký tự dấu ra khỏi chữ cái
        .replace(/[\u0300-\u036f]/g, '') // Xóa các ký tự dấu
        .replace(/đ/g, 'd').replace(/Đ/g, 'D') // Xử lý trường hợp chữ Đ đặc biệt của tiếng Việt
        .replace(/\s+/g, ' ')
        .trim();
};

/**
 * Lọc danh sách câu hỏi dựa trên một từ khóa tìm kiếm (Term).
 * Thuật toán này hỗ trợ cả việc tìm kiếm theo:
 * 1. Mã câu hỏi (ID).
 * 2. Nội dung có dấu chuẩn xác (Exact match).
 * 3. Nội dung không dấu (Unaccented match).
 */
export const filterQuestionsByTerm = <TQuestion extends SearchableQuestion>(
    questions: TQuestion[],
    term?: string | null
): TQuestion[] => {
    if (!term || !term.trim()) return questions;

    const rawTerm = normalizeTextForSearchCompare(term);
    const normalizedTerm = toSearchableString(rawTerm);

    return questions.filter((item) => {
        if (item.id && String(item.id).toLowerCase().includes(rawTerm)) return true;

        const rawContent = item.translations?.vi?.content || item.content || '';
        const content = normalizeTextForSearchCompare(rawContent);

        // Nếu chuỗi người dùng nhập và chuỗi không dấu của họ là giống nhau -> tức là họ gõ không dấu.
        // Thì ta tìm kiếm trên phiên bản không dấu của nội dung.
        if (rawTerm === normalizedTerm) {
            const contentNormalized = toSearchableString(content);
            if (contentNormalized.includes(normalizedTerm)) return true;
        }

        // Luôn fallback tìm kiếm theo bản gốc có dấu
        return content.includes(rawTerm);
    });
};
