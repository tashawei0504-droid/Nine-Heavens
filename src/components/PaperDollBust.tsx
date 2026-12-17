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
 * - 依 12 層標準順序逐層選用自訂素材（<image data-layer=...>）或內建 SVG 圖層
 * - 自訂素材真正取代對應原圖層（而非疊加在原圖層上），缺素材時安全回退至內建 SVG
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
      <AvatarSvg
        genes={genes}
        gender={gender}
        size={size}
        resolvedLayers={resolvedLayers}
      />
    </div>
  );
};
