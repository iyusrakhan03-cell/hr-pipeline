import { promises as fs } from "fs";
import path from "path";
import { cookies } from "next/headers";
import { readDb, UPLOAD_DIR } from "@/lib/db";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";

const TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".txt": "text/plain; charset=utf-8",
};

export async function GET(_req: Request, ctx: RouteContext<"/api/cv/[id]">) {
  const jar = await cookies();
  if (!(await isValidSession(jar.get(SESSION_COOKIE)?.value))) return new Response("Unauthorized", { status: 401 });

  const { id } = await ctx.params;
  const db = await readDb();
  const c = db.candidates.find((x) => x.id === id);
  if (!c?.cvFile) return new Response("Not found", { status: 404 });

  const file = path.join(UPLOAD_DIR, path.basename(c.cvFile.storedAs));
  try {
    const data = await fs.readFile(file);
    const ext = path.extname(file).toLowerCase();
    return new Response(data, {
      headers: {
        "Content-Type": TYPES[ext] ?? "application/octet-stream",
        "Content-Disposition": `attachment; filename="${c.cvFile.fileName.replace(/[^\w.\- ]/g, "_")}"`,
      },
    });
  } catch {
    return new Response("File missing", { status: 404 });
  }
}
