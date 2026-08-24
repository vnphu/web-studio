import Link from "next/link";
import { Empty } from "@/components/ui";
import { RECIPES } from "@/lib/recipes";
import { listSubjects } from "@/lib/store";
import { StartForm } from "./StartForm";

export const dynamic = "force-dynamic";

export default async function StartPage() {
  const subjects = await listSubjects();

  const recipes = RECIPES.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    kinds: r.kinds,
    targetSeconds: r.targetSeconds,
    hooks: r.hooks.map((h) => ({ id: h.id, label: h.label, note: h.note })),
  }));

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-extrabold tracking-tight">Tạo bản dựng</h1>
      <p className="mb-7 mt-1 text-sm text-[var(--color-muted)]">
        Chọn hồ sơ, chọn công thức, chọn cách mở đầu. Hệ thống dựng storyboard
        nháp ngay — chưa tốn gì cả.
      </p>

      {subjects.length === 0 ? (
        <Empty
          title="Chưa có hồ sơ nào"
          body="Công thức cần dữ liệu để áp vào. Tạo một hồ sơ trước — khoa, trường, doanh nghiệp hoặc sản phẩm bạn muốn giới thiệu."
          action={
            <Link
              href="/ho-so"
              className="rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-black"
            >
              Tạo hồ sơ
            </Link>
          }
        />
      ) : (
        <StartForm
          subjects={subjects.map((s) => ({
            id: s.id,
            name: s.name,
            parentName: s.parentName,
            kind: s.kind,
            mediaCount: s.media.length,
          }))}
          recipes={recipes}
        />
      )}
    </div>
  );
}
