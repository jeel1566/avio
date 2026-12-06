export const MAX_RESUME_SIZE_MB = 3;
export const MAX_RESUME_BYTES = MAX_RESUME_SIZE_MB * 1024 * 1024;

export const ALLOWED_RESUME_EXTENSIONS = ["pdf", "doc", "docx"] as const;

export const RESUME_MIME_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Check whether an email string has a valid basic structure. */
export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

/** Check whether a phone/mobile string contains at least 10 digits. */
export function isValidMobile(mobile: string): boolean {
  return mobile.replace(/\D/g, "").length >= 10;
}

/** Extract the lowercase file extension from a filename. */
export function getFileExtension(fileName: string): string {
  const parts = fileName.trim().split(".");
  return parts.length > 1 ? (parts.pop() || "").toLowerCase() : "";
}

/** Validate a resume file's extension and byte size, returning an error message or null. */
export function validateResumeMeta(fileName: string, sizeBytes: number): string | null {
  if (!fileName || sizeBytes <= 0) {
    return "Please upload a non-empty resume file (PDF, DOC, or DOCX).";
  }

  if (sizeBytes > MAX_RESUME_BYTES) {
    return `File size exceeds ${MAX_RESUME_SIZE_MB}MB limit. Please upload a smaller file.`;
  }

  const ext = getFileExtension(fileName);
  if (!ALLOWED_RESUME_EXTENSIONS.includes(ext as (typeof ALLOWED_RESUME_EXTENSIONS)[number])) {
    return "Unsupported format. Please upload PDF, DOC, or DOCX.";
  }

  return null;
}

/** Resolve a reliable MIME type for a resume file, falling back by extension. */
export function resolveResumeMimeType(fileName: string, providedType?: string | null): string {
  if (providedType && providedType !== "application/octet-stream") {
    return providedType;
  }
  const ext = getFileExtension(fileName);
  return RESUME_MIME_TYPES[ext] || "application/octet-stream";
}
