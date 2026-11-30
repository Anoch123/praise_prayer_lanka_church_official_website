"use client";

import { useState, type DragEvent } from "react";

import {
  useController,
  type Control,
  type FieldValues,
  type Path,
  type PathValue,
} from "react-hook-form";

import {
  ACCEPTED_FILE_TYPES,
  DOCUMENT_FIELDS,
  MAX_FILES_PER_FIELD,
  MAX_FILE_SIZE,
  MAX_FILE_SIZE_MB,
} from "@/lib/constants/helper_data";

type DocumentUploadProps<TInput extends FieldValues, TOutput> = {
  control: Control<TInput, unknown, TOutput>;
  name: Path<TInput>;
  label: string;
  disabled?: boolean;
};

const fileKey = (file: File) =>
  `${file.name}-${file.size}-${file.lastModified}`;

const formatSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export default function DocumentUpload<TInput extends FieldValues, TOutput>({
  control,
  name,
  label,
  disabled = false,
}: DocumentUploadProps<TInput, TOutput>) {
  const { field, fieldState } = useController({
    control,
    name,
    // Re-checks all document fields together, so the shared error clears.
    rules: {
      deps: DOCUMENT_FIELDS.map((item) => item.name) as string[] as Path<TInput>[],
    },
    // Starts as an empty list, so an untouched field still passes validation.
    defaultValue: [] as unknown as PathValue<TInput, Path<TInput>>,
  });
  const [isDragging, setIsDragging] = useState(false);
  const [rejected, setRejected] = useState<string[]>([]);

  const files = (field.value ?? []) as File[];
  const isFull = files.length >= MAX_FILES_PER_FIELD;
  const error = fieldState.error?.message;

  const addFiles = (incoming: File[]) => {
    const next = [...files];
    const problems: string[] = [];

    for (const file of incoming) {
      if (next.some((item) => fileKey(item) === fileKey(file))) continue;

      if (!ACCEPTED_FILE_TYPES.includes(file.type)) {
        problems.push(`${file.name}: only PDF, JPG or PNG files are allowed.`);
      } else if (file.size > MAX_FILE_SIZE) {
        problems.push(`${file.name}: larger than ${MAX_FILE_SIZE_MB} MB.`);
      } else if (next.length >= MAX_FILES_PER_FIELD) {
        problems.push(
          `${file.name}: limit of ${MAX_FILES_PER_FIELD} files reached.`,
        );
      } else {
        next.push(file);
      }
    }

    setRejected(problems);
    field.onChange(next);
  };

  const removeFile = (target: File) => {
    setRejected([]);
    field.onChange(files.filter((file) => file !== target));
  };

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setIsDragging(false);

    if (!disabled) addFiles(Array.from(event.dataTransfer.files));
  };

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[13px] font-bold text-[#1b2a41]">{label}</p>

      <label
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled && !isFull) setIsDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) {
            setIsDragging(false);
          }
        }}
        onDrop={handleDrop}
        className={`flex min-h-[118px] flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed px-4 py-4 text-center transition focus-within:ring-2 focus-within:ring-[#e8b923] ${
          isDragging
            ? "border-[#e8b923] bg-[#fdf6e0]"
            : error
              ? "border-red-300 bg-red-50"
              : "border-[#d9dfe9] bg-[#f8fafc]"
        } ${
          disabled || isFull
            ? "cursor-not-allowed opacity-60"
            : "cursor-pointer hover:border-[#1b2a41]"
        }`}
      >
        <input
          ref={field.ref}
          type="file"
          multiple
          accept={ACCEPTED_FILE_TYPES.join(",")}
          disabled={disabled || isFull}
          aria-label={label}
          aria-invalid={Boolean(error)}
          className="sr-only"
          onBlur={field.onBlur}
          onChange={(event) => {
            addFiles(Array.from(event.target.files ?? []));
            // Allows the same file to be picked again after removal.
            event.target.value = "";
          }}
        />

        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1b2a41] text-[#e8b923]">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden>
            <path
              d="M12 21V9m0 0l-4.5 4.5M12 9l4.5 4.5M4 4h16"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>

        <span className="text-[13px] font-bold text-[#1b2a41]">
          {isFull ? "File limit reached" : "Drop files here or browse"}
        </span>

        <span className="text-[11.5px] text-[#6b7686]">
          PDF, JPG or PNG · {MAX_FILE_SIZE_MB} MB each · up to{" "}
          {MAX_FILES_PER_FIELD}
        </span>
      </label>

      {files.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {files.map((file) => (
            <li
              key={fileKey(file)}
              className="flex items-center gap-3 rounded-md border border-[#d9dfe9] bg-white px-3 py-2"
            >
              <span className="rounded bg-[#e8b923] px-1.5 py-0.5 text-[10px] font-black uppercase text-[#1b2a41]">
                {file.type === "application/pdf" ? "PDF" : "IMG"}
              </span>

              <span className="min-w-0 flex-1 truncate text-[13px] text-[#1b2a41]">
                {file.name}
              </span>

              <span className="shrink-0 text-[11.5px] text-[#6b7686]">
                {formatSize(file.size)}
              </span>

              <button
                type="button"
                onClick={() => removeFile(file)}
                disabled={disabled}
                aria-label={`Remove ${file.name}`}
                className="shrink-0 rounded px-1.5 text-[18px] leading-none text-[#6b7686] transition hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {(error || rejected.length > 0) && (
        <div role="alert" className="text-xs text-red-600">
          {error && <p>{error}</p>}
          {rejected.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      )}
    </div>
  );
}