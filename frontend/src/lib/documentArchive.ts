import JSZip from "jszip";

type ArchiveFile = { filename: string; bytes: ArrayBuffer };

const filenameKey = (name: string) => name.normalize("NFC").toLowerCase();

export async function createDocumentArchive(files: ArchiveFile[]) {
  const zip = new JSZip();
  // Reserve original names first, including names such as "Contract (2).pdf".
  const reserved = new Set(files.map(file => filenameKey(file.filename)));
  const nextSuffix = new Map<string, number>();
  for (const { filename, bytes } of files) {
    const key = filenameKey(filename);
    let name = filename;
    let suffix = nextSuffix.get(key) ?? 1;
    if (suffix > 1) {
      const dot = filename.lastIndexOf(".");
      const stem = dot > 0 ? filename.slice(0, dot) : filename;
      const extension = dot > 0 ? filename.slice(dot) : "";
      do {
        name = `${stem} (${suffix++})${extension}`;
      } while (reserved.has(filenameKey(name)));
      reserved.add(filenameKey(name));
    } else {
      suffix = 2;
    }
    nextSuffix.set(key, suffix);
    zip.file(name, bytes);
  }
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
