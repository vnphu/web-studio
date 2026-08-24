import { Badge, Card } from "@/components/ui";
import { RECIPES } from "@/lib/recipes";
import { SUBJECT_KIND_LABEL } from "@/lib/types";

export default function RecipesPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-extrabold tracking-tight">Công thức</h1>
      <p className="mb-7 mt-1 text-sm leading-relaxed text-[var(--color-muted)]">
        Bộ xương video dùng lại được. Viết một lần, chạy cho cả trường: đổi hồ
        sơ là ra video khoa khác, cùng một nhịp và cùng một bộ nhận diện.
      </p>

      <div className="space-y-4">
        {RECIPES.map((r) => (
          <Card key={r.id} className="p-6">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold">{r.name}</h2>
              <Badge tone="info">
                {r.width}×{r.height} · {r.fps}fps · ~{r.targetSeconds}s
              </Badge>
              {r.kinds.map((k) => (
                <Badge key={k}>{SUBJECT_KIND_LABEL[k]}</Badge>
              ))}
            </div>
            <p className="text-sm leading-relaxed text-[var(--color-muted)]">
              {r.description}
            </p>

            <h3 className="mb-2 mt-5 text-xs font-bold uppercase tracking-wide text-[var(--color-muted)]">
              Phương án mở đầu
            </h3>
            <div className="space-y-2">
              {r.hooks.map((h) => (
                <div
                  key={h.id}
                  className="rounded-lg border border-[var(--color-line)] px-3.5 py-2.5"
                >
                  <span className="text-[13px] font-semibold">{h.label}</span>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-muted)]">
                    {h.note}
                  </p>
                </div>
              ))}
            </div>

            <h3 className="mb-2 mt-5 text-xs font-bold uppercase tracking-wide text-[var(--color-muted)]">
              Hướng dẫn cho Claude khi viết lời
            </h3>
            <pre className="whitespace-pre-wrap rounded-lg border border-[var(--color-line)] bg-[var(--color-panel-2)] p-4 text-xs leading-relaxed text-[var(--color-muted)]">
              {r.promptGuide}
            </pre>
          </Card>
        ))}
      </div>
    </div>
  );
}
