export type ValidateOk = { ok: true };
export type ValidateFail = { ok: false; reason: string };
export type ValidateResult = ValidateOk | ValidateFail;

export type ValidateOptions = {
  /** Max file size in MB. Default: 100 */
  maxMB?: number;
  /**
   * Allowed audio extensions (fallback when file.type is empty).
   * Default: ["mp3","wav","m4a"]
   */
  allowedAudioExt?: string[];
  /**
   * Allowed video extensions (fallback when file.type is empty).
   * Default: common container list (mp4,mov,mkv,webm,m4v,avi)
   */
  allowedVideoExt?: string[];
};

/**
 * 0.1 判斷是否為影片（走抽音訊流程）
 */
export function isVideoFile(file: File): boolean {
  // Prefer MIME type when available
  if (file.type) return file.type.startsWith("video/");

  // Fallback: infer from file extension when MIME missing (rare but happens)
  const ext = getFileExtLower(file.name);
  const videoExts = new Set(["mp4", "mov", "mkv", "webm", "m4v", "avi"]);
  return ext ? videoExts.has(ext) : false;
}

/**
 * 0.2 檢查檔案類型/大小上限/是否允許（音訊或影片）
 */
export function validateFile(file: File, opts: ValidateOptions = {}): ValidateResult {
  const maxMB = opts.maxMB ?? 100;
  const allowedAudioExt = (opts.allowedAudioExt ?? ["mp3", "wav", "m4a"]).map((s) => s.toLowerCase());
  const allowedVideoExt = (opts.allowedVideoExt ?? ["mp4", "mov", "mkv", "webm", "m4v", "avi"]).map((s) =>
    s.toLowerCase()
  );

  // Basic sanity
  if (!file) return { ok: false, reason: "未選擇檔案" };
  if (!file.name) return { ok: false, reason: "檔名異常（缺少檔名）" };

  // Size guard
  const sizeMB = file.size / (1024 * 1024);
  if (Number.isFinite(sizeMB) && sizeMB > maxMB) {
    return { ok: false, reason: `檔案過大：${sizeMB.toFixed(1)}MB（上限 ${maxMB}MB）` };
  }

  // Type allowlist
  const mime = file.type || "";
  const ext = getFileExtLower(file.name);

  const isAudioMime = mime.startsWith("audio/");
  const isVideoMime = mime.startsWith("video/");

  // If MIME is present, trust it first
  if (mime) {
    if (isAudioMime || isVideoMime) return { ok: true };
    // e.g. application/octet-stream or others → fallback to extension check
  }

  // Fallback by extension (handles empty/unknown MIME types)
  if (!ext) {
    return {
      ok: false,
      reason: "無法判斷檔案格式（缺少副檔名）。請改用 mp3 / wav / m4a 或常見影片格式。",
    };
  }

  if (allowedAudioExt.includes(ext) || allowedVideoExt.includes(ext)) {
    return { ok: true };
  }

  return {
    ok: false,
    reason: `不支援的檔案格式：.${ext}（支援：${allowedAudioExt
      .map((x) => "." + x)
      .join(", ")}，以及影片：${allowedVideoExt.map((x) => "." + x).join(", ")}）`,
  };
}

export function isValidateFail(result: ValidateResult): result is ValidateFail {
  return !result.ok;
}

/* ------------------------- helpers ------------------------- */

function getFileExtLower(name: string): string | null {
  const i = name.lastIndexOf(".");
  if (i <= 0 || i === name.length - 1) return null;
  return name.slice(i + 1).toLowerCase();
}
