import React, { useState } from 'react';
import {
  assignOffice,
  completeRoutineDuty,
  createPhase4OfficeSystem,
  DEPARTMENTS,
  ensureCareerRecord,
  getCareerPermissions,
  resignOffice,
} from '../engine/phase4Offices';
import { DepartmentMeta, Phase4OfficeSystem } from '../types/phase4';

interface Phase4OfficePanelProps {
  playerName: string;
}

const PLAYER_LIFE_ID = 'life_player';

/**
 * Phase 4 九部門仙官公務互動面板（支援自由擇業、調職保留九專精、例行公務與唯一主官升遷）
 */
export const Phase4OfficePanel: React.FC<Phase4OfficePanelProps> = ({ playerName }) => {
  const [sys, setSys] = useState<Phase4OfficeSystem>(() => createPhase4OfficeSystem());
  const [notice, setNotice] = useState<string>('');

  const cloneSys = (prev: Phase4OfficeSystem): Phase4OfficeSystem =>
    JSON.parse(JSON.stringify(prev)) as Phase4OfficeSystem;

  const career = ensureCareerRecord(sys, PLAYER_LIFE_ID);
  const perms = getCareerPermissions(sys, PLAYER_LIFE_ID);
  const currentDept = career.departmentId ? DEPARTMENTS[career.departmentId] : null;

  const handleAssign = (positionId: string) => {
    setSys((prev) => {
      const next = cloneSys(prev);
      const res = assignOffice(next, PLAYER_LIFE_ID, positionId);
      if (!res.ok) {
        setNotice(`⚠️ ${res.error}`);
        return prev;
      }
      setNotice(`✅ 已任職【${next.positions[positionId].title}】（${next.positions[positionId].rank}）！`);
      return next;
    });
  };

  const handleRoutine = () => {
    setSys((prev) => {
      const next = cloneSys(prev);
      const res = completeRoutineDuty(next, PLAYER_LIFE_ID);
      if (!res.ok) {
        setNotice(`⚠️ ${res.error}`);
        return prev;
      }
      setNotice(`✅ 完成【${res.departmentName}】例行公務：政績 +12、功德 +10、${res.expertiseGained}專精 +5！`);
      return next;
    });
  };

  const handleResign = () => {
    setSys((prev) => {
      const next = cloneSys(prev);
      resignOffice(next, PLAYER_LIFE_ID);
      setNotice('已辭去現職，回復無品自由身（已累積之九專精與功德政績完整保留）。');
      return next;
    });
  };

  return (
    <div>
      {/* 主角官職現況卡 */}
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
              {playerName}・{currentDept ? `${currentDept.name}（${career.rank}）` : '無品小仙（未任職）'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 3 }}>
              功德：{career.merit} ｜ 政績：{career.performance} ｜ 聲望：{career.reputation} ｜ 秘密權限：
              {perms.canReadSecret ? '已解鎖' : '未解鎖'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn-primary"
              disabled={!perms.hasOffice}
              onClick={handleRoutine}
            >
              {currentDept ? `一鍵公務：${currentDept.routineTitle}` : '請先擇業入職'}
            </button>
            {perms.hasOffice && <button onClick={handleResign}>辭官</button>}
          </div>
        </div>

        {/* 九專精（跨部門保留） */}
        <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {(Object.entries(career.expertise) as Array<[string, number]>).map(([k, v]) => (
            <span key={k} className={`tag ${v > 0 ? 'tag-jade' : ''}`}>
              {k} {v}
            </span>
          ))}
        </div>

        {notice && <div className="dialogue-box">{notice}</div>}
      </div>

      {/* 九部門清單 */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))', gap: 10 }}>
        {(Object.values(DEPARTMENTS) as DepartmentMeta[]).map((dept) => {
          const juniorId = `${dept.id}_junior`;
          const chiefId = `${dept.id}_chief`;
          const chiefSlot = sys.positions[chiefId];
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
                例行：{dept.routineTitle} ｜ 特殊：{dept.specialScope}
              </div>
              <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 3 }}>
                一品主官職缺：{chiefSlot.incumbents.length === 0 ? '空缺（需功德/政績 ≥ 100）' : '已有人在位'}
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                <button
                  style={{ flex: 1, fontSize: 12 }}
                  disabled={career.positionId === juniorId}
                  onClick={() => handleAssign(juniorId)}
                >
                  {career.positionId === juniorId ? '現任九品' : '入職九品'}
                </button>
                <button
                  className="btn-jade"
                  style={{ flex: 1, fontSize: 12 }}
                  disabled={career.positionId === chiefId}
                  onClick={() => handleAssign(chiefId)}
                >
                  {career.positionId === chiefId ? '現任主官' : '晉升主官'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
