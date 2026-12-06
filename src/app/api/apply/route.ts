import { NextRequest, NextResponse } from "next/server";
import {
  isValidEmail,
  isValidMobile,
  resolveResumeMimeType,
  validateResumeMeta,
} from "@/lib/formValidation";
import {
  postToGoogleWebhook,
  WebhookConfigError,
  WebhookUpstreamError,
} from "@/lib/googleWebhook";

export const runtime = "nodejs";

interface ParsedCareerSubmission {
  fullName: string;
  email: string;
  mobile: string;
  pinCode: string;
  location: string;
  resumeBase64: string;
  resumeFileName: string;
  resumeMimeType: string;
  resumeSizeBytes: number;
}

async function parseCareerRequest(req: NextRequest): Promise<ParsedCareerSubmission> {
  const contentType = req.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    const resume = formData.get("resume");

    const fullName = String(formData.get("fullName") || "").trim();
    const email = String(formData.get("email") || "").trim();
    const mobile = String(formData.get("mobile") || "").trim();
    const pinCode = String(formData.get("pinCode") || "").trim();
    const location = String(formData.get("location") || "").trim();

    if (!(resume instanceof File)) {
      return {
        fullName,
        email,
        mobile,
        pinCode,
        location,
        resumeBase64: "",
        resumeFileName: "",
        resumeMimeType: "",
        resumeSizeBytes: 0,
      };
    }

    const buffer = Buffer.from(await resume.arrayBuffer());
    return {
      fullName,
      email,
      mobile,
      pinCode,
      location,
      resumeBase64: buffer.toString("base64"),
      resumeFileName: resume.name,
      resumeMimeType: resolveResumeMimeType(resume.name, resume.type),
      resumeSizeBytes: buffer.byteLength,
    };
  }

  const body = (await req.json()) as Record<string, unknown>;
  const resumeBase64 = String(body.resumeBase64 || "");
  const resumeFileName = String(body.resumeFileName || "").trim();
  const decodedBytes = resumeBase64 ? Buffer.from(resumeBase64, "base64").byteLength : 0;

  return {
    fullName: String(body.fullName || "").trim(),
    email: String(body.email || "").trim(),
    mobile: String(body.mobile || "").trim(),
    pinCode: String(body.pinCode || "").trim(),
    location: String(body.location || "").trim(),
    resumeBase64,
    resumeFileName,
    resumeMimeType: resolveResumeMimeType(
      resumeFileName,
      typeof body.resumeMimeType === "string" ? body.resumeMimeType : null
    ),
    resumeSizeBytes: decodedBytes,
  };
}

export async function POST(req: NextRequest) {
  try {
    const submission = await parseCareerRequest(req);

    if (
      !submission.fullName ||
      !submission.email ||
      !submission.mobile ||
      !submission.pinCode ||
      !submission.location
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Please fill in all required fields (Name, Email, Mobile, PIN Code, Location).",
        },
        { status: 400 }
      );
    }

    if (!isValidEmail(submission.email)) {
      return NextResponse.json(
        { success: false, error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    if (!isValidMobile(submission.mobile)) {
      return NextResponse.json(
        { success: false, error: "Please provide a valid 10-digit mobile number." },
        { status: 400 }
      );
    }

    const resumeError = validateResumeMeta(
      submission.resumeFileName,
      submission.resumeSizeBytes
    );
    if (resumeError || !submission.resumeBase64) {
      return NextResponse.json(
        {
          success: false,
          error: resumeError || "Please upload your resume (PDF, DOC, or DOCX).",
        },
        { status: 400 }
      );
    }

    const gasResult = await postToGoogleWebhook({
      type: "career",
      fullName: submission.fullName,
      email: submission.email,
      mobile: submission.mobile,
      pinCode: submission.pinCode,
      location: submission.location,
      resumeBase64: submission.resumeBase64,
      resumeFileName: submission.resumeFileName,
      resumeMimeType: submission.resumeMimeType,
      submittedAt: new Date().toISOString(),
    });

    return NextResponse.json({
      success: true,
      message: "Application and resume submitted and saved to Google Sheets!",
      resumeUrl: gasResult.resumeUrl || null,
    });
  } catch (error) {
    if (error instanceof WebhookConfigError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 503 });
    }
    if (error instanceof WebhookUpstreamError) {
      console.error("Google Apps Script error (/api/apply):", error.message);
      return NextResponse.json({ success: false, error: error.message }, { status: 502 });
    }

    console.error("Submission error (/api/apply):", error);
    return NextResponse.json(
      { success: false, error: "An unexpected error occurred while processing your application." },
      { status: 500 }
    );
  }
}
