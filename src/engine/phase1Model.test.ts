import { describe, expect, it } from 'vitest';
import {
  addRelationship,
  bridgeCharacterToPhase1,
  createEmptyPhase1Registry,
  createNextLifeForSoul,
  createSoulAndLife,
  derivePersonalityTags,
  endRelationship,
  getDirectedEmotion,
  getRelationshipsBetween,
  markLifeDeceased,
  replaceLifeAvatar,
  updateDirectedEmotion,
} from './phase1Model';
import { createInitialGameState } from './simulation';

describe('Phase 1 核心資料模型（靈魂/人生/六維情感/十二維人格/多重關係）', () => {
  it('靈魂 ID 跨輪迴不變、人生 ID 獨立，死亡不刪除靈魂與歷史', () => {
    const reg = createEmptyPhase1Registry();
    const { soul, life: celestialLife } = createSoulAndLife(reg, {
      soulId: 'soul_001',
      lifeId: 'life_001_heaven',
      name: '謝清晏',
      gender: 'male',
      race: '天族',
      avatarRef: { renderer: 'svg-procedural' },
    });

    const mortalLife = createNextLifeForSoul(reg, soul.soulId, {
      lifeId: 'life_001_mortal_1',
      name: '謝安',
      gender: 'male',
      race: '人族',
      birthMonth: 12,
      avatarRef: { renderer: 'svg-procedural' },
    });

    expect(mortalLife.soulId).toBe('soul_001');
    expect(mortalLife.lifeId).not.toBe(celestialLife.lifeId);
    expect(reg.souls['soul_001'].lifeIds).toEqual(['life_001_heaven', 'life_001_mortal_1']);

    markLifeDeceased(reg, mortalLife.lifeId, 88, '壽終正寢，渡劫歸位');
    expect(reg.lives['life_001_mortal_1'].status).toBe('已逝');
    expect(reg.lives['life_001_mortal_1'].deathMonth).toBe(88);
    expect(reg.lives['life_001_mortal_1'].lifeHistory).toContain('[第88月] 壽終正寢，渡劫歸位');
    expect(reg.souls['soul_001']).toBeDefined();
  });

  it('六維單向情感：A→B 與 B→A 完全獨立，且數值嚴格夾制於合法範圍', () => {
    const reg = createEmptyPhase1Registry();
    const aToB = updateDirectedEmotion(reg, 'life_A', 'life_B', {
      affection: 150,
      admiration: 120,
      trust: -20,
      desire: 65,
      obsession: 999,
      resentment: -5,
    });

    expect(aToB.affection).toBe(100);
    expect(aToB.admiration).toBe(100);
    expect(aToB.trust).toBe(0);
    expect(aToB.desire).toBe(65);
    expect(aToB.obsession).toBe(100);
    expect(aToB.resentment).toBe(0);

    // 反向 B→A 必須完全不受影響
    const bToA = getDirectedEmotion(reg, 'life_B', 'life_A');
    expect(bToA.affection).toBe(0);
    expect(bToA.obsession).toBe(0);

    // 測試 affection 下限 -100
    const hate = updateDirectedEmotion(reg, 'life_B', 'life_A', {
      affection: -250,
      resentment: 85,
    });
    expect(hate.affection).toBe(-100);
    expect(hate.resentment).toBe(85);
  });

  it('十二維人格自然推導動態性格標籤', () => {
    const tagsCold = derivePersonalityTags({
      sociability: 20,
      expressiveness: 15,
      empathy: 40,
      morality: 60,
      ambition: 30,
      scheming: 30,
      romanceView: 85,
      possessiveness: 40,
      initiative: 20,
      courage: 50,
      pride: 80,
      stability: 70,
    });
    expect(tagsCold).toContain('清冷');
    expect(tagsCold).toContain('癡情');
  });

  it('多重關係可同時並存互不覆蓋，結束關係保留歷史紀錄', () => {
    const reg = createEmptyPhase1Registry();
    addRelationship(reg, {
      id: 'rel_1',
      partyA: 'life_A',
      partyB: 'life_B',
      type: '師門',
      startMonth: 1,
      visibility: '公開',
    });
    addRelationship(reg, {
      id: 'rel_2',
      partyA: 'life_A',
      partyB: 'life_B',
      type: '秘密伴侶',
      startMonth: 10,
      visibility: '秘密',
    });
    addRelationship(reg, {
      id: 'rel_3',
      partyA: 'life_A',
      partyB: 'life_B',
      type: '仇敵',
      startMonth: 25,
      visibility: '部門',
    });

    const all = getRelationshipsBetween(reg, 'life_A', 'life_B');
    expect(all.map((r) => r.type)).toEqual(['師門', '秘密伴侶', '仇敵']);

    endRelationship(reg, 'rel_2', 24);
    const activeOnly = getRelationshipsBetween(reg, 'life_A', 'life_B', true);
    expect(activeOnly.map((r) => r.type)).toEqual(['師門', '仇敵']);
    expect(reg.relationships['rel_2'].endMonth).toBe(24);
  });

  it('外觀介面可自由替換渲染器，且不改變 soulId 與 lifeId', () => {
    const reg = createEmptyPhase1Registry();
    createSoulAndLife(reg, {
      soulId: 'soul_art',
      lifeId: 'life_art_1',
      name: '雲知微',
      gender: 'female',
      avatarRef: { renderer: 'svg-procedural' },
    });

    const updated = replaceLifeAvatar(reg, 'life_art_1', {
      renderer: 'layered-bust-2d',
      assetIds: {
        baseId: 'bust_f_01',
        faceId: 'face_02',
        hairId: 'hair_05',
        outfitId: 'robe_celestial_01',
        accessoryIds: ['huadian_01'],
      },
    });

    expect(updated.soulId).toBe('soul_art');
    expect(updated.lifeId).toBe('life_art_1');
    expect(updated.avatarRef.renderer).toBe('layered-bust-2d');
  });

  it('既有 Character 可無損橋接為 Phase 1 Soul + Life，保持舊存檔相容', () => {
    const legacyState = createInitialGameState('舊檔女仙');
    const reg = createEmptyPhase1Registry();
    const { soul, life } = bridgeCharacterToPhase1(reg, legacyState.player, 1);

    expect(soul.soulId).toBe('soul_player');
    expect(life.name).toBe('舊檔女仙');
    expect(life.avatarRef.renderer).toBe('svg-procedural');
    expect(life.lifeHistory.length).toBe(legacyState.player.lifeHistory.length);
  });
});
