import { createReadStream, promises as fs } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { OUTPUT_DIR } from "@/lib/store";

/** Phục vụ MP4 đã render từ thư mục renders/ (nằm ngoài public/). */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  const { file } = await params;

  // Tên file đến từ URL — chặn đường dẫn leo ra ngoài thư mục xuất bản.
  const safe = path.basename(file);
  if (safe !== file || !safe.endsWith(".mp4")) {
    return NextResponse.json({ error: "Tên file không hợp lệ." }, { status: 400 });
  }

  const full = path.join(OUTPUT_DIR, safe);
  const stat = await fs.stat(full).catch(() => null);
  if (!stat?.isFile()) {
    return NextResponse.json({ error: "Chưa có file này." }, { status: 404 });
  }

  const stream = Readable.toWeb(
    createReadStream(full),
  ) as unknown as ReadableStream;

  return new NextResponse(stream, {
    headers: {
      "content-type": "video/mp4",
      "content-length": String(stat.size),
      "cache-control": "no-store",
    },
  });
}
