import React from 'react';
import { AvatarGenes, Gender } from '../types/game';
import { PaperDollLayerKey } from '../types/phase9';
import {
  DEFAULT_PAPER_DOLL_PACK_ID,
  getPaperDollAssetPack,
  resolvePaperDollLayers,
} from '../engine/phase9PaperDoll';
import { AvatarSvg } from './AvatarSvg';

export interface PaperDollBustProps {
  genes: AvatarGenes;
  gender?: Gender;
  size?: number;
  packId?: string;
  layerAssetOverrides?: Partial<Record<PaperDollLayerKey, string>>;
  className?: string;
}

/**
 * Phase 9 胸像紙娃娃渲染器：
 * - 預設以既有 AvatarSvg 為基礎，確保所有舊角色與舊存檔外觀 100% 不變
 * - 支援外部素材包或單層覆蓋（custom-asset），可無縫熱替換任意圖層
 */
export const PaperDollBust: React.FC<PaperDollBustProps> = ({
  genes,
  gender = 'female',
  size = 72,
  packId = DEFAULT_PAPER_DOLL_PACK_ID,
  layerAssetOverrides,
  className = '',
}) => {
  const activePack = getPaperDollAssetPack(packId);
  const resolvedLayers = resolvePaperDollLayers(genes, gender, {
    packId: activePack.packId,
    layerAssetOverrides,
  });
  const customLayers = resolvedLayers.filter(
    (layer) => layer.source === 'custom-asset' && Boolean(layer.assetUrl)
  );

  return (
    <div
      data-testid="paper-doll-bust"
      data-pack-id={activePack.packId}
      className={className}
      style={{
        position: 'relative',
        width: size,
        height: size,
        display: 'inline-block',
        flexShrink: 0,
      }}
    >
      <AvatarSvg genes={genes} gender={gender} size={size} />
      {customLayers.map((layer) => (
        <img
          key={layer.key}
          src={layer.assetUrl}
          alt={`paper-doll-${layer.key}`}
          data-layer={layer.key}
          data-slot-id={layer.slotId}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            pointerEvents: 'none',
            zIndex: layer.zIndex,
          }}
        />
      ))}
    </div>
  );
};
