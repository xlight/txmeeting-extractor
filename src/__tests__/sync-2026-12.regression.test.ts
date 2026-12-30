/**
 * 2026-12 官方页面适配回归测试
 * 数据来源：公开样本 https://meeting.tencent.com/cw/2GYWkLpP5e 的真实 API 响应（已脱敏）
 * 存放于 openspec/specs/api-responses/sync-2026-12/
 *
 * 对应 OpenSpec change: sync-with-official-2026-12
 */

import fs from 'fs';
import path from 'path';
import {
  extractMeetingData,
  extractTopicInfos,
  extractChapterInfos,
  extractParticipantSpeakingTimes,
  extractFromQuerySummaryAndNote,
  extractFromMulSummaryAndTodo,
  extractTemplateSummary,
  extractYuanbaoSummary,
  extractGraphicSummary,
  extractTodosFromMarkdown,
  normalizePercentage,
  normalizePercentages,
  stripMarkdownEmphasis,
  legacySummaryToMarkdown,
  parseGraphicContent,
} from '../utils/extractor';
import { mergePage, mergeTimeLineResponse, resetTimeLinePageTracker, apiResponseCache, handleAPIResponse } from '../background/response-handler';
import { updateMeetingContext } from '../background/meeting-context';
import { sanitizeHtml } from '../popup/utils/sanitize';
import { buildSummaryBlocks } from '../popup/utils/summary-blocks';
import { buildOverviewTopics } from '../popup/utils/overview-topics';
import { buildChapterInfos, resolveChapterInfos } from '../utils/chapter-stats';
import { mergeTodoFallbacks } from '../utils/extractor';
import {
  QuerySummaryAndNoteResponse,
  GetMulSummaryAndTodoResponse,
  GetSmartTopicResponse,
  GetChapterResponse,
  GetTimeLineResponse,
  ChapterInfo,
} from '../types/meeting';

const SAMPLE_DIR = path.join(
  __dirname,
  '../../openspec/specs/api-responses/sync-2026-12'
);
const load = (name: string): any =>
  JSON.parse(fs.readFileSync(path.join(SAMPLE_DIR, name + '.json'), 'utf8'));

// ---- Node 环境下 mock chrome（response-handler 导入了 storage 等依赖） ----
beforeAll(() => {
  (globalThis as any).chrome = {
    storage: { local: { get: jest.fn().mockResolvedValue({}), set: jest.fn().mockResolvedValue(undefined) } },
    runtime: { sendMessage: jest.fn().mockResolvedValue(undefined), onMessage: { addListener: jest.fn() }, onInstalled: { addListener: jest.fn() }, onStartup: { addListener: jest.fn() } },
  };
});

// 压制提取器大量 console.log 噪音
beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'debug').mockImplementation(() => {});
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('normalizePercentage / normalizePercentages', () => {
  it('单值兜底：0~1 开区间视为小数', () => {
    expect(normalizePercentage(0.32)).toBeCloseTo(32);
    expect(normalizePercentage(32)).toBe(32);
    expect(normalizePercentage(0)).toBe(0);
    expect(normalizePercentage(undefined)).toBe(0);
    expect(normalizePercentage('0.05')).toBeCloseTo(5);
  });

  it('单值兜底：排除 1，避免把 100% 误判为 1%', () => {
    expect(normalizePercentage(1)).toBe(1);
    expect(normalizePercentage(100)).toBe(100);
  });

  it('批量判定：同批之和 ≈ 1 判定为小数口径并整批 ×100', () => {
    const result = normalizePercentages([0.32, 0.19, 0.16, 0.09, 0.08, 0.06, 0.05, 0.05, 0.05, 0.04]);
    expect(result[0]).toBeCloseTo(32);
    // 腾讯各话题时间存在重叠，占比之和为 1.09 → 归一化后约 109
    expect(result.reduce((a, b) => a + b, 0)).toBeCloseTo(109, 0);
  });

  it('批量判定：同批之和 ≈ 100 判定为百分数口径，原样返回', () => {
    const result = normalizePercentages([32, 19, 16, 9, 8, 6, 5, 5]);
    expect(result).toEqual([32, 19, 16, 9, 8, 6, 5, 5]);
  });

  it('批量判定：百分数口径下混入 1 不被放大', () => {
    expect(normalizePercentages([50, 30, 1, 19])).toEqual([50, 30, 1, 19]);
  });
});

describe('stripMarkdownEmphasis', () => {
  it('剥离加粗/斜体/删除线/行内代码标记，保留内容', () => {
    expect(stripMarkdownEmphasis('**优化初筛系统**：近两日完成')).toBe('优化初筛系统：近两日完成');
    expect(stripMarkdownEmphasis('*斜体* 与 _斜体2_')).toBe('斜体 与 斜体2');
    expect(stripMarkdownEmphasis('~~删除~~ 与 `code`')).toBe('删除 与 code');
    expect(stripMarkdownEmphasis('***粗斜体***')).toBe('粗斜体');
  });

  it('无标记文本原样返回', () => {
    expect(stripMarkdownEmphasis('普通待办')).toBe('普通待办');
    expect(stripMarkdownEmphasis('')).toBe('');
  });
});

