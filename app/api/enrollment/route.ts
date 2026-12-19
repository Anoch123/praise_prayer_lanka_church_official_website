import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { submitSeminaryApplication } from "@/lib/services/seminary-enrollment.service";

import {
  DOCUMENT_TYPES,
  uploadSeminaryDocuments,
  type SeminaryDocumentUpload,
} from "@/lib/services/seminary-document.service";

import { sendApplicationStatusEmail } from "@/lib/services/application-email.service";

import { MAX_FILES_PER_FIELD } from "@/lib/constants/helper_data";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const requiredText = z.string().trim().min(1).max(500);
const optionalText = z.string().trim().max(500);

const programmeCodes = [
  "CERTIFICATE_IN_MINISTERIAL_STUDIES",
  "MA_IN_APPLIED_THEOLOGY",
  "MASTER_OF_DIVINITY",
  "DIPLOMA_IN_THEOLOGY",
  "BACHELOR_OF_THEOLOGY",
  "DOCTOR_OF_MINISTRY",
  "UNSURE_REQUEST_ACADEMIC_ADVICE",
] as const;

const applicationSchema = z.object({
  full_name: requiredText,
  date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  nic_passport_number: optionalText,
  nationality: optionalText,
  residential_address: requiredText,
  district_city: requiredText,
  postal_code: optionalText,
  mobile_whatsapp: requiredText,
  email: z.string().trim().email().max(254),

  preferred_language: z.enum(["", "English", "Sinhala", "Tamil"]),

  programme_interest: z.enum(programmeCodes).optional(),

  highest_qualification: requiredText,
  institution_name: requiredText,

  year_completed: z.union([
    z.literal(""),
    z.string().regex(/^(19\d{2}|20\d{2}|2100)$/),
  ]),

  field_of_study: optionalText,
  other_theological_training: optionalText,

  programmes: z
    .array(z.enum(programmeCodes))
    .min(1)
    .max(7)
    .refine((items) => new Set(items).size === items.length),

  preferred_starting_period: optionalText,
  heard_about_heartland: optionalText,

  current_church: requiredText,
  denomination_affiliation: optionalText,
  church_address: requiredText,
  church_pastor_name: optionalText,
  ministry_role: optionalText,

  years_in_church_ministry: z.union([
    z.literal(""),
    z.string().regex(/^\d{1,3}$/),
  ]),

  current_ministry_setting: z.enum([
    "",
    "CHURCH",
    "PARACHURCH",
    "OTHER",
  ]),

  spiritual_background: requiredText,
  theological_study_purpose: optionalText,

  declaration_accepted: z.literal(true),
  declaration_signed_name: requiredText,
  declaration_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})
  .strict()
  .transform((application) => ({
    ...application,
    programme_interest: application.programmes[0],
  }));

const referenceSchema = z.object({
  reference_type: z.enum([
    "CHURCH_ENDORSEMENT",
    "PASTORAL_RECOMMENDATION",
  ]),
  referee_name: requiredText,
  referee_email: z.string().trim().email().max(254),
  referee_phone: requiredText,
}).strict();

const submissionSchema = z.object({
  idempotency_key: z.string().uuid(),

  application: applicationSchema,

  references: z
    .array(referenceSchema)
    .length(2)
    .refine(
      (items) =>
        new Set(items.map((item) => item.reference_type)).size === 2,
      "Both reference types are required.",
    ),
}).strict();

// --------------------------------------------------
// Origin validation
// --------------------------------------------------

/**
 * Normalizes a value to a bare origin ("https://example.com").
 * Strips trailing slashes, paths, quotes and whitespace, so a sloppy
 * env value like `"https://example.com/"` still matches.
 */
