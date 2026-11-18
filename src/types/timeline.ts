export type TimelineLane = "work" | "project" | "education";

export interface TimelineItem {
  title: string;
  description?: string;

  /** 甘特图泳道。缺省时不进入甘特图 */
  lane?: TimelineLane;
  /** 甘特条上的短标题，缺省时用 title */
  mark?: string;

  /** 开始时间（用于区间标注），YYYY-MM */
  startDate?: string;
  /**
   * 结束时间（用于区间标注/排序），YYYY-MM。
   * 缺省或「至今」表示持续到当前月。
   */
  endDate?: string;

  /** 兼容旧数据：单一时间点 */
  date?: string;
  icon?: string | string[];

  /** 工作职责 */
  responsibilities?: string[];
  /** 工作产出 */
  deliverables?: string[];
}
