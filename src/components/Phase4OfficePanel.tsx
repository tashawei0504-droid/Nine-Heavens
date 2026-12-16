import React, { useState } from 'react';
import {
  DEPARTMENTS,
  ensureCareerRecord,
  getCareerPermissions,
  PromotionProposal,
} from '../engine/phase4Offices';
import { DepartmentId, DepartmentMeta, Phase4OfficeSystem } from '../types/phase4';

export interface Phase4OfficePanelProps {
  playerName: string;
  officeSystem: Phase4OfficeSystem;
  actionPoints: number;
  pendingPromotion: PromotionProposal | null;
  notice?: string;
  onApplyDepartment: (deptId: DepartmentId) => void;
  onCompleteDuty: () => void;
  onResign: () => void;
  onResolvePromotion: (decision: 'accept' | 'decline' | 'defer') => void;
}

const PLAYER_LIFE_ID = 'life_player';

/**
 * 仙官公務受控面板：預設呈現現任官職、消耗行動點公務與升遷提案；九部門收折於「求職／轉調」子頁
 */
export const Phase4OfficePanel: React.FC<Phase4OfficePanelProps> = ({
  playerName,
  officeSystem,
  actionPoints,
  pendingPromotion,
  notice,
  onApplyDepartment,
  onCompleteDuty,
  onResign,
  onResolvePromotion,
}) => {
  const career = ensureCareerRecord(officeSystem, PLAYER_LIFE_ID);
  const perms = getCareerPermissions(officeSystem, PLAYER_LIFE_ID);
  const currentDept = career.departmentId ? DEPARTMENTS[career.departmentId] : null;
  const currentPos = career.positionId ? officeSystem.positions[career.positionId] : null;

  const [showJobBoard, setShowJobBoard] = useState(!perms.hasOffice);

  return (
    <div>
      {/* 現任官職狀態與例行公務 */}
      <div
        style={{
          border: '1px solid var(--border)',
          borderRadius: 8,
          padding: 12,
          background: '#faf4e8',
          marginBottom: 14,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700 }}>
              {playerName}・{currentDept && currentPos ? `${currentDept.name}・${currentPos.title}（${career.rank}）` : '無品散仙（尚未任職）'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 3 }}>
              任期：{career.tenureMonths ?? 0} 月 ｜ 功德：{career.merit} ｜ 政績：{career.performance} ｜ 聲望：{career.reputation} ｜ 機密權限：
              {perms.canReadSecret ? '已解鎖' : '未解鎖'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              className="btn-primary"
              disabled={!perms.hasOffice}
              onClick={onCompleteDuty}
            >
              {currentDept ? `辦理公務：${currentDept.routineTitle}（3 日）` : '請先至下方求職入職'}
            </button>
            {perms.hasOffice && <button onClick={onResign}>辭官</button>}
            <button onClick={() => setShowJobBoard((v) => !v)}>
              {showJobBoard ? '收合求職／轉調' : '求職／轉調九部門'}
            </button>
          </div>
        </div>

        {/* 九專精（跨部門永久保留） */}
        <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {(Object.entries(career.expertise) as Array<[string, number]>).map(([k, v]) => (
            <span key={k} className={`tag ${v > 0 ? 'tag-jade' : ''}`}>
              {k} {v}
            </span>
          ))}
        </div>

        {notice && <div className="dialogue-box" style={{ marginTop: 10 }}>{notice}</div>}
      </div>

      {/* 月度考評升遷提案（逐階晉升，不可直接跳一品） */}
      {pendingPromotion && (
        <div
          style={{
            border: '1.5px solid var(--jade)',
            borderRadius: 8,
            padding: 12,
            background: '#f1f8f4',
            marginBottom: 14,
          }}
        >
          <div style={{ fontWeight: 700, color: 'var(--jade)', fontSize: 14 }}>
            📜 {pendingPromotion.isMajor ? '高階要職升遷提案' : '仙官考評升遷提案'}：{pendingPromotion.fromRank ?? career.rank} → {pendingPromotion.rank}
          </div>
          <div style={{ fontSize: 12.5, marginTop: 4, color: 'var(--ink)' }}>
            擬任職位：【{pendingPromotion.title}】 — {pendingPromotion.reason}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button className="btn-jade" onClick={() => onResolvePromotion('accept')}>
              接受升遷
            </button>
            <button onClick={() => onResolvePromotion('defer')}>暫緩考量</button>
            <button onClick={() => onResolvePromotion('decline')}>婉拒留任</button>
          </div>
        </div>
      )}

      {/* 求職／轉調子頁（僅提供基層入職或平調，禁止直接跳階晉升主官） */}
      {showJobBoard && (
        <div>
          <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 8 }}>
            新進仙官須自無品基層仙吏做起，累積政績與功德後方能依月度考評逐階晉升；轉調他部將保留已累積之九項專精。
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
            {(Object.values(DEPARTMENTS) as DepartmentMeta[]).map((dept) => {
              const chiefSlot = officeSystem.positions[`${dept.id}_chief`];
              const isHere = career.departmentId === dept.id;
              return (
                <div
                  key={dept.id}
                  style={{
                    border: isHere ? '1.5px solid var(--vermilion)' : '1px solid var(--border)',
                    borderRadius: 8,
                    padding: 10,
                    background: isHere ? '#fdf4ec' : '#fdfaf4',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    {dept.name} <span className="tag tag-jade">{dept.expertise}</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4, lineHeight: 1.5 }}>
                    例行：{dept.routineTitle} ｜ 職權：{dept.specialScope}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 3 }}>
                    主官職缺：{chiefSlot.incumbents.length === 0 ? '空缺（依考評逐階晉升）' : '已有人在位'}
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <button
                      style={{ width: '100%', fontSize: 12 }}
                      disabled={isHere}
                      onClick={() => onApplyDepartment(dept.id)}
                    >
                      {isHere
                        ? '目前任職部門'
                        : perms.hasOffice
                        ? '申請平調至此部（不跳階）'
                        : '入職無品基層仙吏'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
