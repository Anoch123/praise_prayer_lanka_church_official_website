
import { NextRequest, NextResponse } from "next/server";

import { requireAdminRole } from "@/lib/services/admin-auth.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import type { AdminRole } from "@/lib/types/helper.type";

interface RouteContext {
  params: Promise<{
    id: string;
    documentId: string;
  }>;
}

const APPLICATION_VIEW_ROLES: AdminRole[] = [
  "SUPER_ADMIN",
];

const STORAGE_BUCKET = "seminary-documents";
const SIGNED_URL_EXPIRY = 60;

const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
];

export async function GET(
  request: NextRequest,
  { params }: RouteContext,
) {
  try {
    // 1. Authenticate and authorize the administrator.
    const admin = await requireAdminRole(APPLICATION_VIEW_ROLES);

    if (!admin) {
      return NextResponse.json(
        {
          error: "You are not authorized to access this document.",
        },
        { status: 403 },
      );
    }

    // 2. Get route parameters.
    const {
      id: applicationId,
      documentId,
    } = await params;

    if (!applicationId || !documentId) {
      return NextResponse.json(
        {
          error: "Application ID and document ID are required.",
        },
        { status: 400 },
      );
    }

    // 3. Create service-role Supabase client.
    const supabase = createSupabaseAdminClient();

    // 4. Retrieve document metadata.
    // Verify that the document belongs to the requested application.
    const {
      data: document,
      error: documentError,
    } = await supabase
      .from("seminary_application_documents")
      .select(`
        id,
        application_id,
        storage_path,
        file_name,
        mime_type
      `)
      .eq("id", documentId)
      .eq("application_id", applicationId)
      .maybeSingle();

    if (documentError) {
      console.error("DOCUMENT FETCH ERROR:", documentError);

      return NextResponse.json(
        {
          error: "Failed to retrieve document information.",
        },
        { status: 500 },
      );
    }

    if (!document) {
      return NextResponse.json(
        {
          error: "Document not found.",
        },
        { status: 404 },
      );
    }

    // 5. Validate document MIME type.
    if (!ALLOWED_MIME_TYPES.includes(document.mime_type)) {
      return NextResponse.json(
        {
          error: "This document type is not supported.",
        },
        { status: 415 },
      );
    }

    // 6. Determine whether the request is for download or preview.
    const isDownload =
      request.nextUrl.searchParams.get("download") === "true";

    // 7. Generate a short-lived signed URL.
    const {
      data: signedUrlData,
      error: signedUrlError,
    } = await supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(
        document.storage_path,
        SIGNED_URL_EXPIRY,
        {
          download: isDownload ? document.file_name : false,
        },
      );

    if (signedUrlError || !signedUrlData?.signedUrl) {
      console.error("SIGNED URL ERROR:", signedUrlError);

      return NextResponse.json(
        {
          error: "Unable to generate document access URL.",
        },
        { status: 500 },
      );
    }

    // 8. Return the temporary signed URL.
    return NextResponse.json(
      {
        url: signedUrlData.signedUrl,
        fileName: document.file_name,
        mimeType: document.mime_type,
        expiresIn: SIGNED_URL_EXPIRY,
        action: isDownload ? "download" : "preview",
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
          Pragma: "no-cache",
        },
      },
    );
  } catch (error) {
    console.error("GET APPLICATION DOCUMENT ERROR:", error);

    return NextResponse.json(
      {
        error: "Failed to access application document.",
      },
      { status: 500 },
    );
  }
}
