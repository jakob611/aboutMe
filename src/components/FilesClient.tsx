"use client";
import { SiteSection, useSiteContent } from "@/components/SiteContentProvider";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  Download,
  Upload,
  LockKeyhole,
  UnlockKeyhole,
  File as FileIcon,
  Trash2,
  Cloud,
  ArrowUpRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { Reveal } from "@/components/Reveal";
import type { Lang } from "@/lib/i18n";
import { formatBytes, formatDate } from "@/lib/utils";
import { FILE_UPLOAD_LIMIT, SINGLE_UPLOAD_LIMIT } from "@/lib/file-upload-limits";
import { FileUploadError, finishLargeFile, sendLargeFile, type PendingFileUpload } from "@/lib/file-upload-client";

type DbFile = {
  id: number;
  name: string;
  originalName: string;
  mimeType: string;
  size: number;
  description: string | null;
  createdAt: string | Date;
};
type DriveFile = {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  webContentLink?: string;
  thumbnailLink?: string;
};
type Props = { initialFiles: DbFile[]; lang: Lang; unavailable?: boolean };

// An empty upload is only an authentication probe when the server explicitly
// confirms the missing-file error. A rate limit or server error is never success.
export function isValidUploadPasswordProbe(status: number, body: unknown) {
  return (
    status === 400 &&
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    body.error === "No file provided"
  );
}

function safeWebUrl(value: string | undefined) {
  if (!value) return "";
  try {
    return ["https:", "http:"].includes(new URL(value).protocol) ? value : "";
  } catch {
    return "";
  }
}

