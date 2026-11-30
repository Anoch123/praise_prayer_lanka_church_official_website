
"use client";

import { useState } from "react";
import {
  AlertCircle,
  Download,
  Eye,
  File,
  FileImage,
  FileText,
  Loader2,
} from "lucide-react";

import type {
  SeminaryApplicationDocument,
  SeminaryDocumentType,
} from "@/lib/types/helper.type";

interface ApplicationDocumentsProps {
  applicationId: string;
  documents: SeminaryApplicationDocument[];
}

const DOCUMENT_CATEGORIES: {
  type: SeminaryDocumentType;
  label: string;
  description: string;
}[] = [
  {
    type: "academicTranscripts",
    label: "Academic Transcripts",
    description: "Academic certificates and transcripts",
  },
  {
    type: "churchEndorsement",
    label: "Church Endorsement",
    description: "Church endorsement documents",
  },
  {
    type: "pastoralRecommendation",
    label: "Pastoral Recommendation",
    description: "Pastoral recommendation letters",
  },
  {
    type: "otherDocuments",
    label: "Other Documents",
    description: "Additional supporting documents",
  },
];

export default function ApplicationDocuments({
  applicationId,
  documents,
}: ApplicationDocumentsProps) {
  const [activeDocument, setActiveDocument] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<
    "preview" | "download" | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  const availableCategories = DOCUMENT_CATEGORIES.map((category) => ({
    ...category,
    documents: documents.filter(
      (document) => document.document_type === category.type,
    ),
  })).filter((category) => category.documents.length > 0);

  const formatFileSize = (bytes: number) => {
    if (!Number.isFinite(bytes) || bytes <= 0) return "Unknown size";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const formatUploadDate = (date: string) => {
    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return "Unknown date";

    return new Intl.DateTimeFormat("en", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(parsedDate);
  };

  const getFileIcon = (mimeType: string) => {
    if (mimeType === "application/pdf") {
      return <FileText className="h-5 w-5 text-red-500" />;
    }

    if (mimeType.startsWith("image/")) {
      return <FileImage className="h-5 w-5 text-blue-500" />;
    }

    return <File className="h-5 w-5 text-gray-500" />;
  };

  const openDocument = async (
    document: SeminaryApplicationDocument,
    action: "preview" | "download",
  ) => {
    setError(null);

    const popup = window.open("about:blank", "_blank");

    if (!popup) {
      setError("Please allow pop-ups in your browser to open documents.");
      return;
    }

    popup.opener = null;

    setActiveDocument(document.id);
    setActiveAction(action);

    try {
      const endpoint =
        `/api/admin/applications/${encodeURIComponent(applicationId)}` +
        `/documents/${encodeURIComponent(document.id)}` +
        (action === "download" ? "?download=true" : "");

      const response = await fetch(endpoint, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.url) {
        throw new Error(result.error || "Unable to access this document.");
      }

      popup.location.replace(result.url);
    } catch (err) {
      popup.close();

      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred.",
      );
    } finally {
      setActiveDocument(null);
      setActiveAction(null);
    }
  };

  if (documents.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-6 py-12 text-center">
        <FileText className="mx-auto h-9 w-9 text-gray-300" />

        <h3 className="mt-3 text-sm font-semibold text-gray-900">
          No Documents Submitted
        </h3>

        <p className="mt-1 text-sm text-gray-500">
          The applicant has not uploaded any supporting documents.
        </p>
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">
            Submitted Documents
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Review the documents submitted with this application.
          </p>
        </div>

        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
          {documents.length} {documents.length === 1 ? "Document" : "Documents"}
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      <div className="space-y-4">
        {availableCategories.map((category) => (
          <div
            key={category.type}
            className="overflow-hidden rounded-xl border border-gray-200 bg-white"
          >
            <div className="border-b border-gray-100 bg-gray-50/70 px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">
                    {category.label}
                  </h3>
                  <p className="mt-0.5 text-xs text-gray-500">
                    {category.description}
                  </p>
                </div>

                <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-gray-600 ring-1 ring-gray-200">
                  {category.documents.length}
                </span>
              </div>
            </div>

            <div className="divide-y divide-gray-100">
              {category.documents.map((document) => {
                const isActive = activeDocument === document.id;

                return (
                  <div
                    key={document.id}
                    className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-50">
                        {getFileIcon(document.mime_type)}
                      </div>

                      <div className="min-w-0">
                        <p className="break-all text-sm font-medium text-gray-900">
                          {document.file_name}
                        </p>

                        <p className="mt-1 text-xs text-gray-500">
                          {formatFileSize(document.file_size)}
                          <span className="mx-1.5">·</span>
                          Uploaded {formatUploadDate(document.uploaded_at)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void openDocument(document, "preview")}
                        disabled={isActive}
                        className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isActive && activeAction === "preview" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                        Preview
                      </button>

                      <button
                        type="button"
                        onClick={() => void openDocument(document, "download")}
                        disabled={isActive}
                        className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isActive && activeAction === "download" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                        Download
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
