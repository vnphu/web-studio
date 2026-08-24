import Link from "next/link";
import { Badge, Card, Empty } from "@/components/ui";
import { getRecipe } from "@/lib/recipes";
import { listJobs, listSubjects } from "@/lib/store";
import { formatSeconds, totalFrames } from "@/lib/timing";
import { JOB_STAGES, JOB_STAGE_LABEL, type Job } from "@/lib/types";

export const dynamic = "force-dynamic";

function stageIndex(job: Job): number {
  return JOB_STAGES.indexOf(job.stage);
}

function StageDots({ job }: { job: Job }) {
  const current = stageIndex(job);
  return (
    <div className="flex items-center gap-1.5">
      {JOB_STAGES.map((stage, i) => (
        <span
          key={stage}
          title={JOB_STAGE_LABEL[stage]}
          className={`h-1.5 rounded-full transition-all ${
            i < current
              ? "w-6 bg-emerald-500"
              : i === current
                ? "w-6 bg-[var(--color-accent)]"
                : "w-3 bg-[var(--color-line)]"
          }`}
        />
      ))}
    </div>
  );
}

export default async function HomePage() {
  const [jobs, subjects] = await Promise.all([listJobs(), listSubjects()]);
  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));

  return (
    <div>
      <div className="mb-7 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Bản dựng</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Mỗi bản dựng là một Công thức áp lên một Hồ sơ, đi qua bốn cổng
            duyệt trước khi tốn tài nguyên render.
          </p>
        </div>
        <Link
          href="/bat-dau"
          className="rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-black transition hover:brightness-110"
        >
          Tạo bản dựng
        </Link>
      </div>

      {jobs.length === 0 ? (
        <Empty
          title="Chưa có bản dựng nào"
          body={
            subjects.length === 0
              ? "Bắt đầu bằng việc tạo một Hồ sơ — dữ liệu về khoa, trường hoặc doanh nghiệp bạn muốn giới thiệu. Sau đó áp một Công thức lên hồ sơ đó để ra video."
              : "Bạn đã có hồ sơ. Chọn một công thức áp lên hồ sơ đó để tạo bản dựng đầu tiên."
          }
          action={
            <Link
              href={subjects.length === 0 ? "/ho-so" : "/bat-dau"}
              className="rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-black"
            >
              {subjects.length === 0 ? "Tạo hồ sơ đầu tiên" : "Tạo bản dựng"}
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {jobs.map((job) => {
            const recipe = getRecipe(job.recipeId);
            const frames = job.storyboard ? totalFrames(job.storyboard) : 0;
            return (
              <Link key={job.id} href={`/du-an/${job.id}`}>
                <Card className="h-full p-5 transition hover:border-[var(--color-brand)]">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <h2 className="text-[15px] font-bold leading-snug">
                      {job.title}
                    </h2>
                    {job.render.status === "done" ? (
                      <Badge tone="good">Đã xuất</Badge>
                    ) : job.render.status === "running" ? (
                      <Badge tone="info">
                        Đang render {Math.round(job.render.progress * 100)}%
                      </Badge>
                    ) : job.render.status === "error" ? (
                      <Badge tone="bad">Lỗi</Badge>
                    ) : (
                      <Badge>{JOB_STAGE_LABEL[job.stage]}</Badge>
                    )}
                  </div>

                  <p className="mb-4 text-xs text-[var(--color-muted)]">
                    {subjectName.get(job.subjectId) ?? "Hồ sơ đã xoá"}
                    {recipe ? ` · ${recipe.name}` : ""}
                  </p>

                  <StageDots job={job} />

                  <p className="mt-4 text-xs text-[var(--color-muted)]">
                    {job.storyboard
                      ? `${job.storyboard.scenes.length} cảnh · ${formatSeconds(
                          frames,
                          job.storyboard.fps,
                        )} · ${job.storyboard.width}×${job.storyboard.height}`
                      : "Chưa có storyboard"}
                  </p>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
