import { afterEach, describe, expect, it } from 'vitest';
import { AvatarGenes } from '../types/game';
import {
  applyOutfitPreset,
  DEFAULT_PAPER_DOLL_PACK_ID,
  getPaperDollAssetPack,
  listPaperDollAssetPacks,
  PAPER_DOLL_LAYER_ORDER,
  registerPaperDollAssetPack,
  resolvePaperDollLayers,
  unregisterPaperDollAssetPack,
} from './phase9PaperDoll';

const LEGACY_GENES: AvatarGenes = {
  faceShape: 1,
  skinColor: '#fce5d4',
  hairStyle: 2,
  hairColor: '#231f20',
  eyeShape: 0,
  eyeColor: '#3a2d28',
  browShape: 0,
  noseShape: 0,
  mouthShape: 2,
  lipColor: '#c95f63',
  robeColor: '#610E12',
  robeAccent: '#d4af37',
  accessory: 1,
};

describe('Phase 9 胸像紙娃娃引擎（素材可替換、舊角色不變）', () => {
  afterEach(() => {
    unregisterPaperDollAssetPack('test-custom-pack');
  });

  it('預設素材包應回傳完整 12 層有序圖層且全數維持 procedural-svg（舊角色不變）', () => {
    const layers = resolvePaperDollLayers(LEGACY_GENES, 'female');
    expect(layers).toHaveLength(PAPER_DOLL_LAYER_ORDER.length);
    expect(layers.map((l) => l.key)).toEqual(PAPER_DOLL_LAYER_ORDER);
    expect(layers.every((l) => l.source === 'procedural-svg')).toBe(true);
  });

  it('註冊自訂素材包後可替換指定圖層，未覆蓋圖層安全回退至 procedural-svg', () => {
    registerPaperDollAssetPack({
      packId: 'test-custom-pack',
      name: '測試工筆素材包',
      version: '0.1.0',
      layers: {
        headwear: {
          female_headwear_2: {
            slotId: 'female_headwear_2',
            label: '金步搖',
            assetUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"/>',
          },
        },
      },
    });

    expect(listPaperDollAssetPacks().some((p) => p.packId === 'test-custom-pack')).toBe(true);
    const layers = resolvePaperDollLayers(LEGACY_GENES, 'female', { packId: 'test-custom-pack' });
    const headwear = layers.find((l) => l.key === 'headwear');
    const face = layers.find((l) => l.key === 'face');
    expect(headwear?.source).toBe('custom-asset');
    expect(headwear?.assetUrl).toContain('data:image/svg+xml');
    expect(face?.source).toBe('procedural-svg');
  });

  it('未知素材包 ID 應安全回退至預設包，不可拋錯', () => {
    const pack = getPaperDollAssetPack('non-existent-pack');
    expect(pack.packId).toBe(DEFAULT_PAPER_DOLL_PACK_ID);
    const layers = resolvePaperDollLayers(LEGACY_GENES, 'male', { packId: 'non-existent-pack' });
    expect(layers).toHaveLength(PAPER_DOLL_LAYER_ORDER.length);
    expect(layers.every((l) => l.source === 'procedural-svg')).toBe(true);
  });

  it('套用 0 日換裝預設僅變更服飾配色，不改動既有人物五官／髮型基因', () => {
    const updated = applyOutfitPreset(LEGACY_GENES, 'yaochi_moon');
    expect(updated.robeColor).toBe('#e8e4dc');
    expect(updated.robeAccent).toBe('#7c9a82');
    expect(updated.faceShape).toBe(LEGACY_GENES.faceShape);
    expect(updated.hairStyle).toBe(LEGACY_GENES.hairStyle);
    expect(updated.eyeShape).toBe(LEGACY_GENES.eyeShape);
    expect(updated.accessory).toBe(LEGACY_GENES.accessory);
  });
});
