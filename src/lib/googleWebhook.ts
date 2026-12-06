const WEBHOOK_TIMEOUT_MS = 25000;
const GAS_WEBHOOK_PREFIX = "https://script.google.com/macros/s/";

export interface WebhookResult {
  success: boolean;
  message?: string;
  resumeUrl?: string;
  error?: string;
  [key: string]: unknown;
}

/** Error thrown when the Google Apps Script webhook environment variable is missing or invalid. */
export class WebhookConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebhookConfigError";
  }
}

/** Error thrown when Google Apps Script rejects the request or returns an unexpected response. */
export class WebhookUpstreamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebhookUpstreamError";
  }
}

/**
 * Resolve and validate the configured Google Apps Script Web App URL.
 */
function getWebhookUrl(): string {
  const webhookUrl = process.env.GOOGLE_SCRIPT_WEBHOOK_URL?.trim();

  if (
    !webhookUrl ||
    webhookUrl.includes("REPLACE_WITH_YOUR_WEBHOOK_ID") ||
    !webhookUrl.startsWith(GAS_WEBHOOK_PREFIX)
  ) {
    throw new WebhookConfigError(
      "Google Sheets integration is not configured yet. Please set a valid GOOGLE_SCRIPT_WEBHOOK_URL in .env.local."
    );
  }

  return webhookUrl;
}

/**
 * Send a JSON payload to the deployed Google Apps Script Web App and verify its JSON response.
 */
export async function postToGoogleWebhook(
  payload: Record<string, unknown>
): Promise<WebhookResult> {
  const webhookUrl = getWebhookUrl();
  const secret = process.env.GOOGLE_SCRIPT_SECRET?.trim();
  const bodyPayload = secret ? { ...payload, secret } : payload;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);

  try {
    const gasResponse = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(bodyPayload),
      redirect: "follow",
      signal: controller.signal,
    });

    const rawText = await gasResponse.text();
    let parsed: WebhookResult;

    try {
      parsed = JSON.parse(rawText) as WebhookResult;
    } catch {
      const looksLikeHtml = rawText.trimStart().startsWith("<");
      throw new WebhookUpstreamError(
        looksLikeHtml
          ? "Google Apps Script returned an HTML page instead of JSON. Ensure the Web App is deployed with 'Execute as: Me' and 'Who has access: Anyone'."
          : "Received an invalid response from Google Apps Script."
      );
    }

    if (!gasResponse.ok || parsed.success !== true) {
      throw new WebhookUpstreamError(
        parsed.error || "Google Apps Script failed to save the submission."
      );
    }

    return parsed;
  } catch (err) {
    if (err instanceof WebhookConfigError || err instanceof WebhookUpstreamError) {
      throw err;
    }
    if (err instanceof Error && err.name === "AbortError") {
      throw new WebhookUpstreamError(
        "Timed out while communicating with Google Sheets. Please try again."
      );
    }
    throw new WebhookUpstreamError(
      "Failed to connect to Google Sheets webhook. Please verify your Apps Script deployment."
    );
  } finally {
    clearTimeout(timer);
  }
}
