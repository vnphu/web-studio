import Link from "next/link";
import { Badge, Card } from "@/components/ui";
import { listSubjects } from "@/lib/store";
import { SUBJECT_KIND_LABEL } from "@/lib/types";
import { NewSubjectButtons } from "./NewSubjectButtons";

export const dynamic = "force-dynamic";

export default async function SubjectsPage() {
  const subjects = await listSubjects();

  return (
    <div>
      <div className="mb-7 flex items-end justify-between gap-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Hồ sơ</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--color-muted)]">
            Dữ liệu về từng khoa, trường, doanh nghiệp hay sản phẩm. Kho hồ sơ
            càng dày thì video ra càng nhanh — và đây là thứ đối thủ khó sao
            chép nhất.
          </p>
        </div>
        <NewSubjectButtons />
      </div>

      {subjects.length === 0 ? (
        <Card className="p-12 text-center">
          <h3 className="text-lg font-bold">Chưa có hồ sơ nào</h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--color-muted)]">
            Tạo hồ sơ trống để nhập tay, hoặc nạp hồ sơ mẫu Khoa Cơ khí để xem
            hệ thống chạy trọn vòng ngay lập tức.
          </p>
          <div className="mt-6 flex justify-center">
            <NewSubjectButtons />
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {subjects.map((s) => (
            <Link key={s.id} href={`/ho-so/${s.id}`}>
              <Card className="h-full p-5 transition hover:border-[var(--color-brand)]">
                <div className="mb-2 flex items-start justify-between gap-3">
                  <h2 className="text-[15px] font-bold leading-snug">
                    {s.name}
                  </h2>
                  <Badge>{SUBJECT_KIND_LABEL[s.kind]}</Badge>
                </div>
                {s.parentName ? (
                  <p className="text-xs text-[var(--color-muted)]">
                    {s.parentName}
                  </p>
                ) : null}
                {s.tagline ? (
                  <p className="mt-3 text-[13px] italic leading-relaxed text-[var(--color-muted)]">
                    “{s.tagline}”
                  </p>
                ) : null}
                <div className="mt-4 flex flex-wrap gap-1.5">
                  <Badge tone={s.media.length > 0 ? "good" : "warn"}>
                    {s.media.length} ảnh
                  </Badge>
                  <Badge tone={s.stats.length > 0 ? "good" : "neutral"}>
                    {s.stats.length > 0
                      ? `${s.stats.length} số liệu`
                      : "chưa có số liệu"}
                  </Badge>
                  {s.partners.length > 0 ? (
                    <Badge tone="info">{s.partners.length} doanh nghiệp</Badge>
                  ) : null}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
