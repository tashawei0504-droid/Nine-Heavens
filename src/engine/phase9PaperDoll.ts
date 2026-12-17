import { AvatarGenes, Gender } from '../types/game';
import {
  OutfitPreset,
  PaperDollAssetPack,
  PaperDollLayerKey,
  ResolvedPaperDollLayer,
} from '../types/phase9';

/**
 * 胸像紙娃娃標準圖層順序（由底至頂）
 */
export const PAPER_DOLL_LAYER_ORDER: PaperDollLayerKey[] = [
  'backdrop',
  'backHair',
  'body',
  'outfit',
  'face',
  'brows',
  'eyes',
  'nose',
  'mouth',
  'accessory',
  'frontHair',
  'headwear',
];

export const DEFAULT_PAPER_DOLL_PACK_ID = 'default-svg-procedural';

/**
 * 預設程式化 SVG 素材包（確保所有既有人物與舊存檔外觀 100% 不變）
 */
export const DEFAULT_PAPER_DOLL_PACK: PaperDollAssetPack = {
  packId: DEFAULT_PAPER_DOLL_PACK_ID,
  name: '古風宣紙・程式化胸像（預設）',
  version: '1.0.0',
  description: '內建向量胸像紙娃娃圖層，完整相容所有舊角色基因。',
  layers: {},
};

/**
 * 內建 0 日換裝仙袍配色預設（僅變更服飾配色，不改動五官／臉型／髮色基因）
 */
export const OUTFIT_PRESETS: OutfitPreset[] = [
  { id: 'siming_crimson', name: '司命朱砂袍', robeColor: '#610E12', robeAccent: '#d4af37' },
  { id: 'yaochi_moon', name: '瑤池月白衫', robeColor: '#e8e4dc', robeAccent: '#7c9a82' },
  { id: 'xuanmen_jade', name: '玄門青玉袍', robeColor: '#2d5a4c', robeAccent: '#c8b273' },
  { id: 'zixia_cloud', name: '紫霞流雲衣', robeColor: '#5b3a66', robeAccent: '#e2c290' },
];

const assetPackRegistry = new Map<string, PaperDollAssetPack>([
  [DEFAULT_PAPER_DOLL_PACK.packId, DEFAULT_PAPER_DOLL_PACK],
]);

/**
 * 註冊可替換素材包（支援外部美術圖層包熱替換）
 */
export function registerPaperDollAssetPack(pack: PaperDollAssetPack): void {
  if (!pack.packId || !pack.packId.trim()) return;
  assetPackRegistry.set(pack.packId, pack);
}

/**
 * 解除註冊自訂素材包（不可移除預設包）
 */
export function unregisterPaperDollAssetPack(packId: string): boolean {
  if (packId === DEFAULT_PAPER_DOLL_PACK_ID) return false;
  return assetPackRegistry.delete(packId);
}

/**
 * 取得指定素材包，找不到時安全回退至預設包
 */
export function getPaperDollAssetPack(packId?: string): PaperDollAssetPack {
  if (packId && assetPackRegistry.has(packId)) {
    return assetPackRegistry.get(packId)!;
  }
  return DEFAULT_PAPER_DOLL_PACK;
}

/**
 * 列出所有已註冊素材包
 */
export function listPaperDollAssetPacks(): PaperDollAssetPack[] {
  return Array.from(assetPackRegistry.values());
}

function getSlotIdForLayer(layer: PaperDollLayerKey, genes: AvatarGenes, gender: Gender): string {
  switch (layer) {
    case 'backdrop':
      return 'default';
    case 'backHair':
      return `${gender}_hair_${genes.hairStyle}`;
    case 'body':
      return `${gender}_bust`;
    case 'outfit':
      return `${gender}_robe_${genes.robeColor.toLowerCase()}`;
    case 'face':
      return `${gender}_face_${genes.faceShape}`;
    case 'brows':
      return `brow_${genes.browShape}`;
    case 'eyes':
      return `eye_${genes.eyeShape}`;
    case 'nose':
      return `nose_${genes.noseShape}`;
    case 'mouth':
      return `mouth_${genes.mouthShape}`;
    case 'accessory':
      return `acc_${genes.accessory}`;
    case 'frontHair':
      return `${gender}_front_${genes.hairStyle}`;
    case 'headwear':
      return `${gender}_headwear_${genes.hairStyle}`;
  }
}

/**
 * 將既有 AvatarGenes 解析為 12 層有序胸像紙娃娃圖層：
 * - 若所選素材包（或單層覆蓋）有對應槽位，使用 custom-asset
 * - 否則安全回退至 procedural-svg，確保舊角色外觀完全不變
 */
export function resolvePaperDollLayers(
  genes: AvatarGenes,
  gender: Gender = 'female',
  options?: {
    packId?: string;
    layerAssetOverrides?: Partial<Record<PaperDollLayerKey, string>>;
  }
): ResolvedPaperDollLayer[] {
  const pack = getPaperDollAssetPack(options?.packId);
  const overrides = options?.layerAssetOverrides ?? {};

  return PAPER_DOLL_LAYER_ORDER.map((key, idx) => {
    const slotId = getSlotIdForLayer(key, genes, gender);
    const overrideUrl = overrides[key];
    if (overrideUrl) {
      return {
        key,
        zIndex: idx + 1,
        slotId,
        source: 'custom-asset',
        assetUrl: overrideUrl,
      };
    }

    const packLayerMap = pack.layers[key];
    const matchedSlot = packLayerMap?.[slotId] ?? packLayerMap?.default;
    if (matchedSlot && matchedSlot.assetUrl) {
      return {
        key,
        zIndex: matchedSlot.zIndex ?? idx + 1,
        slotId: matchedSlot.slotId || slotId,
        source: 'custom-asset',
        assetUrl: matchedSlot.assetUrl,
      };
    }

    return {
      key,
      zIndex: idx + 1,
      slotId,
      source: 'procedural-svg',
    };
  });
}

/**
 * 套用 0 日換裝服飾預設（僅更新 robeColor / robeAccent，不改動其餘既有五官基因）
 */
export function applyOutfitPreset(genes: AvatarGenes, presetId: string): AvatarGenes {
  const preset = OUTFIT_PRESETS.find((p) => p.id === presetId);
  if (!preset) return { ...genes };
  return {
    ...genes,
    robeColor: preset.robeColor,
    robeAccent: preset.robeAccent,
  };
}
