/**
 * In-browser asset Blob registry.
 *
 * AssetItem stored in localStorage only has metadata (name, size, format).
 * This module keeps the actual File/Blob alive for the session so FFmpeg
 * can read the bytes when execution starts.
 */

const assetBlobMap = new Map<string, { blob: Blob; name: string }>();

export function registerAssetBlob(id: string, blob: Blob, name: string): void {
  assetBlobMap.set(id, { blob, name });
}

export function getAssetBlob(
  id: string,
): { blob: Blob; name: string } | undefined {
  return assetBlobMap.get(id);
}

export async function assetToUint8Array(blob: Blob): Promise<Uint8Array> {
  const arrayBuffer = await blob.arrayBuffer();
  return new Uint8Array(arrayBuffer);
}

export function createObjectURL(blob: Blob): string {
  return URL.createObjectURL(blob);
}

export function revokeObjectURL(url: string): void {
  URL.revokeObjectURL(url);
}
