import React from 'react';
import { AvatarGenes, Gender } from '../types/game';
import { PaperDollLayerKey, ResolvedPaperDollLayer } from '../types/phase9';

interface AvatarSvgProps {
  genes: AvatarGenes;
  gender?: Gender;
  size?: number;
  className?: string;
  resolvedLayers?: ResolvedPaperDollLayer[];
}

export const AvatarSvg: React.FC<AvatarSvgProps> = ({
  genes,
  gender = 'female',
  size = 72,
  className = '',
  resolvedLayers,
}) => {
  const {
    faceShape,
    skinColor,
    hairStyle,
    hairColor,
    eyeShape,
    eyeColor,
    browShape,
    noseShape,
    mouthShape,
    lipColor,
    robeColor,
    robeAccent,
    accessory,
  } = genes;

  const isMale = gender === 'male';

  // 臉型路徑（男性下顎較分明，女性較柔和）
  const renderFace = () => {
    if (isMale) {
      return faceShape % 2 === 0 ? (
        <path
          d="M 29 44 Q 29 27 50 27 Q 71 27 71 44 L 69 65 Q 62 79 50 82 Q 38 79 31 65 Z"
          fill={skinColor}
        />
      ) : (
        <path
          d="M 30 43 Q 30 26 50 26 Q 70 26 70 43 L 68 67 Q 58 80 50 82 Q 42 80 32 67 Z"
          fill={skinColor}
        />
      );
    }
    switch (faceShape) {
      case 0: // 鵝蛋臉
        return <ellipse cx="50" cy="54" rx="21.5" ry="25.5" fill={skinColor} />;
      case 1: // 瓜子臉
        return (
          <path
            d="M 28 46 Q 28 28 50 28 Q 72 28 72 46 Q 70 67 50 80 Q 30 67 28 46 Z"
            fill={skinColor}
          />
        );
      case 2: // 圓潤臉
        return <ellipse cx="50" cy="55" rx="23.5" ry="23.5" fill={skinColor} />;
      default: // 清秀長臉
        return (
          <path
            d="M 30 45 Q 30 28 50 28 Q 70 28 70 45 Q 68 68 50 81 Q 32 68 30 45 Z"
            fill={skinColor}
          />
        );
    }
  };

  // 後髮層（純粹後髮與髮髻，不含頭飾）
  const renderBackHair = () => {
    if (isMale) {
      return (
        <g>
          <rect x="40" y="9" width="20" height="12" rx="4" fill={hairColor} />
          {hairStyle === 3 ? (
            <path d="M 26 46 Q 26 22 50 20 Q 74 22 74 46 L 73 78 L 27 78 Z" fill={hairColor} />
          ) : (
            <path d="M 24 44 Q 24 20 50 19 Q 76 20 76 44 L 80 96 L 20 96 Z" fill={hairColor} />
          )}
        </g>
      );
    }

    switch (hairStyle) {
      case 1: // 雙環髻後髮
        return (
          <g>
            <circle cx="24" cy="26" r="10.5" fill={hairColor} />
            <circle cx="76" cy="26" r="10.5" fill={hairColor} />
            <path d="M 24 44 Q 24 20 50 18 Q 76 20 76 44 L 78 92 L 22 92 Z" fill={hairColor} />
          </g>
        );
      case 2: // 仙氣半束後髮
        return (
          <g>
            <ellipse cx="50" cy="17" rx="13" ry="8" fill={hairColor} />
            <path d="M 23 44 Q 22 20 50 19 Q 78 20 77 44 L 83 96 L 17 96 Z" fill={hairColor} />
          </g>
        );
      case 4: // 溫婉低盤後髮
        return (
          <g>
            <ellipse cx="50" cy="70" rx="29" ry="16" fill={hairColor} />
            <path d="M 25 46 Q 25 20 50 19 Q 75 20 75 46 L 73 72 L 27 72 Z" fill={hairColor} />
          </g>
        );
      default: // 長直披髮
        return (
          <g>
            <path d="M 22 44 Q 20 20 50 18 Q 80 20 78 44 L 84 96 L 16 96 Z" fill={hairColor} />
          </g>
        );
    }
  };

  // 獨立頭飾層（男仙玉冠髮簪、女仙步搖金簪珠花；替換 headwear 時可完整取代不殘留）
  const renderHeadwear = () => {
    if (isMale) {
      return (
        <g>
          <rect x="39" y="15" width="22" height="5" rx="2" fill={robeAccent} />
          <circle cx="50" cy="17.5" r="2.2" fill="#a63434" />
          <line x1="33" y1="17" x2="67" y2="17" stroke="#d4af37" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );
    }

    switch (hairStyle) {
      case 1: // 雙環髻步搖
        return (
          <g>
            <circle cx="24" cy="26" r="3" fill={robeAccent} />
            <circle cx="76" cy="26" r="3" fill={robeAccent} />
            <line x1="20" y1="36" x2="20" y2="48" stroke="#d4af37" strokeWidth="1.2" />
            <circle cx="20" cy="49" r="1.8" fill="#c93b3b" />
            <line x1="80" y1="36" x2="80" y2="48" stroke="#d4af37" strokeWidth="1.2" />
            <circle cx="80" cy="49" r="1.8" fill="#c93b3b" />
          </g>
        );
      case 2: // 仙氣半束金簪
        return (
          <g>
            <line x1="34" y1="15" x2="68" y2="21" stroke="#d4af37" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="68" cy="21" r="2.5" fill="#c93b3b" />
          </g>
        );
      case 4: // 溫婉低盤髮飾
        return <circle cx="72" cy="30" r="3.5" fill={robeAccent} />;
      default: // 長直披髮珠花
        return <circle cx="30" cy="28" r="3" fill={robeAccent} />;
    }
  };

  // 前髮 / 劉海
  const renderFrontHair = () => {
    if (isMale) {
      return (
        <path
          d="M 27 42 Q 30 21 50 21 Q 70 21 73 42 Q 61 28 50 30 Q 39 28 27 42 Z"
          fill={hairColor}
        />
      );
    }
    return (
      <path
        d="M 26 45 Q 30 21 50 21 Q 70 21 74 45 Q 64 33 50 36 Q 36 33 26 45 Z"
        fill={hairColor}
      />
    );
  };

  // 眉毛
  const renderBrows = () => {
    const stroke = hairColor;
    if (isMale) {
      return (
        <g stroke={stroke} strokeWidth="2.3" fill="none" strokeLinecap="round">
          <path d="M 33 46 L 45 43" />
          <path d="M 67 46 L 55 43" />
        </g>
      );
    }
    switch (browShape) {
      case 0:
        return (
          <g stroke={stroke} strokeWidth="1.4" fill="none" strokeLinecap="round">
            <path d="M 34 45 Q 40 42 45 45" />
            <path d="M 55 45 Q 60 42 66 45" />
          </g>
        );
      default:
        return (
          <g stroke={stroke} strokeWidth="1.4" fill="none" strokeLinecap="round">
            <path d="M 34 46 Q 39 44 45 45" />
            <path d="M 55 45 Q 61 44 66 46" />
          </g>
        );
    }
  };

  // 眼睛（女仙加長睫毛與眼尾微勾）
  const renderEyes = () => {
    const lashExtra = !isMale;
    switch (eyeShape) {
      case 0: // 丹鳳眼
        return (
          <g>
            <path d="M 34 52 Q 40 48 45 52 Q 40 55 34 52 Z" fill="#fff" />
            <circle cx="40" cy="52" r="2.6" fill={eyeColor} />
            <circle cx="40.8" cy="51.2" r="0.8" fill="#fff" />
            <path d="M 32.5 51.5 Q 40 47.5 46 51" stroke="#2c2420" strokeWidth={lashExtra ? '1.6' : '1.3'} fill="none" />

            <path d="M 55 52 Q 60 48 66 52 Q 60 55 55 52 Z" fill="#fff" />
            <circle cx="60" cy="52" r="2.6" fill={eyeColor} />
            <circle cx="60.8" cy="51.2" r="0.8" fill="#fff" />
            <path d="M 54 51 Q 60 47.5 67.5 51.5" stroke="#2c2420" strokeWidth={lashExtra ? '1.6' : '1.3'} fill="none" />
          </g>
        );
      case 1: // 杏眼
        return (
          <g>
            <ellipse cx="40" cy="52" rx="4.4" ry="3.5" fill="#fff" />
            <circle cx="40" cy="52" r="2.8" fill={eyeColor} />
            <circle cx="41" cy="51" r="1" fill="#fff" />
            <path d="M 34.5 51 Q 40 47 45.5 51" stroke="#2c2420" strokeWidth={lashExtra ? '1.7' : '1.4'} fill="none" />

            <ellipse cx="60" cy="52" rx="4.4" ry="3.5" fill="#fff" />
            <circle cx="60" cy="52" r="2.8" fill={eyeColor} />
            <circle cx="61" cy="51" r="1" fill="#fff" />
            <path d="M 54.5 51 Q 60 47 65.5 51" stroke="#2c2420" strokeWidth={lashExtra ? '1.7' : '1.4'} fill="none" />
          </g>
        );
      default: // 桃花眼 / 冷眼
        return (
          <g>
            <path d="M 34 52 Q 40 49 45 52.5 Q 40 55 34 52 Z" fill="#fff" />
            <circle cx="40" cy="52" r="2.5" fill={eyeColor} />
            <circle cx="40.8" cy="51.2" r="0.8" fill="#fff" />
            <path d="M 33 51.5 Q 40 48 46 52" stroke="#2c2420" strokeWidth={lashExtra ? '1.6' : '1.3'} fill="none" />

            <path d="M 55 52.5 Q 60 49 66 52 Q 60 55 55 52.5 Z" fill="#fff" />
            <circle cx="60" cy="52" r="2.5" fill={eyeColor} />
            <circle cx="60.8" cy="51.2" r="0.8" fill="#fff" />
            <path d="M 54 52 Q 60 48 67 51.5" stroke="#2c2420" strokeWidth={lashExtra ? '1.6' : '1.3'} fill="none" />
          </g>
        );
    }
  };

  // 鼻子
  const renderNose = () => {
    if (isMale) {
      return <path d="M 50 52 L 50 61 L 52 61" stroke="#ad7c66" strokeWidth="1.3" fill="none" />;
    }
    return noseShape === 0 ? (
      <path d="M 50 56 L 49 61 Q 50 62 51 61" stroke="#b5836d" strokeWidth="1.1" fill="none" />
    ) : (
      <path d="M 48.5 60 Q 50 62 51.5 60" stroke="#b5836d" strokeWidth="1.1" fill="none" />
    );
  };

  // 嘴巴
  const renderMouth = () => {
    if (isMale) {
      return mouthShape % 2 === 0 ? (
        <path d="M 44 68 L 56 68" stroke="#a66862" strokeWidth="1.8" strokeLinecap="round" />
      ) : (
        <path d="M 44 68 Q 51 69.5 57 66.5" stroke="#a66862" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      );
    }
    return mouthShape % 2 === 0 ? (
      <path d="M 45 67 Q 50 71.5 55 67 Q 50 68.5 45 67 Z" fill={lipColor} stroke={lipColor} strokeWidth="0.8" />
    ) : (
      <path d="M 44.5 67.5 Q 50 71 55.5 67.5" stroke={lipColor} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    );
  };

  // 額飾
  const renderAccessory = () => {
    switch (accessory) {
      case 1: // 額間花鈿
        return (
          <g fill="#c93b3b">
            <path d="M 50 36 L 52 40 L 50 43 L 48 40 Z" />
            <circle cx="46.5" cy="40" r="1" />
            <circle cx="53.5" cy="40" r="1" />
          </g>
        );
      case 2: // 雲紋抹額
        return (
          <g>
            <path d="M 28 38 Q 50 34 72 38 L 72 41 Q 50 37 28 41 Z" fill={robeAccent} opacity="0.92" />
            <circle cx="50" cy="37.5" r="2.2" fill="#f7e7c4" />
          </g>
        );
      case 3: // 淚痣
        return <circle cx="63" cy="57" r="1.1" fill="#4a2c2a" />;
      case 4: // 硃砂眉心點
        return <circle cx="50" cy="41" r="1.5" fill="#c93b3b" />;
      default:
        return null;
    }
  };

  const renderProceduralLayer = (key: PaperDollLayerKey) => {
    switch (key) {
      case 'backdrop':
        return null;
      case 'backHair':
        return <g key="backHair" data-layer="backHair" data-source="procedural-svg">{renderBackHair()}</g>;
      case 'body':
        return (
          <g key="body" data-layer="body" data-source="procedural-svg">
            <rect x={isMale ? 42 : 44} y="73" width={isMale ? 16 : 12} height="14" fill={skinColor} />
          </g>
        );
      case 'outfit':
        return (
          <g key="outfit" data-layer="outfit" data-source="procedural-svg">
            <path
              d={isMale ? 'M 10 100 Q 18 81 42 81 L 58 81 Q 82 81 90 100 Z' : 'M 17 100 Q 24 82 44 81 L 56 81 Q 76 82 83 100 Z'}
              fill={robeColor}
            />
            <path d="M 41 81 L 52 98 L 58 81" fill="none" stroke={robeAccent} strokeWidth="3.2" />
            <path d="M 59 81 L 47 99" fill="none" stroke={robeAccent} strokeWidth="2.4" />
          </g>
        );
      case 'face':
        return (
          <g key="face" data-layer="face" data-source="procedural-svg">
            {renderFace()}
            {!isMale && (
              <>
                <ellipse cx="36" cy="59" rx="4.8" ry="2.2" fill="#e89a93" opacity="0.34" />
                <ellipse cx="64" cy="59" rx="4.8" ry="2.2" fill="#e89a93" opacity="0.34" />
              </>
            )}
          </g>
        );
      case 'brows':
        return <g key="brows" data-layer="brows" data-source="procedural-svg">{renderBrows()}</g>;
      case 'eyes':
        return <g key="eyes" data-layer="eyes" data-source="procedural-svg">{renderEyes()}</g>;
      case 'nose':
        return <g key="nose" data-layer="nose" data-source="procedural-svg">{renderNose()}</g>;
      case 'mouth':
        return <g key="mouth" data-layer="mouth" data-source="procedural-svg">{renderMouth()}</g>;
      case 'accessory':
        return <g key="accessory" data-layer="accessory" data-source="procedural-svg">{renderAccessory()}</g>;
      case 'frontHair':
        return <g key="frontHair" data-layer="frontHair" data-source="procedural-svg">{renderFrontHair()}</g>;
      case 'headwear':
        return <g key="headwear" data-layer="headwear" data-source="procedural-svg">{renderHeadwear()}</g>;
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      style={{
        borderRadius: '10px',
        background: isMale
          ? 'radial-gradient(circle at 50% 35%, #eef2f5 0%, #d8e0e6 100%)'
          : 'radial-gradient(circle at 50% 35%, #f8efe6 0%, #ead8c6 100%)',
        border: isMale
          ? '1px solid rgba(77, 100, 128, 0.45)'
          : '1px solid rgba(166, 92, 92, 0.4)',
        flexShrink: 0,
      }}
    >
      {resolvedLayers ? (
        resolvedLayers.map((layer) =>
          layer.source === 'custom-asset' && layer.assetUrl ? (
            <image
              key={layer.key}
              href={layer.assetUrl}
              x="0"
              y="0"
              width="100"
              height="100"
              preserveAspectRatio="xMidYMid meet"
              data-layer={layer.key}
              data-slot-id={layer.slotId}
              data-source="custom-asset"
            />
          ) : (
            renderProceduralLayer(layer.key)
          )
        )
      ) : (
        <>
          {/* 後髮與頭飾 */}
          {renderBackHair()}

          {/* 脖子與古風衣袍（男性寬肩） */}
          <rect x={isMale ? 42 : 44} y="73" width={isMale ? 16 : 12} height="14" fill={skinColor} />
          <path
            d={isMale ? 'M 10 100 Q 18 81 42 81 L 58 81 Q 82 81 90 100 Z' : 'M 17 100 Q 24 82 44 81 L 56 81 Q 76 82 83 100 Z'}
            fill={robeColor}
          />
          <path d="M 41 81 L 52 98 L 58 81" fill="none" stroke={robeAccent} strokeWidth="3.2" />
          <path d="M 59 81 L 47 99" fill="none" stroke={robeAccent} strokeWidth="2.4" />

          {/* 臉龐與腮紅 */}
          {renderFace()}
          {!isMale && (
            <>
              <ellipse cx="36" cy="59" rx="4.8" ry="2.2" fill="#e89a93" opacity="0.34" />
              <ellipse cx="64" cy="59" rx="4.8" ry="2.2" fill="#e89a93" opacity="0.34" />
            </>
          )}

          {/* 五官 */}
          {renderBrows()}
          {renderEyes()}
          {renderNose()}
          {renderMouth()}

          {/* 額飾 */}
          {renderAccessory()}

          {/* 前髮劉海 */}
          {renderFrontHair()}

          {/* 頭飾 */}
          {renderHeadwear()}
        </>
      )}
    </svg>
  );
};