function normalizeOrigin(value: string): string | null {
  const cleaned = value.trim().replace(/^["']|["']$/g, "");

  if (!cleaned) return null;

  try {
    return new URL(cleaned).origin;
  } catch {
    return null;
  }
}

function isAllowedOrigin(request: NextRequest): boolean {
  const originHeader = request.headers.get("origin");

  if (!originHeader) return false;

  const requestOrigin = normalizeOrigin(originHeader);

  if (!requestOrigin) return false;

  // 1. Local development: any localhost origin is fine.
  if (process.env.NODE_ENV === "development") {
    const { hostname } = new URL(requestOrigin);

    if (hostname === "localhost" || hostname === "127.0.0.1") {
      return true;
    }
  }

  // 2. Explicitly configured origins (APP_ALLOWED_ORIGINS=https://a.com,https://www.a.com)
  const allowedOrigins = new Set<string>();

  for (const item of (process.env.APP_ALLOWED_ORIGINS ?? "").split(",")) {
    const normalized = normalizeOrigin(item);
    if (normalized) allowedOrigins.add(normalized);
  }

  if (allowedOrigins.has(requestOrigin)) {
    return true;
  }

  // 3. Same-origin fallback: the Origin must match the host this server
  //    is actually being reached on (works behind proxies too).
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();

  const host = forwardedHost || request.headers.get("host");

  if (host) {
    const forwardedProto = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim();

    const protocol =
      forwardedProto || request.nextUrl.protocol.replace(":", "");

    const sameOrigin = normalizeOrigin(`${protocol}://${host}`);

    if (sameOrigin && sameOrigin === requestOrigin) {
      return true;
    }
  }

  // Helps debugging on the server. Remove once everything works.
  console.warn("Blocked request origin:", {
    origin: requestOrigin,
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    forwardedProto: request.headers.get("x-forwarded-proto"),
    configured: Array.from(allowedOrigins),
  });

  return false;
}

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json(
      {
        success: false,
        message: "Invalid request origin.",
      },
      { status: 403 },
    );
  }

  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json(
      {
        success: false,
        message: "Cross-site requests are not allowed.",
      },
      { status: 403 },
    );
  }

  const contentType = request.headers.get("content-type") ?? "";

  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return NextResponse.json(
      {
        success: false,
        message: "Content-Type must be multipart/form-data.",
      },
      { status: 415 },
    );
  }

  const contentLength = Number(
    request.headers.get("content-length") ?? 0,
  );

  if (contentLength > 30 * 1024 * 1024) {
    return NextResponse.json(
      {
        success: false,
        message: "Request body is too large.",
      },
      { status: 413 },
    );
  }

  try {
    const formData = await request.formData();

    const rawPayload = formData.get("payload");

    if (typeof rawPayload !== "string") {
      return NextResponse.json(
        {
          success: false,
          message: "Application data is missing.",
        },
        { status: 400 },
      );
    }

    let body: unknown;

    try {
      body = JSON.parse(rawPayload);
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid application data.",
        },
        { status: 400 },
      );
    }

    const validation = submissionSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please check your application details and try again.",
        },
        { status: 400 },
      );
    }

    const submission = validation.data;

    // --------------------------------------------------
    // 1. Validate uploaded documents
    // --------------------------------------------------

    const documents: SeminaryDocumentUpload[] = [];

    for (const documentType of DOCUMENT_TYPES) {
      const files = formData
        .getAll(`documents.${documentType}`)
        .filter((item): item is File => item instanceof File);

      if (files.some((file) => file.size > MAX_FILE_SIZE)) {
        return NextResponse.json(
          {
            success: false,
            message: "Each document must be 5 MB or smaller.",
          },
          { status: 400 },
        );
      }

      if (files.length > MAX_FILES_PER_FIELD) {
        return NextResponse.json(
          {
            success: false,
            message: `You can upload a maximum of ${MAX_FILES_PER_FIELD} files per document category.`,
          },
          { status: 400 },
        );
      }

      if (files.length > 0) {
        documents.push({
          documentType,
          files,
        });
      }
    }

    // Reject unexpected uploaded file fields.
    for (const [key, value] of formData.entries()) {
      if (value instanceof File && value.size > 0) {
        const validKey = DOCUMENT_TYPES.some(
          (type) => key === `documents.${type}`,
        );

        if (!validKey) {
          return NextResponse.json(
            {
              success: false,
              message: "Invalid document field.",
            },
            { status: 400 },
          );
        }
      }
    }

    if (!documents.length) {
      return NextResponse.json(
        {
          success: false,
          message: "Please attach at least one supporting document.",
        },
        { status: 400 },
      );
    }

    // --------------------------------------------------
    // 2. Prepare references
    // --------------------------------------------------

    const references = submission.references.map((reference) => ({
      ...reference,
      referee_role: "",
    }));

    // --------------------------------------------------
    // 3. Save application using the idempotent RPC
    // --------------------------------------------------

    const result = await submitSeminaryApplication({
      idempotencyKey: submission.idempotency_key,
      application: submission.application,
      references,
    });

    // --------------------------------------------------
    // 4. Upload supporting documents
    // --------------------------------------------------

    await uploadSeminaryDocuments({
      applicationId: result.application_id,
      idempotencyKey: submission.idempotency_key,
      documents,
    });

    // --------------------------------------------------
    // 5. Send application submitted email
    // --------------------------------------------------

    if (!result.duplicate) {
      try {
        await sendApplicationStatusEmail({
          applicantName: submission.application.full_name,
          applicantEmail: submission.application.email,
          referenceNumber: result.nic_passport_number,
          status: "SUBMITTED",
        });

        console.info(
          "Seminary submission email sent successfully:",
          result.nic_passport_number,
        );
      } catch (emailError) {
        // Email failure must not invalidate a successful registration.
        console.error(
          "Failed to send seminary submission email:",
          {
            referenceNumber: result.nic_passport_number,
            error:
              emailError instanceof Error
                ? emailError.message
                : "Unknown email error",
          },
        );
      }
    }

    // --------------------------------------------------
    // 6. Return successful submission response
    // --------------------------------------------------

    return NextResponse.json(result, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Enrollment API error:", error);

    const message =
      error instanceof Error ? error.message : "";

    const clientMessages: Record<string, string> = {
      APPLICATION_SUBMISSION_FAILED:
        "We could not submit your application. Please try again later.",

      INVALID_SUBMISSION_RESPONSE:
        "We could not process your application. Please try again.",

      DOCUMENT_REQUIRED:
        "Please attach at least one supporting document.",

      INVALID_DOCUMENT_CATEGORY:
        "An invalid document category was submitted.",

      INVALID_DOCUMENT:
        "One of the uploaded documents is invalid.",

      INVALID_DOCUMENT_SIZE:
        "Each document must be 5 MB or smaller.",

      UNSUPPORTED_DOCUMENT_TYPE:
        "Only PDF, JPG and PNG documents are allowed.",

      INVALID_DOCUMENT_CONTENT:
        "A document has an invalid file format.",

      DOCUMENT_LOOKUP_FAILED:
        "Unable to verify uploaded documents. Please retry.",

      DOCUMENT_UPLOAD_FAILED:
        "Document upload failed. Please retry your submission.",

      DOCUMENT_METADATA_FAILED:
        "Unable to save document information. Please retry.",

      DOCUMENT_COUNT_EXCEEDED:
        `You can upload a maximum of ${MAX_FILES_PER_FIELD} files per document category.`,
    };

    return NextResponse.json(
      {
        success: false,
        message:
          clientMessages[message] ??
          "We could not submit your application. Please try again later.",
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }
}