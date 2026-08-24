import { NextResponse } from "next/server";
import { getSubject, newId, nowIso, saveSubject } from "@/lib/store";
import { SubjectSchema } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Nhân bản hồ sơ cho tập kế tiếp.
 *
 * Chuỗi một trăm ngày nghĩa là một trăm hồ sơ. Nếu mỗi tập phải nhập lại tên
 * chuỗi, tổng số ngày, bộ nhận diện, giọng đọc và kho ảnh thì đến ngày thứ mười
 * là bỏ cuộc.
 *
 * Nên route này giữ lại mọi thứ KHÔNG đổi giữa các tập, tăng số ngày lên một,
 * và xoá sạch phần nội dung của riêng hôm qua — đúng những ô cần điền mới.
 */
export async function POST(_req: Request, { params }: Ctx) {
  const { id } = await params;

  const prev = await getSubject(id);
  if (!prev)
    return NextResponse.json({ error: "Không tìm thấy hồ sơ." }, { status: 404 });

  if (prev.kind !== "series")
    return NextResponse.json(
      { error: "Chỉ hồ sơ loại chuỗi tập mới có tập kế tiếp." },
      { status: 400 },
    );

  const day = prev.series.day + 1;

  const next = SubjectSchema.parse({
    ...prev,
    id: newId("sj"),
    name: `${prev.series.title || prev.name} — ngày ${day}`,
    series: {
      ...prev.series,
      day,
      // Nội dung của riêng hôm qua phải xoá, nếu không sẽ lặng lẽ đi vào tập mới.
      topic: prev.series.tomorrow || "",
      actions: [],
      lesson: "",
      tomorrow: "",
      metric: "",
    },
    // Ảnh giữ lại: kho dùng chung cả chuỗi, mỗi tập bổ sung thêm.
    createdAt: nowIso(),
    updatedAt: nowIso(),
  });

  return NextResponse.json(await saveSubject(next));
}
