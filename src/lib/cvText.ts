import "server-only";
import { extractText } from "unpdf";
import mammoth from "mammoth";

/** Plain text from an uploaded CV (PDF, DOCX or TXT). Returns "" when it can't be read. */
export async function cvToText(fileName: string, data: Buffer): Promise<string> {
  const ext = fileName.toLowerCase().split(".").pop();
  try {
    if (ext === "pdf") {
      const { text } = await extractText(new Uint8Array(data), { mergePages: true });
      return text.trim();
    }
    if (ext === "docx") {
      const { value } = await mammoth.extractRawText({ buffer: data });
      return value.trim();
    }
    if (ext === "txt") return data.toString("utf8").trim();
  } catch {
    return "";
  }
  return ""; // .doc (old Word) isn't readable without extra tools
}
