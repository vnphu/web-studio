import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { getJob, OUTPUT_DIR, saveJob } from "./store";
import { totalFrames } from "./timing";
import type { Job, Subject } from "./types";

const COMPOSITION_ID = "VideoNgan";

/**
 * Bundle Remotion mất 20-60 giây lần đầu. Giữ lại trong bộ nhớ tiến trình để
 * các lần render sau bắt đầu ngay.
 */
let bundlePromise: Promise<string> | null = null;

function getBundle(): Promise<string> {
  if (!bundlePromise) {
    bundlePromise = bundle({
      entryPoint: path.join(process.cwd(), "src", "remotion", "index.ts"),
      // Ảnh nằm ở public/ của Next. Trỏ Remotion vào cùng thư mục để đường dẫn
      // dạng "/media/abc.jpg" hoạt động giống hệt trong trình duyệt và khi render.
      publicDir: path.join(process.cwd(), "public"),
      webpackOverride: (config) => ({
        ...config,
        resolve: {
          ...config.resolve,
          alias: {
            ...config.resolve?.alias,
            "@": path.join(process.cwd(), "src"),
          },
        },
      }),
      onProgress: () => undefined,
    }).catch((err) => {
      bundlePromise = null;
      throw err;
    });
  }
  return bundlePromise;
}

/**
 * Render ra MP4.
 *
 * Đây là bước duy nhất tốn tiền và tốn thời gian thật — cả ba cổng duyệt trước
 * nó chỉ tốn token chữ, sửa bao nhiêu lần cũng được. Chạy nền và ghi tiến độ
 * vào file job để giao diện hỏi lại được.
 */
export async function renderJob(jobId: string, subject: Subject): Promise<void> {
  const start = async (patch: Partial<Job["render"]>) => {
    const current = await getJob(jobId);
    if (!current) return;
    await saveJob({ ...current, render: { ...current.render, ...patch } });
  };

  try {
    const job = await getJob(jobId);
    if (!job?.storyboard) throw new Error("Bản dựng chưa có storyboard.");

    await start({
      status: "running",
      progress: 0,
      message: "Đang đóng gói dự án…",
      startedAt: new Date().toISOString(),
      outputUrl: "",
    });

    const serveUrl = await getBundle();
    const inputProps = { storyboard: job.storyboard, subject };

    await start({ progress: 0.02, message: "Đang chuẩn bị khung hình…" });

    const composition = await selectComposition({
      serveUrl,
      id: COMPOSITION_ID,
      inputProps,
    });

    const fileName = `${jobId}.mp4`;
    const outputLocation = path.join(OUTPUT_DIR, fileName);

    let lastWritten = 0;
    await renderMedia({
      composition: {
        ...composition,
        durationInFrames: totalFrames(job.storyboard),
        fps: job.storyboard.fps,
        width: job.storyboard.width,
        height: job.storyboard.height,
      },
      serveUrl,
      codec: "h264",
      outputLocation,
      inputProps,
      // Ảnh nguồn lớn (>2500px) ngốn bộ nhớ Chromium. Giới hạn số tab song song
      // để máy không bị nghẽn khi render nhiều video liên tiếp.
      concurrency: 2,
      jpegQuality: 92,
      onProgress: ({ progress }) => {
        // Ghi file mỗi 2% để không đập đĩa mỗi khung hình.
        if (progress - lastWritten >= 0.02) {
          lastWritten = progress;
          void start({
            progress,
            message: `Đang dựng… ${Math.round(progress * 100)}%`,
          });
        }
      },
    });

    await start({
      status: "done",
      progress: 1,
      message: "Hoàn tất.",
      outputUrl: `/api/xuat-ban/${fileName}`,
      finishedAt: new Date().toISOString(),
    });
  } catch (err) {
    await start({
      status: "error",
      message: err instanceof Error ? err.message : "Render thất bại.",
      finishedAt: new Date().toISOString(),
    });
  }
}
