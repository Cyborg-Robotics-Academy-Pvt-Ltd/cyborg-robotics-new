import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";

export interface StudentActivityLogInput {
  actorUid: string | null;
  actorName: string;
  actorProfileImage?: string | null;
  actorEmail?: string | null;
  actorRole: string | null;
  studentId: string;
  studentName: string;
  prnNumber?: string | null;
  action: string;
  details: string;
  notificationMessage?: string;
}

export async function safeWriteStudentActivityLog(
  input: StudentActivityLogInput,
): Promise<boolean> {
  try {
    await addDoc(collection(db, "studentActivityLogs"), {
      ...input,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    console.error("Failed to write student activity log:", error);
    return false;
  }
}
