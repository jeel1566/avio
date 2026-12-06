import { NextRequest, NextResponse } from "next/server";
import { isValidEmail, isValidMobile } from "@/lib/formValidation";
import {
  postToGoogleWebhook,
  WebhookConfigError,
  WebhookUpstreamError,
} from "@/lib/googleWebhook";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const companyName = String(body.companyName || "").trim();
    const contactPerson = String(body.contactPerson || "").trim();
    const workEmail = String(body.workEmail || "").trim();
    const mobile = String(body.mobile || "").trim();
    const serviceRequired = String(body.serviceRequired || "Executive Search").trim();
    const location = String(body.location || "N/A").trim();
    const mandateDetails = String(body.mandateDetails || "N/A").trim();

    if (!companyName || !contactPerson || !workEmail || !mobile) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Please fill in all required fields (Company Name, Contact Person, Work Email, Mobile).",
        },
        { status: 400 }
      );
    }

    if (!isValidEmail(workEmail)) {
      return NextResponse.json(
        { success: false, error: "Please provide a valid work email address." },
        { status: 400 }
      );
    }

    if (!isValidMobile(mobile)) {
      return NextResponse.json(
        { success: false, error: "Please provide a valid 10-digit mobile number." },
        { status: 400 }
      );
    }

    const gasResult = await postToGoogleWebhook({
      type: "contact",
      companyName,
      contactPerson,
      workEmail,
      mobile,
      serviceRequired,
      location,
      mandateDetails,
      submittedAt: new Date().toISOString(),
    });

    return NextResponse.json({
      success: true,
      message: gasResult.message || "Corporate tie-up inquiry recorded successfully.",
    });
  } catch (error) {
    if (error instanceof WebhookConfigError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 503 });
    }
    if (error instanceof WebhookUpstreamError) {
      console.error("Google Apps Script error (/api/contact):", error.message);
      return NextResponse.json({ success: false, error: error.message }, { status: 502 });
    }

    console.error("Corporate Inquiry submission error (/api/contact):", error);
    return NextResponse.json(
      {
        success: false,
        error: "An unexpected error occurred while processing your corporate mandate inquiry.",
      },
      { status: 500 }
    );
  }
}
