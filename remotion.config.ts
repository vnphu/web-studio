import path from "node:path";
import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
// Ảnh nguồn thường lớn (>2500px) để chuyển động camera không bị rỗ — cho Chromium thêm bộ nhớ.
Config.setChromiumDisableWebSecurity(false);

/**
 * Alias "@" trỏ về src/.
 *
 * Bắt buộc phải khai ở đây, KHÔNG chỉ trong src/lib/render.ts. Đường render qua
 * giao diện tự dựng webpack config riêng nên nó chạy được, nhưng `remotion
 * studio` và `remotion render` đọc chính file này — thiếu alias thì hai lệnh đó
 * chết ngay ở bước đóng gói, dù ứng dụng vẫn render bình thường.
 */
Config.overrideWebpackConfig((config) => ({
  ...config,
  resolve: {
    ...config.resolve,
    alias: {
      ...config.resolve?.alias,
      "@": path.join(process.cwd(), "src"),
    },
  },
}));