export function FilesClient({
  initialFiles,
  lang,
  unavailable = false,
}: Props) {
  const content = useSiteContent();
  const t = content.translation(lang).files;
  const router = useRouter();
  const [files, setFiles] = useState(initialFiles);
  const [unlocked, setUnlocked] = useState(false);
  const [password, setPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<null | "ok" | "err" | "cancelled">(null);
  const [uploadError, setUploadError] = useState("");
  const [progress, setProgress] = useState<{ sent: number; total: number } | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [description, setDescription] = useState("");
  const [removingId, setRemovingId] = useState<number | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveFile[]>([]);
  const [driveConfigured, setDriveConfigured] = useState(false);
  const [driveUnavailable, setDriveUnavailable] = useState(false);
  const [pending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadController = useRef<AbortController | null>(null);
  const pendingUpload = useRef<{ file: File; description: string; upload: PendingFileUpload } | null>(null);
  const uploadCopy = lang === "sl" ? {
    progress: "Napredek nalaganja",
    finalizing: "Dokončujem nalaganje…",
    cancel: "Prekliči nalaganje",
    cancelled: "Nalaganje je preklicano.",
    finishAgain: "Deli so poslani. Za dokončanje znova izberi Naloži.",
  } : {
    progress: "Upload progress",
    finalizing: "Finishing upload…",
    cancel: "Cancel upload",
    cancelled: "Upload cancelled.",
    finishAgain: "The file parts were sent. Select Upload again to finish.",
  };
  const sizeLabel = (key: string) => content.text(lang, key)
    .replace(/\{limit\}|\b50(?=\s*MB\b)/g, String(FILE_UPLOAD_LIMIT / (1024 * 1024)));
  const limitedMessage =
    content.text(lang, "copy.8.1");
  const unavailableMessage =
    content.text(lang, "copy.8.2");
  const responseMessage = (status: number) =>
    status === 401
      ? t.wrongPassword
      : status === 429
        ? limitedMessage
        : unavailableMessage;

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch("/api/drive", { signal: controller.signal });
        const data = (await res.json()) as {
          configured?: boolean;
          files?: DriveFile[];
        };
        if (controller.signal.aborted) return;
        setDriveConfigured(data.configured === true);
        setDriveUnavailable(!res.ok);
        setDriveFiles(data.files ?? []);
      } catch {
        if (!controller.signal.aborted) setDriveConfigured(false);
      }
    })();
    return () => controller.abort();
  }, []);

  useEffect(() => () => uploadController.current?.abort(), []);

  const tryUnlock = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPwError(null);
    startTransition(async () => {
      try {
        const form = new FormData();
        form.append("password", password);
        const res = await fetch("/api/files", { method: "POST", body: form });
        const body: unknown = await res.json().catch(() => null);
        if (!isValidUploadPasswordProbe(res.status, body)) {
          setPwError(responseMessage(res.status));
          return;
        }
        setUnlocked(true);
      } catch {
        setPwError(unavailableMessage);
      }
    });
  };

  const upload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedFile || !password || unavailable || uploadController.current) return;
    if (selectedFile.size > FILE_UPLOAD_LIMIT) {
      setUploadError(sizeLabel("copy.8.3"));
      setUploadMsg("err");
      return;
    }
    const controller = new AbortController();
    uploadController.current = controller;
    setUploading(true);
    setUploadMsg(null);
    try {
      let data: { file?: DbFile };
      if (selectedFile.size > SINGLE_UPLOAD_LIMIT) {
        const previous = pendingUpload.current;
        let multipart = previous?.file === selectedFile && previous.description === description ? previous.upload : null;
        if (!multipart) {
          pendingUpload.current = null;
          setProgress({ sent: 0, total: selectedFile.size });
          multipart = await sendLargeFile(selectedFile, password, description, controller.signal, sent =>
            setProgress({ sent, total: selectedFile.size }),
          );
          pendingUpload.current = { file: selectedFile, description, upload: multipart };
        }
        setProgress({ sent: selectedFile.size, total: selectedFile.size });
        data = await finishLargeFile<DbFile>(multipart);
        pendingUpload.current = null;
      } else {
        const form = new FormData();
        form.append("password", password);
        form.append("file", selectedFile);
        form.append("description", description);
        const res = await fetch("/api/files", { method: "POST", body: form, signal: controller.signal });
        if (!res.ok) throw new FileUploadError(res.status);
        data = await res.json() as { file?: DbFile };
      }
      const file = data.file;
      if (!file) throw new Error("Missing uploaded file");
      setFiles(previous => [file, ...previous.filter(item => item.id !== file.id)]);
      setSelectedFile(null);
      setDescription("");
      setUploadMsg("ok");
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (error) {
      if (controller.signal.aborted) {
        setUploadMsg("cancelled");
      } else {
        if (error instanceof FileUploadError) {
          if (error.status < 500 && error.status !== 408) pendingUpload.current = null;
          if (error.status === 401) {
            setUnlocked(false);
            setPwError(t.wrongPassword);
          }
          setUploadError(error.status === 413 ? sizeLabel("copy.8.4")
            : pendingUpload.current ? uploadCopy.finishAgain : responseMessage(error.status));
        } else {
          setUploadError(pendingUpload.current ? uploadCopy.finishAgain : t.uploadError);
        }
        setUploadMsg("err");
      }
    } finally {
      uploadController.current = null;
      setProgress(null);
      setUploading(false);
    }
  };

  const remove = async (id: number) => {
    if (!password || removingId !== null) return;
    setRemovingId(id);
    setRemoveError(null);
    try {
      const res = await fetch(`/api/files?id=${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${password}` },
      });
      if (!res.ok) {
        setRemoveError(responseMessage(res.status));
        if (res.status === 401) {
          setUnlocked(false);
          setPwError(t.wrongPassword);
        }
        return;
      }
      setFiles((previous) => previous.filter((file) => file.id !== id));
    } catch {
      setRemoveError(
        content.text(lang, "copy.8.5"),
      );
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="mt-12 grid gap-10 lg:grid-cols-12 lg:gap-14">
      <div className="lg:col-span-7">
        <SiteSection name="files.downloads">
        <Reveal>
          <div className="mb-6 flex items-center justify-between gap-4 border-b border-white/10 pb-4">
            <h2 id="downloads" tabIndex={-1} className="text-xl font-medium tracking-tight">
              {t.downloadsTitle}
            </h2>
            {!unavailable && (
              <span className="font-mono text-xs text-[color:var(--color-fg-muted)]">
                {String(files.length).padStart(2, "0")}
              </span>
            )}
          </div>
        </Reveal>
        {unavailable ? (
          <Reveal>
            <div className="surface-panel rounded-2xl p-7 sm:p-9" role="status">
              <AlertCircle
                aria-hidden="true"
                size={22}
                className="mb-5 text-[color:var(--color-accent-2)]"
              />
              <h3 className="text-lg font-medium">
                {content.text(lang, "copy.8.6")}
              </h3>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-[color:var(--color-fg-muted)]">
                {content.text(lang, "copy.8.7")}
              </p>
              <button
                type="button"
                onClick={() => router.refresh()}
                className="btn-ghost mt-6 text-sm"
              >
                <RefreshCw aria-hidden="true" size={14} />
                {content.text(lang, "copy.8.8")}
              </button>
            </div>
          </Reveal>
        ) : files.length === 0 ? (
          <Reveal>
            <div className="surface-panel rounded-2xl p-7 sm:p-9">
              <FileIcon
                aria-hidden="true"
                size={24}
                className="mb-5 text-[color:var(--color-fg-muted)]"
              />
              <h3 className="text-lg font-medium">
                {content.text(lang, "copy.8.9")}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[color:var(--color-fg-muted)]">
                {content.text(lang, "copy.8.10")}
              </p>
            </div>
          </Reveal>
        ) : (
          <ul className="space-y-3">
            {files.map((file, index) => (
              <li key={file.id}>
                <Reveal delay={Math.min(index * 0.03, 0.2)}>
                  <div className="motion-card surface-panel flex flex-wrap items-center gap-4 rounded-xl p-5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/10">
                      <FileIcon
                        aria-hidden="true"
                        size={19}
                        className="text-[color:var(--color-accent-2)]"
                      />
                    </div>
                    <div className="min-w-0 flex-1 basis-36">
                      <h3 className="break-words text-sm font-medium">
                        {file.originalName}
                      </h3>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[color:var(--color-fg-muted)]">
                        <span>{formatBytes(file.size)}</span>
                        <span>{formatDate(file.createdAt, lang)}</span>
                      </div>
                      {file.description && (
                        <p className="mt-2 text-sm leading-relaxed text-[color:var(--color-fg-muted)]">
                          {file.description}
                        </p>
                      )}
                    </div>
                    <a
                      href={`/api/files/download?id=${file.id}`}
                      className="btn-ghost shrink-0 text-xs"
                      download
                    >
                      <Download aria-hidden="true" size={14} />
                      {t.download}
                      <span className="sr-only"> {file.originalName}</span>
                    </a>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
        )}

        </SiteSection>
        {driveConfigured && (
          <SiteSection name="files.drive"><section className="mt-12">
            <Reveal>
              <div className="mb-6 border-b border-white/10 pb-4">
                <p className="section-label mb-3">{content.text(lang, "copy.8.11")}</p>
                <h2 className="flex items-center gap-2 text-xl font-medium">
                  <Cloud aria-hidden="true" size={19} />
                  {t.driveTitle}
                </h2>
                <p className="mt-3 text-sm text-[color:var(--color-fg-muted)]">
                  {t.driveSubtitle}
                </p>
              </div>
            </Reveal>
            {driveUnavailable ? (
              <p
                role="status"
                className="surface-panel rounded-xl p-5 text-sm text-[color:var(--color-fg-muted)]"
              >
                {content.text(lang, "copy.8.12")}
              </p>
            ) : driveFiles.length === 0 ? (
              <p className="surface-panel rounded-xl p-5 text-sm text-[color:var(--color-fg-muted)]">
                {t.driveNotConfigured}
              </p>
            ) : (
              <ul className="space-y-3">
                {driveFiles.map((file, index) => {
                  const href =
                    safeWebUrl(file.webViewLink) ||
                    safeWebUrl(file.webContentLink);
                  const thumbnail = safeWebUrl(file.thumbnailLink);
                  return (
                    <li key={file.id}>
                      <Reveal delay={Math.min(index * 0.03, 0.2)}>
                        <div className="motion-card surface-panel flex flex-wrap items-center gap-4 rounded-xl p-5">
                          {thumbnail ? (
                            <img
                              src={thumbnail}
                              alt=""
                              width={44}
                              height={44}
                              loading="lazy"
                              className="h-11 w-11 rounded-lg object-cover"
                            />
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/10">
                              <FileIcon aria-hidden="true" size={19} />
                            </div>
                          )}
                          <div className="min-w-0 flex-1 basis-36">
                            <h3 className="break-words text-sm font-medium">
                              {file.name}
                            </h3>
                            <p className="mt-1 text-xs text-[color:var(--color-fg-muted)]">
                              {[
                                file.size ? formatBytes(Number(file.size)) : "",
                                file.modifiedTime
                                  ? formatDate(file.modifiedTime, lang)
                                  : "",
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                          {href && (
                            <a
                              href={href}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-ghost shrink-0 text-xs"
                            >
                              {t.driveOpen}
                              <ArrowUpRight aria-hidden="true" size={14} />
                              <span className="sr-only">
                                {content.text(lang, "copy.8.13")}
                              </span>
                            </a>
                          )}
                        </div>
                      </Reveal>
                    </li>
                  );
                })}
              </ul>
            )}
          </section></SiteSection>
        )}
      </div>

      <Reveal className="lg:col-span-5">
        <aside className="surface-panel rounded-2xl p-6 sm:p-8">
          <p className="section-label mb-5">
            {content.text(lang, "copy.8.14")}
          </p>
          <h2 id="uploads" tabIndex={-1} className="flex items-center gap-2 text-xl font-medium">
            {unlocked ? (
              <UnlockKeyhole aria-hidden="true" size={18} />
            ) : (
              <LockKeyhole aria-hidden="true" size={18} />
            )}
            {t.uploadTitle}
          </h2>
          <p className="mb-6 mt-3 text-sm leading-relaxed text-[color:var(--color-fg-muted)]">
            {t.uploadHint}
          </p>
          {!unlocked && <p className="mb-5 text-xs text-fg-muted">{sizeLabel("copy.8.16")}</p>}
          {unavailable && (
            <p className="mb-5 text-sm text-[color:var(--color-fg-muted)]">
              {content.text(lang, "copy.8.15")}
            </p>
          )}
          {!unlocked ? (
            <form onSubmit={tryUnlock} aria-busy={pending}>
              <fieldset
                disabled={pending || unavailable}
                className="min-w-0 space-y-4"
              >
                <label className="block">
                  <span className="mb-2 block text-sm">{t.password}</span>
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    className="input"
                  />
                </label>
                <button
                  type="submit"
                  disabled={pending || unavailable}
                  className="btn-primary w-full justify-center disabled:opacity-50"
                >
                  {pending ? (
                    <>
                      <Loader2
                        aria-hidden="true"
                        size={14}
                        className="animate-spin"
                      />
                      {content.translation(lang).common.loading}
                    </>
                  ) : (
                    t.unlock
                  )}
                </button>
              </fieldset>
              {pwError && (
                <p
                  role="alert"
                  className="mt-4 flex items-start gap-2 text-sm text-rose-300"
                >
                  <AlertCircle
                    aria-hidden="true"
                    size={15}
                    className="mt-0.5 shrink-0"
                  />
                  {pwError}
                </p>
              )}
            </form>
          ) : (
            <>
              <form onSubmit={upload} aria-busy={uploading}>
                <fieldset
                  disabled={uploading || unavailable}
                  className="min-w-0 space-y-4"
                >
                  <p className="flex items-center gap-2 text-xs text-emerald-300">
                    <CheckCircle2 aria-hidden="true" size={14} />
                    {t.unlocked}
                  </p>
                  <label className="block">
                    <span className="mb-2 block text-sm">{t.selectFile}</span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      required
                      onChange={(event) => {
                        pendingUpload.current = null;
                        setSelectedFile(event.target.files?.[0] ?? null);
                        setUploadMsg(null);
                      }}
                      className="input file:mr-3 file:rounded-md file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-xs file:text-[color:var(--color-fg)]"
                    />
                  </label>
                  <p className="text-xs text-[color:var(--color-fg-muted)]">
                    {selectedFile
                      ? `${selectedFile.name} · ${formatBytes(selectedFile.size)}`
                      : sizeLabel("copy.8.16")}
                  </p>
                  <label className="block">
                    <span className="mb-2 block text-sm">{t.description}</span>
                    <input
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      className="input"
                      maxLength={500}
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={uploading || unavailable || !selectedFile}
                    className="btn-primary w-full justify-center disabled:opacity-50"
                  >
                    {uploading ? (
                      <>
                        <Loader2
                          aria-hidden="true"
                          size={14}
                          className="animate-spin"
                        />
                        {progress && progress.sent === progress.total ? uploadCopy.finalizing : t.uploading}
                      </>
                    ) : (
                      <>
                        <Upload aria-hidden="true" size={14} />
                        {t.upload}
                      </>
                    )}
                  </button>
                </fieldset>
                {progress && (
                  <div className="mt-4 space-y-2">
                    <progress aria-label={uploadCopy.progress} className="block w-full accent-[color:var(--color-accent-2)]" value={progress.sent} max={progress.total} />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-fg-muted tabular-nums">{formatBytes(progress.sent)} / {formatBytes(progress.total)}</p>
                      {progress.sent < progress.total && (
                        <button className="btn-ghost text-sm" type="button" onClick={() => uploadController.current?.abort()}>
                          {uploadCopy.cancel}
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {uploadMsg === "cancelled" && <p role="status" className="mt-4 text-sm text-fg-muted">{uploadCopy.cancelled}</p>}
                {uploadMsg === "ok" && (
                  <p
                    role="status"
                    className="mt-4 flex items-start gap-2 text-sm text-emerald-300"
                  >
                    <CheckCircle2
                      aria-hidden="true"
                      size={15}
                      className="mt-0.5 shrink-0"
                    />
                    {t.uploadSuccess}
                  </p>
                )}
                {uploadMsg === "err" && (
                  <p
                    role="alert"
                    className="mt-4 flex items-start gap-2 text-sm text-rose-300"
                  >
                    <AlertCircle
                      aria-hidden="true"
                      size={15}
                      className="mt-0.5 shrink-0"
                    />
                    {uploadError}
                  </p>
                )}
              </form>
              <div className="mt-7 border-t border-white/10 pt-6">
                <h3 className="section-label mb-4">
                  {content.text(lang, "copy.8.17")}
                </h3>
                {files.length > 0 ? (
                  <ul className="max-h-64 space-y-2 overflow-auto">
                    {files.map((file) => (
                      <li
                        key={file.id}
                        className="flex items-center gap-3 text-sm"
                      >
                        <span className="min-w-0 flex-1 truncate">
                          {file.originalName}
                        </span>
                        <button
                          type="button"
                          onClick={() => remove(file.id)}
                          disabled={removingId !== null || unavailable}
                          className="rounded-md p-2 text-rose-300 transition-colors hover:bg-white/5 disabled:opacity-40"
                          aria-label={`${content.text(lang, "copy.8.18")} ${file.originalName}`}
                        >
                          {removingId === file.id ? (
                            <Loader2
                              aria-hidden="true"
                              size={14}
                              className="animate-spin"
                            />
                          ) : (
                            <Trash2 aria-hidden="true" size={14} />
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-[color:var(--color-fg-muted)]">
                    {t.noFiles}
                  </p>
                )}
                {removeError && (
                  <p role="alert" className="mt-4 text-sm text-rose-300">
                    {removeError}
                  </p>
                )}
              </div>
            </>
          )}
        </aside>
      </Reveal>
    </div>
  );
}
