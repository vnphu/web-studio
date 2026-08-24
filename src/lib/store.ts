import { promises as fs } from "node:fs";
import path from "node:path";
import { JobSchema, SubjectSchema, type Job, type Subject } from "./types";

/**
 * Lưu trữ bằng file JSON trên đĩa.
 *
 * Cố ý đơn giản ở giai đoạn này: studio nội bộ, vài người dùng, không cần
 * database. Toàn bộ truy cập đi qua các hàm dưới đây nên khi cần chuyển sang
 * Postgres chỉ phải thay file này.
 */

const ROOT = process.cwd();
export const DATA_DIR = path.join(ROOT, "data");
export const SUBJECTS_DIR = path.join(DATA_DIR, "subjects");
export const JOBS_DIR = path.join(DATA_DIR, "jobs");
export const MEDIA_DIR = path.join(ROOT, "public", "media");
/**
 * Video xuất ra nằm NGOÀI public/.
 *
 * Remotion đóng gói cả thư mục public vào mỗi bundle khi render — để MP4 trong
 * đó thì mỗi lần render lại phải copy toàn bộ video đã xuất trước đó, càng
 * dùng càng chậm. File được phục vụ qua /api/xuat-ban/[file].
 */
export const OUTPUT_DIR = path.join(ROOT, "renders");

async function ensureDirs() {
  await Promise.all(
    [SUBJECTS_DIR, JOBS_DIR, MEDIA_DIR, OUTPUT_DIR].map((d) =>
      fs.mkdir(d, { recursive: true }),
    ),
  );
}

async function readJsonDir<T>(
  dir: string,
  parse: (raw: unknown) => T,
): Promise<T[]> {
  await ensureDirs();
  const files = await fs.readdir(dir).catch(() => [] as string[]);
  const items: T[] = [];
  for (const file of files) {
    if (!file.endsWith(".json")) continue;
    try {
      const raw = await fs.readFile(path.join(dir, file), "utf8");
      items.push(parse(JSON.parse(raw)));
    } catch {
      // Bỏ qua file hỏng thay vì làm sập cả trang danh sách.
    }
  }
  return items;
}

export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

export const nowIso = () => new Date().toISOString();

/* ------------------------------- Hồ sơ ------------------------------- */

export async function listSubjects(): Promise<Subject[]> {
  const items = await readJsonDir(SUBJECTS_DIR, (raw) =>
    SubjectSchema.parse(raw),
  );
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getSubject(id: string): Promise<Subject | null> {
  await ensureDirs();
  try {
    const raw = await fs.readFile(path.join(SUBJECTS_DIR, `${id}.json`), "utf8");
    return SubjectSchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function saveSubject(subject: Subject): Promise<Subject> {
  await ensureDirs();
  const next = { ...subject, updatedAt: nowIso() };
  await fs.writeFile(
    path.join(SUBJECTS_DIR, `${next.id}.json`),
    JSON.stringify(next, null, 2),
    "utf8",
  );
  return next;
}

export async function deleteSubject(id: string): Promise<void> {
  await fs.rm(path.join(SUBJECTS_DIR, `${id}.json`), { force: true });
}

/* ------------------------------ Bản dựng ------------------------------ */

export async function listJobs(): Promise<Job[]> {
  const items = await readJsonDir(JOBS_DIR, (raw) => JobSchema.parse(raw));
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getJob(id: string): Promise<Job | null> {
  await ensureDirs();
  try {
    const raw = await fs.readFile(path.join(JOBS_DIR, `${id}.json`), "utf8");
    return JobSchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function saveJob(job: Job): Promise<Job> {
  await ensureDirs();
  const next = { ...job, updatedAt: nowIso() };
  await fs.writeFile(
    path.join(JOBS_DIR, `${next.id}.json`),
    JSON.stringify(next, null, 2),
    "utf8",
  );
  return next;
}

export async function deleteJob(id: string): Promise<void> {
  await fs.rm(path.join(JOBS_DIR, `${id}.json`), { force: true });
}
