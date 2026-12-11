/**
 * Resolve an Internet Archive identifier to a playable video URL.
 *
 * Asks the Archive's metadata API for the item's files and picks the smallest
 * browser-friendly MP4. Results are cached for the session. If the metadata call
 * fails, falls back to the conventional "<id>_512kb.mp4" derivative name.
 */

interface ArchiveFile {
  name: string;
  format?: string;
  size?: string;
}

const cache = new Map<string, Promise<string>>();

const PREFERENCE = [
  (f: ArchiveFile) => f.name.endsWith('_512kb.mp4'),
  (f: ArchiveFile) => f.name.endsWith('.ia.mp4'),
  (f: ArchiveFile) => f.format === 'h.264' || f.format === 'h.264 IA',
  (f: ArchiveFile) => f.name.endsWith('.mp4'),
];

export function downloadUrl(id: string, file: string): string {
  return `https://archive.org/download/${encodeURIComponent(id)}/${encodeURIComponent(file)}`;
}

export function fallbackUrl(id: string): string {
  return downloadUrl(id, `${id}_512kb.mp4`);
}

export function pickFile(files: ArchiveFile[]): ArchiveFile | undefined {
  for (const test of PREFERENCE) {
    const hits = files.filter(test).sort((a, b) => Number(a.size ?? 0) - Number(b.size ?? 0));
    if (hits.length) return hits[0];
  }
  return undefined;
}

export function resolveVideo(id: string): Promise<string> {
  let p = cache.get(id);
  if (!p) {
    p = fetch(`https://archive.org/metadata/${encodeURIComponent(id)}/files`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`metadata ${r.status}`))))
      .then((j: { result?: ArchiveFile[] }) => {
        const f = pickFile(j.result ?? []);
        return f ? downloadUrl(id, f.name) : fallbackUrl(id);
      })
      .catch(() => fallbackUrl(id));
    cache.set(id, p);
  }
  return p;
}

export function detailsUrl(id: string): string {
  return `https://archive.org/details/${encodeURIComponent(id)}`;
}
