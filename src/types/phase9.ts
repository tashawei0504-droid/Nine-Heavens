export type PaperDollLayerKey =
  | 'backdrop'
  | 'backHair'
  | 'body'
  | 'outfit'
  | 'face'
  | 'brows'
  | 'eyes'
  | 'nose'
  | 'mouth'
  | 'accessory'
  | 'frontHair'
  | 'headwear';

export interface PaperDollAssetSlot {
  slotId: string;
  label: string;
  assetUrl: string;
  zIndex?: number;
}

export interface PaperDollAssetPack {
  packId: string;
  name: string;
  version: string;
  description?: string;
  layers: Partial<Record<PaperDollLayerKey, Record<string, PaperDollAssetSlot>>>;
}

export interface ResolvedPaperDollLayer {
  key: PaperDollLayerKey;
  zIndex: number;
  slotId: string;
  source: 'procedural-svg' | 'custom-asset';
  assetUrl?: string;
}

export interface OutfitPreset {
  id: string;
  name: string;
  robeColor: string;
  robeAccent: string;
}