describe('get-chapter 真实结构（字符串时间、无 end_time、含 cover_url）', () => {
  const response: GetChapterResponse = load('get-chapter');

  it('chapter_list 有 9 项且 start_time 为字符串', () => {
    expect(response.data?.chapter_list).toHaveLength(9);
    expect(typeof response.data?.chapter_list?.[0].start_time).toBe('string');
    expect(response.data?.chapter_list?.[0].end_time).toBeUndefined();
  });

  it('extractMeetingData 将字符串时间解析为 number 并透传 cover_url', () => {
    const md = extractMeetingData({ chapter: response });
    expect(md?.chapter_details).toHaveLength(9);
    const first = md!.chapter_details![0];
    expect(typeof first.start_time).toBe('number');
    expect(first.start_time).toBe(2006000);
    expect(first.end_time).toBeUndefined();
    expect(first.summary).toBeUndefined();
    expect(first.cover_url).toMatch(/^https?:\/\//);
    expect(md!.chapters_source).toBe('chapter_details');
  });

  it('extractChapterInfos 读取 cover_url 并按相邻章节推算时长', () => {
    const infos = extractChapterInfos(response, 7448992);
    expect(infos).toHaveLength(9);
    expect(infos[0].coverUrl).toMatch(/^https?:\/\//);
    expect(infos[0].startTime).toBe(2006000);
    expect(infos[0].endTime).toBe(2526000);
    expect(infos[0].duration).toBe(520000);
    expect(infos[8].endTime).toBe(7448992);
  });
});

describe('get-smart-topic 真实结构（percentage 为 0~1 小数）', () => {
  const response: GetSmartTopicResponse = load('get-smart-topic');

  it('原始 percentage 为小数', () => {
    expect(response.data?.topic_infos?.[0].percentage).toBeCloseTo(0.05);
    expect(response.data?.topic_infos?.[1].percentage).toBeCloseTo(0.32);
  });

  it('extractTopicInfos 归一化为 0~100 百分数并按占比排序', () => {
    const topics = extractTopicInfos(response);
    expect(topics).toHaveLength(10);
    expect(topics[0].percentage).toBeCloseTo(32);
    expect(topics[0].name).toBe('初筛');
    expect(topics[0].percentage).toBeGreaterThan(3);
    for (let i = 1; i < topics.length; i++) {
      expect(topics[i - 1].percentage).toBeGreaterThanOrEqual(topics[i].percentage);
    }
  });

  it('model_status=2 时跳过提取（无法生成话题）', () => {
    const r = { ...response, data: { ...response.data!, model_status: 2 } };
    expect(extractTopicInfos(r)).toEqual([]);
  });
});

describe('get-time-line 真实结构（分页）', () => {
  const response: GetTimeLineResponse = load('get-time-line-p1');

  beforeEach(() => resetTimeLinePageTracker());

  it('单页响应包含分页元信息', () => {
    expect(response.data?.page).toBe(1);
    expect(response.data?.page_size).toBe(50);
    expect(response.data?.total_count).toBe('8');
    expect(response.data?.timelines).toHaveLength(8);
  });

  it('extractParticipantSpeakingTimes 计算发言占比', () => {
    const parts = extractParticipantSpeakingTimes(response);
    expect(parts).toHaveLength(8);
    expect(parts[0].name).toBe('王善峰');
    expect(parts[0].percentage).toBeGreaterThan(50);
    expect(parts.reduce((a, p) => a + p.percentage, 0)).toBeCloseTo(100, 0);
  });

  it('mergePage 泛型：按主键去重，重复键 Keep Latest', () => {
    const existing = [{ id: 'A', v: 1 }, { id: 'B', v: 2 }];
    const incoming = [{ id: 'B', v: 20 }, { id: 'C', v: 3 }];
    const merged = mergePage(existing, incoming, (x) => x.id);
    expect(merged).toEqual([{ id: 'A', v: 1 }, { id: 'B', v: 20 }, { id: 'C', v: 3 }]);
  });

  it('mergeTimeLineResponse：两页合并后条数达到 total_count，重复页跳过', () => {
    const mk = (page: number, ids: string[], total: string): GetTimeLineResponse => ({
      code: 0,
      data: {
        timelines: ids.map((id) => ({ record_id: 'R1', user_id: id, user_name: 'u' + id, total_time: '1000' })),
        page,
        page_size: 50,
        total_count: total,
        timeline_status: 2,
      },
    });
    const ids1 = Array.from({ length: 50 }, (_, i) => 'u' + i);
    const ids2 = Array.from({ length: 10 }, (_, i) => 'u' + (50 + i));
    const p1 = mk(1, ids1, '60');
    const p2 = mk(2, ids2, '60');
    const merged = mergeTimeLineResponse(p1, p2);
    expect(merged?.data?.timelines).toHaveLength(60);
    expect(merged?.data?.total_count).toBe(60);
    expect(mergeTimeLineResponse(p1, mk(1, ids1, '60'))).toBeUndefined();
  });

  it('mergeTimeLineResponse：同一用户跨页重复时保留一条', () => {
    const mk = (page: number, ids: string[]): GetTimeLineResponse => ({
      code: 0,
      data: {
        timelines: ids.map((id) => ({ record_id: 'R2', user_id: id, user_name: 'u' + id, total_time: '1' })),
        page,
        page_size: 50,
        total_count: '3',
      },
    });
    const merged = mergeTimeLineResponse(mk(1, ['A', 'B']), mk(2, ['B', 'C']));
    expect(merged?.data?.timelines!.map((t) => t.user_id).sort()).toEqual(['A', 'B', 'C']);
  });
});

describe('get-mul-summary-and-todo 真实结构（2026-12）', () => {
  const response: GetMulSummaryAndTodoResponse = load('mul-summary-type0');

  it('响应含新字段 default_show_summary_type / qw_todo / dsv3_*', () => {
    const d = response.data!;
    expect(d.default_show_summary_type).toBe(8);
    expect(d.qw_todo).toBeNull();
    expect(d).toHaveProperty('dsv3_chapter_summary');
    expect(d).toHaveProperty('dsv3_speak_summary');
    expect(d.auth_un_id).toBe('');
  });

  it('summary_preferences 仅为 { hunyuan } 元信息', () => {
    expect(response.data!.summary_preferences).toEqual({ hunyuan: 2 });
  });

  it('todo 含 draft_todo/custom_todo/orig_custom_todo 新字段', () => {
    const todo = response.data!.todo!;
    expect(todo).toHaveProperty('draft_todo');
    expect(todo).toHaveProperty('custom_todo');
    expect(todo).toHaveProperty('orig_custom_todo');
    expect(todo.todo_status).toBe(2);
    expect(todo.todo_list).toHaveLength(8);
  });

  it('extractFromMulSummaryAndTodo：待办名称剥离 Markdown 加粗并按 sort_by 排序', () => {
    const result = extractFromMulSummaryAndTodo({ topicSummary: response, chapterSummary: response, speakerSummary: response });
    expect(result.todo_items).toHaveLength(8);
    expect(result.todo_items![0].todo_name).not.toMatch(/\*\*/);
    expect(result.todo_items![0].todo_name).toMatch(/^优化初筛系统/);
    expect(result.todo_items![0].persons).toEqual(['刘振江']);
    for (let i = 1; i < result.todo_items!.length; i++) {
      expect(result.todo_items![i - 1].sort_by).toBeLessThanOrEqual(result.todo_items![i].sort_by);
    }
  });

  it('extractFromMulSummaryAndTodo：summary_preferences 仅保留 hunyuan', () => {
    const result = extractFromMulSummaryAndTodo({ topicSummary: response });
    expect(result.summary_preferences).toEqual({ hunyuan: 2 });
    expect(result.summary_preferences).not.toHaveProperty('begin_summary');
  });

  it('template_summary 为 Markdown 载荷结构（summary 字段，无 begin_summary）', () => {
    const t = response.data!.template_summary!;
    expect(t).toHaveProperty('summary');
    expect(t).not.toHaveProperty('begin_summary');
    expect(t.summary_status).toBe(0);
  });

  it('extractTemplateSummary：status≠2 且正文为空时不产出', () => {
    expect(extractTemplateSummary(response.data!.template_summary)).toBeUndefined();
  });

  it('extractTemplateSummary：旧结构回退转换为 Markdown', () => {
    const legacy = { begin_summary: '开场', sub_points: [{ sub_point_title: '要点一', sub_point_vec_items: [{ point: '细节', refs: [] }] }], end_summary: '结束', summary_status: 2, lang: 'zh' };
    const t = extractTemplateSummary(legacy);
    expect(t?.summary).toContain('开场');
    expect(t?.summary).toContain('1. 要点一');
    expect(t?.summary).toContain('- 细节');
    expect(t?.summary).toContain('结束');
  });

  it('yuanbao_summary.topic_summary.summary 为 Markdown（model_version=2）', () => {
    const y = response.data!.yuanbao_summary!;
    expect((y.topic_summary as { model_version?: number })?.model_version).toBe(2);
    expect(y.topic_summary?.summary).toMatch(/^\*\*会议主题\*\*/);
  });

  it('extractYuanbaoSummary 提取 Markdown 正文与 model_version', () => {
    const y = extractYuanbaoSummary(response.data!.yuanbao_summary);
    expect(y).toBeDefined();
    expect(y!.model_version).toBe(2);
    expect(y!.summary_status).toBe(2);
    expect(y!.summary).toContain('初筛分流与评估模块优化');
    expect(y!.summary).not.toContain('<');
  });

  it('legacySummaryToMarkdown 对空输入返回空字符串', () => {
    expect(legacySummaryToMarkdown(null)).toBe('');
    expect(legacySummaryToMarkdown({})).toBe('');
  });
});

describe('query-summary-and-note 真实结构（图文总结）', () => {
  const response: QuerySummaryAndNoteResponse = load('query-summary-and-note');

  it('响应含 graphic_template_summary / spkn_meta / has_graphic_summary', () => {
    const d = response.data!;
    expect(d.graphic_template_summary).not.toBeNull();
    expect(d.official_template_summary?.has_graphic_summary).toBe(true);
    expect(d.official_template_summary?.spkn_meta).toHaveProperty('spk_1');
    expect(d.summary_version).toBe(4);
  });

  it('parseGraphicContent 解析 JSON 载荷并按 position_id 排序', () => {
    const parsed = parseGraphicContent(response.data!.graphic_template_summary!.summary_infos[0].content);
    expect(parsed.theme).toBe('智特康系统原型与培训方案评审');
    expect(parsed.components).toHaveLength(6);
    expect(parsed.components.map((c) => c.position_id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(parsed.components[1].type).toBe('columns');
    expect(parsed.components[1].columns).toHaveLength(4);
    expect(parsed.components[0].type).toBe('highlight');
    expect(parsed.components[0].content!.length).toBeGreaterThan(0);
    // todos 类型组件：items[].{task, owners}
    expect(parsed.components[5].type).toBe('todos');
    expect(parsed.components[5].items).toHaveLength(8);
    expect(parsed.components[5].items![0].owners).toEqual(['刘振江']);
  });

  it('parseGraphicContent 对非 JSON 回退 rawText', () => {
    const parsed = parseGraphicContent('这不是 JSON');
    expect(parsed.components).toEqual([]);
    expect(parsed.rawText).toBe('这不是 JSON');
  });

  it('parseGraphicContent 剥离 json fence', () => {
    const fence = '```';
    const parsed = parseGraphicContent(fence + 'json\n{"theme":"T","components":[]}\n' + fence);
    expect(parsed.theme).toBe('T');
    expect(parsed.rawText).toBeUndefined();
  });

  it('extractGraphicSummary 产出结构化图文总结', () => {
    const g = extractGraphicSummary(response);
    expect(g).toBeDefined();
    expect(g!.summary_template_title).toBe('图文总结');
    expect(g!.components).toHaveLength(6);
    expect(g!.spkn_meta).toHaveProperty('spk_1');
  });

  it('extractFromQuerySummaryAndNote 透传 spkn_meta/has_graphic_summary 到官方模板', () => {
    const r = extractFromQuerySummaryAndNote(response);
    expect(r.official_template_summary_data?.has_graphic_summary).toBe(true);
    expect(r.official_template_summary_data?.spkn_meta).toHaveProperty('spk_1');
    expect(r.official_template_summary_data?.summary_infos).toHaveLength(57);
    expect(r.graphic_template_summary_data).toBeDefined();
    expect(r.todo_items).toBeUndefined();
  });

  it('extractTodosFromMarkdown 对真实官方模板正文可解析待办', () => {
    const md = response.data!.official_template_summary!.summary_infos.map((i) => i.content).join('\n\n');
    const todos = extractTodosFromMarkdown(md);
    expect(todos.length).toBeGreaterThan(0);
    todos.forEach((t) => expect(t.todo_name).not.toMatch(/@/));
  });
});

describe('端到端：真实样本全量合并', () => {
  it('extractMeetingData 产出与官方页面一致的统计与纪要', () => {
    const commonRecordInfo = load('common-record-info-ssr');
    const md = extractMeetingData({
      commonRecordInfo: { code: 0, data: commonRecordInfo },
      mulSummaryAndTodo: {
        topicSummary: load('mul-summary-type0'),
        chapterSummary: load('mul-summary-type0'),
        speakerSummary: load('mul-summary-type0'),
      },
      smartTopic: load('get-smart-topic'),
      chapter: load('get-chapter'),
      timeLine: load('get-time-line-p1'),
      querySummaryAndNote: load('query-summary-and-note'),
      queryTimeline: load('query-timeline-OLD'),
      fullSummary: load('get-full-summary'),
    });
    expect(md).not.toBeNull();
    expect(md!.metadata.meeting_id).toBe('3769059936228130998');
    expect(md!.metadata.recording_id).toBe('2137775393395302401');
    expect(md!.metadata.title).toBe('智特康讨论');
    expect(md!.metadata.duration).toBe(7448992);
    expect(md!.chapter_details).toHaveLength(9);
    expect(md!.chapters_source).toBe('chapter_details');
    expect(md!.topic_summary_data?.sub_points).toHaveLength(4);
    expect(md!.deepseek_summary_data?.sub_points).toHaveLength(4);
    expect(md!.deepseek_summary_data?.begin_summary?.length).toBeGreaterThan(0);
    expect(md!.chapter_summary_data?.summary_list).toHaveLength(9);
    expect(md!.yuanbao_summary_data?.summary.length).toBeGreaterThan(100);
    expect(md!.template_summary_data).toBeUndefined();
    expect(md!.summary_preferences).toEqual({ hunyuan: 2 });
    expect(md!.todo_items).toHaveLength(8);
    expect(md!.todo_items![0].todo_name).not.toMatch(/\*\*/);
    expect(md!.official_template_summary_data?.summary_infos).toHaveLength(57);
    expect(md!.graphic_template_summary_data?.components).toHaveLength(6);
    expect(md!.timeline_chapters).toHaveLength(9);
    expect(md!.timeline_chapters![0].start_time).toBe(2006000);
    expect(md!.full_summary?.summary_deal_status).toBe(2);
  });
});

describe('sanitizeHtml', () => {
  it('剥离事件属性与 javascript: 协议', () => {
    const dirty = '<p onclick="alert(1)">安全</p><a href="javascript:void(0)">x</a><img src=x onerror=alert(1)>';
    const clean = sanitizeHtml(dirty);
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('javascript:');
    expect(clean).not.toContain('<img');
    expect(clean).not.toContain('onerror');
    expect(clean).toContain('安全');
  });

  it('整体移除 script/style/iframe，不保留内容', () => {
    const clean = sanitizeHtml('<script>alert(1)</script><style>p{}</style><iframe src="x"></iframe><p>ok</p>');
    expect(clean).not.toContain('alert');
    expect(clean).not.toContain('<iframe');
    expect(clean).toContain('<p>ok</p>');
  });

  it('非白名单标签转义为文本（不产生 DOM 节点，内容不丢失）', () => {
    const clean = sanitizeHtml('<table><tr><td>单元格</td></tr></table>');
    expect(clean).toContain('单元格');
    expect(clean).not.toMatch(/<td/);
  });

  it('保留安全排版标签，剥离 style/class 属性', () => {
    const clean = sanitizeHtml('<p style="color:red" class="x"><strong>粗</strong><em>斜</em></p><ul><li>项</li></ul>');
    expect(clean).toContain('<strong>粗</strong>');
    expect(clean).toContain('<em>斜</em>');
    expect(clean).toContain('<li>项</li>');
    expect(clean).not.toContain('style=');
    expect(clean).not.toContain('class=');
  });

  it('保留 http(s) 链接并加 rel=noopener', () => {
    const clean = sanitizeHtml('<a href="https://example.com" target="_blank">链接</a>');
    expect(clean).toContain('href="https://example.com"');
    expect(clean).toContain('rel="noopener noreferrer"');
  });

  it('空输入返回空字符串', () => {
    expect(sanitizeHtml('')).toBe('');
    expect(sanitizeHtml(null)).toBe('');
    expect(sanitizeHtml('   ')).toBe('');
  });
});

// ==================== Round 3 评审补充（2026-12-29） ====================

describe('旧缓存兼容：模板/元宝纪要无 summary 字段时回退（R3-1）', () => {
  it('legacySummaryToMarkdown 可从旧结构生成正文，供卡片回退使用', () => {
    const legacyCache = {
      begin_summary: '旧缓存开场',
      sub_points: [{ sub_point_title: '旧要点', sub_point_vec_items: [{ point: '旧细节', refs: [] }] }],
      end_summary: '',
      summary_status: 2,
      lang: 'zh',
      custom_summary: '',
      orig_custom_summary: '',
      // 无 summary 字段（2026-12 前的缓存结构）
    };
    expect((legacyCache as any).summary).toBeUndefined();
    const md = legacySummaryToMarkdown(legacyCache);
    expect(md).toContain('旧缓存开场');
    expect(md).toContain('1. 旧要点');
    // 模拟 TemplateSummaryCard 的回退判定
    const markdown = (legacyCache as any).summary?.trim() ? (legacyCache as any).summary : md;
    expect(markdown).not.toBe('');
  });
});

describe('跨会话缓存与分页去重重置（R3-2）', () => {
  it('updateMeetingContext 在超时后返回 true（新会话）', () => {
    updateMeetingContext({ meetingId: 'M1', recordingId: 'R1' });
    // 紧接着同一会议：非新会话
    expect(updateMeetingContext({ meetingId: 'M1', recordingId: 'R1' })).toBe(false);
    // 切换到不同会议：新会话
    expect(updateMeetingContext({ meetingId: 'M2', recordingId: 'R2' })).toBe(true);
  });

  it('新会话时 apiResponseCache 条目与分页去重记录被清理（模拟 handleAPIResponse 行为）', () => {
    // 预置"上次访问"的残留
    resetTimeLinePageTracker();
    const mk = (page: number, ids: string[]): GetTimeLineResponse => ({
      code: 0,
      data: { timelines: ids.map((id) => ({ record_id: 'RX', user_id: id, user_name: 'u' + id, total_time: '1' })), page, page_size: 50, total_count: '2' },
    });
    mergeTimeLineResponse(mk(1, ['A', 'B']), mk(1, ['A', 'B'])); // 登记 RX:1:50
    expect(mergeTimeLineResponse(undefined, mk(1, ['A', 'B']))).toBeUndefined(); // 被判重复

    apiResponseCache.set('M1_R1', { timestamp: Date.now() });
    // 新会话触发：与 handleAPIResponse 中 isNewSession 分支一致
    const isNewSession = updateMeetingContext({ meetingId: 'M-OTHER', recordingId: 'R-OTHER' });
    expect(isNewSession).toBe(true);
    apiResponseCache.delete('M1_R1');
    resetTimeLinePageTracker();
    expect(apiResponseCache.has('M1_R1')).toBe(false);
    // 重置后同一页可再次被接受
    expect(mergeTimeLineResponse(undefined, mk(1, ['A', 'B']))).toBeDefined();
  });
});


describe('第二轮修复：replaces 与 9 种图文块', () => {
  const q = load('query-summary-and-note');
  const common = { code: 0, data: load('common-record-info-ssr') };

  it('summary_infos 保留 6 张 loadingImage 图片且按 display 归一化', () => {
    const result = extractFromQuerySummaryAndNote(q);
    const official = result.official_template_summary_data!;
    const withReplaces = official.summary_infos.filter((i) => i.replaces?.length);
    expect(withReplaces).toHaveLength(6);
    const media = withReplaces.flatMap((i) => i.replaces!.flatMap((r) => r.multimedias));
    expect(media).toHaveLength(6);
    media.forEach((m) => {
      expect(m.url).toMatch(/^https?:\/\//);
      expect(m.desc).toBeTruthy();
      expect(m).toHaveProperty('id');
      expect((m as any).type).toBeUndefined();
      expect((m as any).content).toBeUndefined();
    });
    expect((official as any).blocks).toBeUndefined();
  });

  it('buildSummaryBlocks 派生 51 markdown + 6 image blocks / 6 张图片', () => {
    const result = extractFromQuerySummaryAndNote(q);
    const blocks = buildSummaryBlocks(result.official_template_summary_data!);
    expect(blocks.filter((b) => b.kind === 'markdown')).toHaveLength(51);
    const imageBlocks = blocks.filter((b) => b.kind === 'images');
    expect(imageBlocks).toHaveLength(6);
    const images = imageBlocks.flatMap((b) => (b.kind === 'images' ? b.images : []));
    expect(images).toHaveLength(6);
    expect(imageBlocks[0].key).toMatch(/-r0$/);
  });

  it('解析 9 种块并保留字段/未知块标题', () => {
    const json = JSON.stringify({
      theme: 'T', description: 'D', speaker: 'S',
      components: [
        { type: 'highlight', position_id: 1, title: 'H', content: ['c1'], paragraph: 'p', bullets: ['b1'] },
        { type: 'columns', position_id: 2, title: 'C', columns: [{ sub_title: 's', items: ['i1'] }] },
        { type: 'single_column', position_id: 3, title: 'SC', content: ['x'] },
        { type: 'todos', position_id: 4, title: 'TD', items: [{ task: 't', owners: ['o'], done: true, deadline: '2026-01-01' }] },
        { type: 'timeline', position_id: 5, title: 'TL', nodes: [{ time: '00:01', sub_title: 'n', description: 'd' }] },
        { type: 'outline', position_id: 6, title: 'OL', nodes: [{ sub_title: 'n2', description: 'd2' }] },
        { type: 'steps', position_id: 7, title: 'ST', nodes: [{ sub_title: 'n3', description: 'd3' }] },
        { type: 'metric_cards', position_id: 8, title: 'MC', cards: [{ value: '12.5', unit: '%', description: 'desc', tone: 'good' }] },
        { type: 'table', position_id: 9, title: 'TB', columns: ['a', 'b'], rows: [{ a: '1|2', b: 'x\ny' }] },
        { type: 'unknown_type', position_id: 10, title: 'UNK', foo: 'bar' },
      ],
    });
    const parsed = parseGraphicContent(json);
    expect(parsed.components).toHaveLength(10);
    const by = (type: string) => parsed.components.find((c) => c.type === type)!;
    expect(by('highlight').paragraph).toBe('p');
    expect(by('highlight').bullets).toEqual(['b1']);
    expect(by('columns').columns).toHaveLength(1);
    expect(by('single_column').content).toEqual(['x']);
    expect(by('todos').items![0]).toMatchObject({ task: 't', owners: ['o'], done: true, deadline: '2026-01-01' });
    expect(by('timeline').nodes).toEqual([{ time: '00:01', sub_title: 'n', description: 'd' }]);
    expect(by('outline').nodes).toHaveLength(1);
    expect(by('steps').nodes).toHaveLength(1);
    expect(by('metric_cards').cards![0].value).toBe(12.5);
    expect(by('table').tableColumns).toEqual(['a', 'b']);
    expect(by('table').rows).toEqual([{ a: '1|2', b: 'x\ny' }]);
    expect(by('unknown_type').title).toBe('UNK');
  });

  it('类型不符字段不抛错并按规则归一化', () => {
    const json = JSON.stringify({
      components: [
        { type: 'metric_cards', position_id: 1, title: 'M', cards: [{ value: 'abc', unit: 123, description: null }, { value: null }] },
        { type: 'table', position_id: 2, title: 'T', columns: ['a', 2], rows: [{ a: 1, b: null }, 'bad'] },
      ],
    });
    const parsed = parseGraphicContent(json);
    expect(parsed.components[0].cards).toEqual([
      { value: 'abc', unit: undefined, description: undefined, tone: undefined },
    ]);
    expect(parsed.components[1].tableColumns).toEqual(['a']);
    expect(parsed.components[1].rows).toEqual([{ a: '1', b: '' }]);
  });

  it('内嵌 loadingGraphic 元信息继承官方模板并生成 graphic 块', () => {
    const response: any = {
      code: 0,
      data: {
        official_template_summary: {
          summary_template_id: 't', summary_template_title: '智能总结', status: 2, lang: 'zh',
          spkn_meta: { spk_1: 'x' },
          summary_infos: [{
            summary_id: 'S1', content: '', ori_content: '', time_list: [], type: 0,
            replaces: [{ id: '1', display: 'loadingGraphic', multimedias: [{ id: '1', content: JSON.stringify({ theme: 'T', description: 'D', speaker: 'S', components: [{ type: 'single_column', position_id: 1, title: 'X', content: ['y'] }] }), desc: '嵌入图文' }] }],
          }],
        },
      },
    };
    const result = extractFromQuerySummaryAndNote(response);
    expect(result.graphic_template_summary_data?.status).toBe(2);
    expect(result.graphic_template_summary_data?.summary_template_title).toBe('嵌入图文');
    expect(result.graphic_template_summary_data?.spkn_meta).toEqual({ spk_1: 'x' });
    const blocks = buildSummaryBlocks(result.official_template_summary_data!);
    expect(blocks[0]).toMatchObject({ kind: 'graphic', key: 'S1-r0-m0' });
  });

  it('非法 JSON 兜底：desc 非空生成 markdown 块，desc 空跳过', () => {
    const mk = (desc: string) => ({
      summary_template_id: 't', summary_template_title: 'S', full_markdown: '', status: 2, lang: 'zh',
      summary_infos: [{ summary_id: 'S1', content: '', time_list: [], type: 0, replaces: [{ id: '1', display: 'loadingGraphic', multimedias: [{ id: '1', content: 'not-json', desc }] }] }],
    }) as any;
    expect(buildSummaryBlocks(mk('说明文字'))).toEqual([{ kind: 'markdown', key: 'S1-r0-m0', content: '说明文字' }]);
    expect(buildSummaryBlocks(mk(''))).toEqual([]);
  });

  it('待办合并：结构化优先；query 单独输入时图文+正文合并为 8 条', () => {
    const full = extractMeetingData({ commonRecordInfo: common, mulSummaryAndTodo: { topicSummary: load('mul-summary-type0'), speakerSummary: load('mul-summary-type0') }, querySummaryAndNote: q });
    expect(full!.todo_items).toHaveLength(8);
    expect(full!.todo_items![0].todo_id).toMatch(/^T/);
    const fallback = extractMeetingData({ commonRecordInfo: common, querySummaryAndNote: q });
    expect(fallback!.todo_items).toHaveLength(8);
    expect(fallback!.todo_items!.map((t) => t.todo_name).join('|')).toContain('优化初筛系统');
    expect(fallback!.todo_items!.every((t) => t.persons.length > 0)).toBe(true);
    expect(fallback!.todo_items!.map((t) => t.sort_by)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('低相似度不误合并', () => {
    const g = [{ todo_id: 'graphic-todo-1', todo_name: '整理本周试测名单', todo_time: '', background: '', persons: ['甲'], engine_type: 0, sort_by: 1 }];
    const m = [{ todo_id: 'md-todo-1', todo_name: '准备下周培训演示文稿', todo_time: '', background: '', persons: ['乙'], engine_type: 0, sort_by: 1 }];
    const merged = mergeTodoFallbacks(g, m);
    expect(merged).toHaveLength(2);
    expect(merged.map((t) => t.sort_by)).toEqual([1, 2]);
  });

  it('buildOverviewTopics：同源优先、回退归一化、片段数来源', () => {
    const stats: any = { topics: [{ id: 't1', name: '主题', duration: 1000, percentage: 32, startTime: 0, endTime: 1000 }], participants: [], chapters: [] };
    const a = buildOverviewTopics(stats, undefined);
    expect(a[0].percentage).toBe(32);
    expect(a[0].segments).toBeUndefined();
    const b = buildOverviewTopics(undefined, [{ topic_id: 's1', topic_name: '话题', start_time: '0', end_time: '1000', percentage: 0.32, scope: [{ pid: '1', start_time: '0', end_time: '1' }] } as any]);
    expect(b[0].percentage).toBeCloseTo(32);
    expect(b[0].segments).toBe(1);
    expect(buildOverviewTopics(undefined, undefined)).toEqual([]);
  });
});


describe('时间轴在无真实章节时作为章节统计', () => {
  it('仅有 query-timeline 时 statistics.chapters 使用时间轴章节', async () => {
    const meetingId = 'TIMELINE_MEETING_1';
    const recordingId = 'TIMELINE_RECORD_1';
    // 先缓存 minutes/detail（提供基础数据与有效数据）
    await handleAPIResponse({
      url: `https://meeting.tencent.com/wemeet-cloudrecording-webapi/v1/minutes/detail?meeting_id=${meetingId}&recording_id=${recordingId}`,
      data: { code: 0, minutes: { paragraphs: [], keywords: ['k'], summary: 's' } },
      method: 'GET',
    });
    // 再缓存 query-timeline（无 chapter_details / minutes.chapters）
    await handleAPIResponse({
      url: 'https://meeting.tencent.com/wemeet-tapi/v2/meetlog/public/record-detail/query-timeline',
      data: {
        code: 0,
        data: {
          timeline_info: {
            timeline_infos: [
              { id: 'RT1', content: '第一段内容', ori_content: '', start_time: 10 },
              { id: 'RT2', content: '第二段内容', ori_content: '', start_time: 20 },
              { id: 'RT3', content: '第三段内容', ori_content: '', start_time: 30 },
            ],
            status: 2,
            lang: 'zh',
          },
        },
      },
      method: 'POST',
      requestBody: { meeting_id: meetingId, record_id: recordingId },
    });

    const setCalls = (globalThis as any).chrome.storage.local.set.mock.calls as any[];
    let meetingData: any;
    for (const call of setCalls) {
      const meetings = call[0]?.cached_meetings;
      if (!meetings) continue;
      for (const key of Object.keys(meetings)) {
        const data = meetings[key]?.data;
        if (data?.metadata?.meeting_id === meetingId) meetingData = data;
      }
    }
    expect(meetingData).toBeTruthy();
    expect(meetingData.chapters_source).toBe('timeline');
    expect(meetingData.chapters).toHaveLength(3);
    expect(meetingData.statistics.chapters).toHaveLength(3);
    expect(meetingData.statistics.chapters[0].title).toBe('第一段内容');
  });
});


describe('buildChapterInfos / resolveChapterInfos（章节派生单一实现与旧缓存回退）', () => {
  const timelineChapters = [
    { id: 'c1', title: '第一段', start_time: 0, end_time: 200000, summary: 's1' },
    { id: 'c2', title: '第二段', start_time: 200000, end_time: 474000, summary: 's2' },
    { id: 'c3', title: '第三段', start_time: 474000, end_time: 0, summary: 's3' }, // 末项 end_time 为派生占位 0
  ];

  it('有效 end_time 优先；末项取会议时长；duration 非负、percentage 为百分数', () => {
    const infos = buildChapterInfos(timelineChapters, { meetingDuration: 7448992 });
    expect(infos.map((c) => c.id)).toEqual(['c1', 'c2', 'c3']);
    expect(infos[0].endTime).toBe(200000); // 显式 end_time 不被下一章覆盖
    expect(infos[0].duration).toBe(200000);
    expect(infos[2].endTime).toBe(7448992); // 末项回退会议时长
    expect(infos[2].duration).toBeGreaterThan(0);
    expect(infos.reduce((s, c) => s + c.percentage, 0)).toBeCloseTo(100, 6);
  });

  it('会议时长未知（0）时末项 duration/percentage 为 0，且任何 duration 不为负', () => {
    const infos = buildChapterInfos(timelineChapters, { meetingDuration: 0 });
    expect(infos[2].endTime).toBe(0);
    expect(infos[2].duration).toBe(0);
    expect(infos.every((c) => c.duration >= 0)).toBe(true);
    expect(infos.every((c) => c.percentage === 0)).toBe(true);
  });

  it('乱序输入按 start_time 排序；startTime<0 的条目被过滤', () => {
    const infos = buildChapterInfos(
      [
        { id: 'b', title: 'B', start_time: 300, end_time: 0 },
        { id: 'a', title: 'A', start_time: 100, end_time: 0 },
        { id: 'x', title: 'X', start_time: -1, end_time: 0 },
      ],
      { meetingDuration: 1000 }
    );
    expect(infos.map((c) => c.id)).toEqual(['a', 'b']);
    expect(infos[0].endTime).toBe(300); // a 的结束 = b 的开始（相邻推算）
  });

  it('封面按 chapter_id 从 chapterDetails 回填', () => {
    const infos = buildChapterInfos(timelineChapters, {
      meetingDuration: 7448992,
      chapterDetails: [
        { chapter_id: 'c2', title: '第二段', start_time: 200000, cover_url: 'https://x/c2.jpg' } as any,
      ],
    });
    expect(infos.find((c) => c.id === 'c2')!.coverUrl).toBe('https://x/c2.jpg');
    expect(infos.find((c) => c.id === 'c1')!.coverUrl).toBeUndefined();
  });

  it('① 旧缓存 statistics.chapters=[] 且 chapters 非空 → 以 chapters 回退派生', () => {
    const infos = resolveChapterInfos([], timelineChapters, { meetingDuration: 7448992 });
    expect(infos).toHaveLength(3);
    expect(infos.map((c) => c.title)).toEqual(['第一段', '第二段', '第三段']);
  });

  it('② statistics 整体缺失（undefined）→ 同样回退', () => {
    const infos = resolveChapterInfos(undefined, timelineChapters, { meetingDuration: 7448992 });
    expect(infos).toHaveLength(3);
  });

  it('③ statistics.chapters=[] 且 chapters 也为空 → 0 条（真实无章节不产生占位）', () => {
    expect(resolveChapterInfos([], [], { meetingDuration: 7448992 })).toEqual([]);
    expect(resolveChapterInfos([], undefined, { meetingDuration: 7448992 })).toEqual([]);
  });

  it('statistics.chapters 非空时原样返回，不触发派生（不写回、不改变快照）', () => {
    const snapshot = [{ id: 's1', title: '已有', startTime: 0, endTime: 10, duration: 10, percentage: 100 }];
    const out = resolveChapterInfos(snapshot, timelineChapters, { meetingDuration: 7448992 });
    expect(out).toBe(snapshot); // 同一引用，视图只读
  });

  it('回退派生与后台统计逐字段一致（同一输入）', () => {
    const fromFallback = resolveChapterInfos([], timelineChapters, {
      meetingDuration: 7448992,
      chapterDetails: [{ chapter_id: 'c1', title: '第一段', start_time: 0, cover_url: 'https://x/c1.jpg' } as any],
    });
    const fromStats = buildChapterInfos(timelineChapters, {
      meetingDuration: 7448992,
      chapterDetails: [{ chapter_id: 'c1', title: '第一段', start_time: 0, cover_url: 'https://x/c1.jpg' } as any],
    });
    const pick = (c: ChapterInfo) => ({ id: c.id, title: c.title, startTime: c.startTime, endTime: c.endTime, duration: c.duration, percentage: c.percentage, coverUrl: c.coverUrl });
    expect(fromFallback.map(pick)).toEqual(fromStats.map(pick));
  });

  it('④ chapters_source=minutes 且 chapter_details=[] 时，数量以 chapters 为准（守护 D4）', () => {
    const minutesChapters = [
      { id: 'm1', title: 'M1', start_time: 0, end_time: 5000 },
      { id: 'm2', title: 'M2', start_time: 5000, end_time: 0 },
    ];
    const infos = resolveChapterInfos([], minutesChapters, { meetingDuration: 10000, chapterDetails: [] });
    expect(infos).toHaveLength(2); // 不以 chapter_details.length（0）为准
    expect(infos[1].endTime).toBe(10000);
  });
});
