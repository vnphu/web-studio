import { staticFile } from "remotion";

/**
 * Chuyển đường dẫn ảnh trong hồ sơ thành URL dùng được ở cả hai nơi.
 *
 * Hồ sơ lưu đường dẫn dạng "/media/abc.png". Trong trình duyệt (khung xem
 * trước) Next phục vụ thẳng từ thư mục public. Khi render, Remotion đóng gói
 * thư mục public vào bundle dưới một tiền tố riêng — nên đường dẫn thô sẽ
 * trượt, và staticFile() là thứ biết cách ghép tiền tố đó.
 *
 * Bỏ qua URL tuyệt đối (http/https/data) — những cái đó tự dùng được.
 */
export function mediaSrc(url: string): string {
  if (!url) return url;
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  return staticFile(url);
}
