import type { TeacherProfile } from "@/types";

export function buildTeachingStylePromptSection(teacher: TeacherProfile | null): string {
  if (!teacher) {
    return `TEACHER PROFILE:
No custom teacher profile selected. Learn the instructional sequence directly from the lecture transcript and visuals.`;
  }

  const configuredLines: string[] = [`Teacher Name: ${teacher.name}`];
  if (teacher.subjectExpertise.trim()) {
    configuredLines.push(`Subject Expertise: ${teacher.subjectExpertise.trim()}`);
  }
  if (teacher.preferredExplanationStyle.trim()) {
    configuredLines.push(
      `Preferred Explanation Style: ${teacher.preferredExplanationStyle.trim()}`
    );
  }
  if (teacher.teachingCharacteristics.trim()) {
    configuredLines.push(
      `Teaching Characteristics: ${teacher.teachingCharacteristics.trim()}`
    );
  }
  if (teacher.preferredNotesFormatting.trim()) {
    configuredLines.push(
      `Preferred Notes Formatting: ${teacher.preferredNotesFormatting.trim()}`
    );
  }
  if (teacher.typicalTerminology.trim()) {
    configuredLines.push(`Typical Terminology: ${teacher.typicalTerminology.trim()}`);
  }
  if (teacher.profileDescription.trim()) {
    configuredLines.push(`Profile Description: ${teacher.profileDescription.trim()}`);
  }

  return `ADMINISTRATOR-CONFIGURED TEACHER PROFILE:
${configuredLines.join("\n")}

TEACHING STYLE RULES:
1. Follow the ACTUAL instructional sequence observed in the lecture itself (for example: Definition -> Basic Intuition -> Formula/Derivation -> Solved Example -> Shortcut/Trick -> Exam Question, or whatever sequence the teacher actually used).
2. Use the administrator-configured teacher formatting preferences above where provided, without fabricating personal traits, signatures, or unstated catchphrases.
3. Never invent facts, formulas, examples, or statements and attribute them to ${teacher.name}.
4. Tag every content block accurately with sourceAttribution: "teacher" if taught in the lecture, or "ai_clarification" ONLY if you add a brief clarifying bridge note.`;
}
