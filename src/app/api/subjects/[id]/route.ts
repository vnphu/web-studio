import { NextResponse } from "next/server";
import { deleteSubject, getSubject, saveSubject } from "@/lib/store";
import { SubjectSchema } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const subject = await getSubject(id);
  if (!subject)
    return NextResponse.json({ error: "Không tìm thấy hồ sơ." }, { status: 404 });
  return NextResponse.json(subject);
}

export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  const existing = await getSubject(id);
  if (!existing)
    return NextResponse.json({ error: "Không tìm thấy hồ sơ." }, { status: 404 });

  const body = await req.json();
  const parsed = SubjectSchema.safeParse({
    ...existing,
    ...body,
    id: existing.id,
    createdAt: existing.createdAt,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ." },
      { status: 400 },
    );
  }

  return NextResponse.json(await saveSubject(parsed.data));
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  await deleteSubject(id);
  return NextResponse.json({ ok: true });
}
