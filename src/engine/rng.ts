/**
 * 可重現、可序列化的種子偽隨機數產生器（Mulberry32）
 * 依 DATA_SCHEMA.md 要求：保存 rngState 即可確保同 seed 批次與逐月結果 100% 一致。
 */
export class SeededRng {
  private state: number;

  constructor(seedOrState: number) {
    this.state = seedOrState >>> 0;
  }

  getState(): number {
    return this.state >>> 0;
  }

  /** 回傳 [0, 1) 浮點數 */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** 回傳 [min, max] 整數（含兩端） */
  int(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  /** 從非空陣列隨機挑選一項 */
  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)];
  }
}
