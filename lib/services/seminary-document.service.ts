
import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import { MAX_FILES_PER_FIELD } from "@/lib/constants/helper_data";

export const DOCUMENT_TYPES = [
  "academicTranscripts",
  "churchEndorsement",
  "pastoralRecommendation",
  "otherDocuments",
] as const;

export type SeminaryDocumentType =
  (typeof DOCUMENT_TYPES)[number];

export interface SeminaryDocumentUpload {
  documentType: SeminaryDocumentType;
  files: File[];
}

interface UploadDocumentsInput {
  applicationId: string;
  idempotencyKey: string;
  documents: SeminaryDocumentUpload[];
}

const BUCKET_NAME = "seminary-documents";
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
];

function getExtension(mimeType: string): string {
  switch (mimeType) {
    case "application/pdf":
      return "pdf";
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    default:
      throw new Error("UNSUPPORTED_DOCUMENT_TYPE");
  }
}

async function verifyFileSignature(file: File): Promise<boolean> {
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());

  if (file.type === "application/pdf") {
    return (
      bytes.length >= 5 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d
    );
  }

  if (file.type === "image/jpeg") {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }

  if (file.type === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  return false;
}

function sanitizeFileName(fileName: string): string {
  return fileName
    .normalize("NFKC")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(-150);
}

function validateDocuments(documents: SeminaryDocumentUpload[]) {
  if (!documents.length) {
    throw new Error("DOCUMENT_REQUIRED");
  }

  for (const document of documents) {
    if (!DOCUMENT_TYPES.includes(document.documentType)) {
      throw new Error("INVALID_DOCUMENT_CATEGORY");
    }

    if (document.files.length > MAX_FILES_PER_FIELD) {
        throw new Error("DOCUMENT_COUNT_EXCEEDED");
    }

    for (const file of document.files) {
      if (!(file instanceof File)) {
        throw new Error("INVALID_DOCUMENT");
      }

      if (!file.size || file.size > MAX_FILE_SIZE) {
        throw new Error("INVALID_DOCUMENT_SIZE");
      }

      if (!ALLOWED_MIME_TYPES.includes(file.type)) {
        throw new Error("UNSUPPORTED_DOCUMENT_TYPE");
      }
    }
  }
}

export async function uploadSeminaryDocuments({
  applicationId,
  idempotencyKey,
  documents,
}: UploadDocumentsInput): Promise<void> {
  validateDocuments(documents);

  const supabase = createSupabaseAdminClient();

  for (const document of documents) {
    for (const [index, file] of document.files.entries()) {
      const extension = getExtension(file.type);

      // Deterministic path allows safe retries.
      const storagePath = [
        applicationId,
        document.documentType,
        idempotencyKey,
        `${index}.${extension}`,
      ].join("/");

      // Check whether this document was already saved.
      const { data: existing, error: lookupError } = await supabase
        .from("seminary_application_documents")
        .select("id")
        .eq("storage_path", storagePath)
        .maybeSingle();

      if (lookupError) {
        throw new Error("DOCUMENT_LOOKUP_FAILED");
      }

      if (existing) {
        continue;
      }

      const isValid = await verifyFileSignature(file);

      if (!isValid) {
        throw new Error("INVALID_DOCUMENT_CONTENT");
      }

      const { error: uploadError } = await supabase.storage
        .from(BUCKET_NAME)
        .upload(storagePath, file, {
          contentType: file.type,
          upsert: true,
          cacheControl: "3600",
        });

      if (uploadError) {
        console.error("Seminary document upload error:", uploadError);
        throw new Error("DOCUMENT_UPLOAD_FAILED");
      }

      const { error: insertError } = await supabase
        .from("seminary_application_documents")
        .insert({
          application_id: applicationId,
          document_type: document.documentType,
          storage_path: storagePath,
          file_name: sanitizeFileName(file.name),
          mime_type: file.type,
          file_size: file.size,
        });

      if (insertError) {
        // A concurrent retry may have inserted the same path.
        if (insertError.code !== "23505") {
          console.error("Seminary document metadata error:", insertError);
          throw new Error("DOCUMENT_METADATA_FAILED");
        }
      }
    }
  }
}
