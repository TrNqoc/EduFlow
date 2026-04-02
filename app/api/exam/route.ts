import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { storage } from "@/lib/storage";
import { generateSubjectExam } from "@/lib/exam/generator";
import { getAdminAuth } from "@/lib/firebase/admin";
import { Subject } from "@/lib/types";

const QuerySchema = z.object({
  mode: z.enum(["track", "full", "subject"]).default("full"),
  track: z.enum(["science", "social", "mixed"]).default("mixed"),
  subject: z.string().optional(),
});

const SUBJECT_QUESTIONS: Record<string, { count: number; isEssay: boolean }> = {
  math: { count: 50, isEssay: false },
  literature: { count: 1, isEssay: true },
  english: { count: 50, isEssay: false },
  physics: { count: 40, isEssay: false },
  chemistry: { count: 40, isEssay: false },
  history: { count: 40, isEssay: false },
  geography: { count: 40, isEssay: false },
  civic: { count: 40, isEssay: false },
};

async function getUidFromRequest(req: NextRequest): Promise<string | null> {
  try {
    const session = req.cookies.get("__session")?.value;
    if (!session) return null;
    const decoded = await getAdminAuth().verifySessionCookie(session, true);
    return decoded.uid;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  try {
    const uid = await getUidFromRequest(req);
    if (!uid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(req.url);
    const parsed = QuerySchema.parse({
      mode: url.searchParams.get("mode") ?? undefined,
      track: url.searchParams.get("track") ?? undefined,
      subject: url.searchParams.get("subject") ?? undefined,
    });

    const student = await storage.getStudent(uid);
    if (!student) {
      return NextResponse.json({ error: "Không tìm thấy hồ sơ học sinh" }, { status: 404 });
    }

    let questions;
    let questionType: "mcq" | "short" = "mcq";
    let subject: Subject = "math";

    if (parsed.mode === "subject" && parsed.subject) {
      subject = parsed.subject as Subject;
      const config = SUBJECT_QUESTIONS[subject] || { count: 10, isEssay: false };
      questionType = config.isEssay ? "short" : "mcq";
      questions = generateSubjectExam({
        grade: student.grade as 10 | 11 | 12,
        subject,
        count: config.count,
        type: questionType,
      });
    } else {
      questions = generateSubjectExam({
        grade: student.grade as 10 | 11 | 12,
        subject: "math",
        count: 10,
        type: "mcq",
      });
    }

    const safe = questions.map((q) => ({
      id: q.id,
      grade: q.grade,
      subject: q.subject,
      topic: q.topic,
      difficulty: q.difficulty,
      type: q.type,
      prompt: q.prompt,
      choices: q.choices ?? null,
    }));

    return NextResponse.json({ success: true, questions: safe });
  } catch (err) {
    console.error("[/api/exam]", err);
    return NextResponse.json({ success: false, error: "Lỗi server" }, { status: 400 });
  }
}

