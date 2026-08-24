import { NextResponse } from "next/server";
import { sampleSubject } from "@/lib/sample";
import { listSubjects, newId, nowIso, saveSubject } from "@/lib/store";
import { SubjectSchema, type SubjectKind } from "@/lib/types";

export async function GET() {
  return NextResponse.json(await listSubjects());
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    sample?: boolean;
    kind?: SubjectKind;
    name?: string;
    parentName?: string;
  };

  const id = newId("sj");

  if (body.sample) {
    return NextResponse.json(await saveSubject(sampleSubject(id)));
  }

  const subject = SubjectSchema.parse({
    id,
    kind: body.kind ?? "khoa",
    name: body.name?.trim() || "Hồ sơ chưa đặt tên",
    parentName: body.parentName ?? "",
    createdAt: nowIso(),
    updatedAt: nowIso(),
  });

  return NextResponse.json(await saveSubject(subject));
}
