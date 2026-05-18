import { assetToUint8Array, getAssetBlob, registerAssetBlob } from './asset-file';
import { isElectronRuntime, readSourceBinary, registerSourcePath } from './desktop-runtime';
import type { AssetItem, ValidationIssue, WorkflowNode } from '../types/workflow';

export function hasAssetSessionBlob(assetId: string) {
  return Boolean(getAssetBlob(assetId));
}

export async function primeAssetSource(asset: AssetItem) {
  if (!asset.filePath || !isElectronRuntime()) {
    return false;
  }

  try {
    return await registerSourcePath(asset.filePath);
  } catch {
    return false;
  }
}

export async function primeAssetSources(assets: AssetItem[]) {
  const uniquePaths = Array.from(
    new Set(
      assets
        .map((asset) => asset.filePath)
        .filter((filePath): filePath is string => Boolean(filePath)),
    ),
  );

  for (const filePath of uniquePaths) {
    try {
      await registerSourcePath(filePath);
    } catch {
      // Ignore failed registrations; validation will surface unusable assets later.
    }
  }
}

export async function canResolveAssetSource(asset: AssetItem) {
  if (hasAssetSessionBlob(asset.id)) {
    return true;
  }

  if (asset.filePath && isElectronRuntime()) {
    return primeAssetSource(asset);
  }

  return false;
}

export async function ensureAssetSessionBlob(asset: AssetItem) {
  if (hasAssetSessionBlob(asset.id)) {
    return true;
  }

  if (!asset.filePath || !isElectronRuntime()) {
    return false;
  }

  const allowed = await primeAssetSource(asset);
  if (!allowed) {
    return false;
  }

  const bytes = await readSourceBinary(asset.filePath);
  const stableBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  registerAssetBlob(asset.id, new Blob([stableBuffer]), asset.name);
  return true;
}

export async function resolveAssetBytes(asset: AssetItem | null | undefined) {
  if (!asset) {
    return null;
  }

  const ready = await ensureAssetSessionBlob(asset);
  if (!ready) {
    return null;
  }

  const blobData = getAssetBlob(asset.id);
  if (!blobData) {
    return null;
  }

  return assetToUint8Array(blobData.blob);
}

export async function createAssetPreviewUrl(asset: AssetItem | null | undefined) {
  if (!asset) {
    return null;
  }

  const ready = await ensureAssetSessionBlob(asset);
  if (!ready) {
    return null;
  }

  const blobData = getAssetBlob(asset.id);
  if (!blobData) {
    return null;
  }

  return URL.createObjectURL(blobData.blob);
}

export async function validateAssetReadiness(
  nodes: WorkflowNode[],
  assets: AssetItem[],
): Promise<ValidationIssue[]> {
  const issues: ValidationIssue[] = [];

  for (const node of nodes) {
    if (node.data.kind !== 'videoInput') {
      continue;
    }

    const assetId = node.data.config['assetId'];
    if (typeof assetId !== 'string' || !assetId) {
      continue;
    }

    const asset = assets.find((item) => item.id === assetId);
    if (!asset) {
      continue;
    }

    const available = await canResolveAssetSource(asset);
    if (!available) {
      issues.push({
        nodeId: node.id,
        level: 'error',
        message: `素材 ${asset.name} 在当前会话不可用，请重新导入后再运行。`,
      });
    }
  }

  return issues;
}
