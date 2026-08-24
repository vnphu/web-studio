/**
 * Bộ khuôn mẫu tối giản cho công thức dạng dữ liệu.
 *
 * Vì sao tự viết thay vì dùng thư viện: công thức sẽ do Claude sinh ra và do
 * người dùng sửa trong trình duyệt. Một cú pháp càng nhỏ càng khó viết sai —
 * ở đây chỉ có ba thứ: chèn giá trị, lặp qua danh sách, và điều kiện có/không.
 * Không biểu thức, không logic, không thể chạy mã.
 */

export type Scope = Record<string, unknown>;

/** Lấy giá trị theo đường dẫn "a.b.c", trả về chuỗi rỗng nếu không có. */
export function resolvePath(scope: Scope, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (acc, key) =>
        acc && typeof acc === "object"
          ? (acc as Record<string, unknown>)[key]
          : undefined,
      scope,
    );
}

function toText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "object") return "";
  return String(v);
}

/**
 * Chèn giá trị: "Khoa {{name}}" → "Khoa Cơ khí".
 *
 * Ba bộ lọc để tránh phải viết logic trong khuôn mẫu:
 *   {{name|lower}}    chữ thường
 *   {{name|upper}}    CHỮ HOA
 *   {{list|first:3}}  ba phần tử đầu, nối bằng dấu phẩy
 */
export function render(template: string, scope: Scope): string {
  return template
    .replace(/\{\{\s*([^}|]+?)\s*(?:\|\s*([^}]+?)\s*)?\}\}/g, (_m, path, filter) => {
      const raw = resolvePath(scope, String(path).trim());
      let value = raw;

      if (filter) {
        const [name, arg] = String(filter).split(":");
        if (name === "first" && Array.isArray(raw)) {
          value = raw.slice(0, Number(arg) || 3);
        } else if (name === "lower") {
          value = toText(raw).toLowerCase();
        } else if (name === "upper") {
          value = toText(raw).toUpperCase();
        }
      }

      return toText(value);
    })
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Điều kiện: một nhịp chỉ xuất hiện khi trường dữ liệu có nội dung.
 *
 * Đây là cơ chế khiến công thức không bao giờ sinh ra cảnh rỗng — và cũng là
 * cơ chế khiến cảnh số liệu tự biến mất khi hồ sơ chưa có số liệu, thay vì
 * hiện một khung trống hoặc bịa ra con số.
 */
export function passes(scope: Scope, when?: string): boolean {
  if (!when) return true;

  const negate = when.startsWith("!");
  const path = negate ? when.slice(1) : when;
  const v = resolvePath(scope, path.trim());

  const has =
    Array.isArray(v)
      ? v.length > 0
      : typeof v === "string"
        ? v.trim() !== ""
        : typeof v === "number"
          ? true
          : Boolean(v);

  return negate ? !has : has;
}

/** Danh sách để lặp. Không phải mảng thì coi như rỗng. */
export function listAt(scope: Scope, path?: string): unknown[] {
  if (!path) return [];
  const v = resolvePath(scope, path.trim());
  return Array.isArray(v) ? v : [];
}
