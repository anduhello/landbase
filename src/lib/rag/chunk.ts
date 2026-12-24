export function chunk(
  body: string,
  file: string,
  size = 512,
  overlap = 50,
  prefix = true,
) {
  if (
    !Number.isInteger(size) ||
    size < 64 ||
    size > 2048 ||
    !Number.isInteger(overlap) ||
    overlap < 0 ||
    overlap >= size - 15
  )
    throw Error("提示：块长 64–2048，重叠至少比块长小 16");
  return body.split(/(?=^#{1,6}\s+)/m).flatMap((part) => {
    const raw = part.trim(),
      title = raw.match(/^#+\s+(.+)/)?.[1] || "";
    if (!raw || (title && raw.split("\n").length === 1)) return [];
    const tag =
      prefix && title
        ? title.slice(0, Math.min(64, size - overlap - 16)) + "｜"
        : "";
    const out = [];
    for (let i = 0; i < raw.length; i += size - tag.length - overlap) {
      out.push({
        content: tag + raw.slice(i, i + size - tag.length),
        source_label:
          file + " · " + (title || "正文") + " #" + (out.length + 1),
      });
      if (i + size - tag.length >= raw.length) break;
    }
    return out;
  });
}
