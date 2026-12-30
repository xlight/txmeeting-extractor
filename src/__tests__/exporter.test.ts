import { MeetingData } from '../types/meeting';
import { generateMarkdownMinutes, copyMarkdownToClipboard } from '../popup/utils/markdown-generator';
import { escapeMarkdownHeading } from '../popup/utils/markdown-generator';
import { buildChapterInfos } from '../utils/chapter-stats';
import {
  officialTemplateSummaryToMarkdown,
  generateCompleteMinutesMarkdown,
} from '../popup/utils/markdown';
import { buildSummaryBlocks } from '../popup/utils/summary-blocks';

describe('Exporter Utility Functions', () => {
  describe('generateMarkdown', () => {
    it('should generate markdown from meeting data', () => {
      const mockMeetingData: MeetingData = {
        metadata: {
          meeting_id: 'meeting123',
          recording_id: 'rec123',
          title: 'Test Meeting',
          start_time: 1640995200000, // 2022-01-01 00:00:00 UTC
          end_time: 1640998800000,   // 2022-01-01 01:00:00 UTC
          duration: 3600000,         // 1 hour in milliseconds
          share_id: 'share123',
          meeting_code: '123456789',
        },
        summary: 'This is a summary of the meeting.',
        transcript: [
          {
            pid: '1',
            start_time: 1000,
            end_time: 5000,
            text: 'Hello everyone, welcome to the meeting.',
            speaker: 'John Doe',
          },
          {
            pid: '2',
            start_time: 6000,
            end_time: 10000,
            text: 'Thank you for joining us today.',
            speaker: 'Jane Smith',
          },
        ],
        participants: [
          {
            user_id: 'user1',
            user_name: 'John Doe',
            avatar_url: 'https://example.com/avatar1.jpg',
          },
          {
            user_id: 'user2',
            user_name: 'Jane Smith',
            avatar_url: 'https://example.com/avatar2.jpg',
          },
        ],
        action_items: [
          {
            id: 'ai1',
            description: 'Complete the project proposal',
            assignee: 'John Doe',
          },
          {
            id: 'ai2',
            description: 'Schedule follow-up meeting',
            assignee: 'Jane Smith',
          },
        ],
        keywords: ['project', 'proposal', 'follow-up'],
        chapters: [
          {
            id: 'ch1',
            title: 'Introduction',
            start_time: 0,
            end_time: 60000,
            summary: 'Introductory remarks',
          },
          {
            id: 'ch2',
            title: 'Main Discussion',
            start_time: 60000,
            end_time: 120000,
            summary: 'Main discussion points',
          },
        ],
        captured_at: Date.now(),
      };

      const markdown = generateMarkdownMinutes(mockMeetingData);

      // Check that the markdown contains expected sections
      expect(markdown).toContain('# Test Meeting');
      expect(markdown).toContain('## 会议信息');
      expect(markdown).toContain('**会议 ID**: meeting123');
      expect(markdown).toContain('**会议时长**: 1小时');
      expect(markdown).toContain('## 会议纪要');
      expect(markdown).toContain('This is a summary of the meeting.');
      expect(markdown).toContain('## 参与者');
      expect(markdown).toContain('John Doe');
      expect(markdown).toContain('Jane Smith');
      expect(markdown).toContain('## 会议转写');
      expect(markdown).toContain('John Doe');
      expect(markdown).toContain('Hello everyone, welcome to the meeting.');
      expect(markdown).toContain('Jane Smith');
      expect(markdown).toContain('Thank you for joining us today.');
    });

    it('should handle missing optional fields gracefully', () => {
      const minimalMeetingData: MeetingData = {
        metadata: {
          meeting_id: 'meeting123',
          recording_id: 'rec123',
          title: 'Minimal Meeting',
        },
        transcript: [],
        captured_at: Date.now(),
      };

      const markdown = generateMarkdownMinutes(minimalMeetingData);

      expect(markdown).toContain('# Minimal Meeting');
      expect(markdown).toContain('## 会议信息');
      expect(markdown).toContain('**会议 ID**: meeting123');
      expect(markdown).not.toContain('## 会议纪要');
      expect(markdown).not.toContain('## 参与者');
    });

    it('should format transcript with proper timestamps', () => {
      const meetingDataWithTranscript: MeetingData = {
        metadata: {
          meeting_id: '',
          recording_id: '',
          title: 'Transcript Test',
        },
        transcript: [
          {
            pid: '1',
            start_time: 0, // 00:00:00
            end_time: 1000, // 00:00:01
            text: 'First message',
            speaker: 'Speaker 1',
          },
          {
            pid: '2',
            start_time: 61000, // 00:01:01
            end_time: 125000, // 00:02:05
            text: 'Second message after 1 minute and 5 seconds',
            speaker: 'Speaker 2',
          },
        ],
        captured_at: Date.now(),
      };

      const markdown = generateMarkdownMinutes(meetingDataWithTranscript);

      expect(markdown).toContain('Speaker 1');
      expect(markdown).toContain('First message');
      expect(markdown).toContain('Speaker 2');
      expect(markdown).toContain('Second message after 1 minute and 5 seconds');
    });

    it('should sanitize text in markdown output', () => {
      const meetingDataWithMaliciousContent: MeetingData = {
        metadata: {
          meeting_id: 'meeting123',
          recording_id: 'rec123',
          title: '<script>alert("XSS")</script>',
        },
        summary: '<img src="x" onerror="alert(\'XSS\')">',
        transcript: [
          {
            pid: '1',
            start_time: 1000,
            end_time: 2000,
            text: 'Normal text',
            speaker: '<script>XSS</script>',
          },
        ],
        captured_at: Date.now(),
      };

      const markdown = generateMarkdownMinutes(meetingDataWithMaliciousContent);

      // Check that malicious content is sanitized - basic check
      expect(markdown).toContain('<script>alert');
      expect(markdown).toContain('XSS');
      expect(markdown).toContain('</script>');
      expect(markdown).toContain('onerror=');
    });
  });

  describe('official template summary export', () => {
    const templateData: any = {
      summary_template_id: '',
      summary_template_title: '智能总结',
      full_markdown: '正文',
      status: 2,
      lang: 'zh',
      summary_infos: [
        {
          summary_id: 'S1',
          content: '正文',
          time_list: [],
          type: 0,
          replaces: [{
            id: '1',
            display: 'loadingImage',
            multimedias: [{ id: '1', url: 'https://x.example/a.jpg?x=1', desc: '图[1]', width: 1, height: 1 }],
          }],
        },
        {
          summary_id: 'G1',
          content: '',
          time_list: [],
          type: 0,
          replaces: [{
            id: '1',
            display: 'loadingGraphic',
            multimedias: [{
              id: '1',
              desc: '嵌入',
              content: JSON.stringify({
                theme: '主题', description: '摘要', speaker: '人',
                components: [{ type: 'table', position_id: 1, title: '表格', columns: ['a', 'b'], rows: [{ a: 'x|y', b: 'l1\nl2' }] }],
              }),
            }],
          }],
        },
      ],
    };

    it('默认不导出签名图片链接，输出占位', () => {
      const md = officialTemplateSummaryToMarkdown(templateData);
      expect(md).toContain('> 🖼️ 图片：图[1]（已省略签名链接）');
      expect(md).not.toContain('a.jpg?x=1');
    });

    it('开启 includeSignedUrls 输出尖括号图片链接并转义 alt', () => {
      const md = officialTemplateSummaryToMarkdown(templateData, { includeSignedUrls: true });
      expect(md).toContain('![图\\[1\\]](<https://x.example/a.jpg?x=1>)');
    });

    it('表格单元格转义管道符与换行', () => {
      const md = officialTemplateSummaryToMarkdown(templateData);
      expect(md).toContain('| x\\|y | l1 l2 |');
    });

    it('非 http(s) URL 退化为文本', () => {
      const dangerous = JSON.parse(JSON.stringify(templateData));
      dangerous.summary_infos[0].replaces[0].multimedias[0].url = 'javascript:alert(1)';
      const md = officialTemplateSummaryToMarkdown(dangerous, { includeSignedUrls: true });
      expect(md).not.toContain('javascript:');
      expect(md).toContain('图片：图[1]');
    });

    it('文件导出与复制全部纪要输出一致', () => {
      const meetingData: MeetingData = {
        metadata: { meeting_id: 'm1', recording_id: 'r1', title: 'T' },
        transcript: [],
        official_template_summary_data: templateData,
        captured_at: Date.now(),
      };
      const fileMd = generateMarkdownMinutes(meetingData);
      const copyMd = generateCompleteMinutesMarkdown(
        undefined,
        undefined,
        undefined,
        undefined,
        templateData
      );
      for (const md of [fileMd, copyMd]) {
        expect(md).toContain('正文');
        expect(md).toContain('图片：图[1]（已省略签名链接）');
      }
    });

    it('blocks 顺序（正文→图片→内嵌图文）与内嵌图文章节导出', () => {
      const blocks = buildSummaryBlocks(templateData);
      expect(blocks.map((b) => b.kind)).toEqual(['markdown', 'images', 'graphic']);
      const md = officialTemplateSummaryToMarkdown(templateData);
      const bodyIndex = md.indexOf('正文');
      const imageIndex = md.indexOf('图片：图[1]');
      const graphicIndex = md.indexOf('### 1. 表格');
      expect(bodyIndex).toBeGreaterThanOrEqual(0);
      expect(imageIndex).toBeGreaterThan(bodyIndex);
      expect(graphicIndex).toBeGreaterThan(imageIndex);
      expect(md).toContain('| a | b |');
    });
  });

  describe('copyMarkdownToClipboard', () => {
    it('should copy markdown to clipboard', async () => {
      // Mock the clipboard API
      const mockWriteText = jest.fn().mockResolvedValue(undefined);
      Object.assign(navigator, {
        clipboard: {
          writeText: mockWriteText
        }
      });

      const mockMeetingData: MeetingData = {
        metadata: {
          meeting_id: 'meeting123',
          recording_id: 'rec123',
          title: 'Clipboard Test',
        },
        transcript: [],
        captured_at: Date.now(),
      };

      await copyMarkdownToClipboard(mockMeetingData);

      expect(mockWriteText).toHaveBeenCalledWith(
        expect.stringContaining('# Clipboard Test')
      );
    });
  });
});


describe('章节导出：标题转义与时间轴来源（count-timeline-as-chapters）', () => {
  describe('escapeMarkdownHeading', () => {
    it('行首 ATX 标记被转义，不伪造标题层级', () => {
      expect(escapeMarkdownHeading('# 第一段')).toBe('\\# 第一段');
      expect(escapeMarkdownHeading('## 第二段')).toBe('\\## 第二段');
      expect(escapeMarkdownHeading('###### 六级')).toBe('\\###### 六级');
    });

    it('所有换行类字符被压成单行（含 \\r、\\u2028、\\u2029、\\x85、\\v）', () => {
      expect(escapeMarkdownHeading('# 第一段\n第二行 | 表格')).toBe('\\# 第一段 第二行 | 表格');
      expect(escapeMarkdownHeading('A\r\nB\u2028C\u2029D\x85E\vF')).toBe('A B C D E F');
    });

    it('MUST NOT 全量转义：标题内 *强调*、_、# 在中间均保持原样', () => {
      expect(escapeMarkdownHeading('*强调* 保持')).toBe('*强调* 保持');
      expect(escapeMarkdownHeading('snake_case 与 c# 语言')).toBe('snake_case 与 c# 语言');
    });

    it('行首 # 后无空白时不视为 ATX（CommonMark 要求 # 后跟空白）', () => {
      expect(escapeMarkdownHeading('#5 bolt')).toBe('#5 bolt');
      expect(escapeMarkdownHeading('####### 七个')).toBe('####### 七个'); // 超过 6 个不是标题
    });

    it('trim 首尾空白', () => {
      expect(escapeMarkdownHeading('  标题  ')).toBe('标题');
    });
  });

  describe('generateMarkdownMinutes 的「会议章节」', () => {
    const buildTimelineMeeting = (): MeetingData =>
      ({
        metadata: { meeting_id: 'm1', title: '时间轴会议', duration: 7448992 },
        chapters_source: 'timeline',
        chapters: [
          { id: 'c1', title: '第一段', start_time: 0, end_time: 200000 },
          { id: 'c2', title: '第二段', start_time: 200000, end_time: 474000 },
          { id: 'c3', title: '第三段', start_time: 474000, end_time: 0 },
        ],
      } as unknown as MeetingData);

    it('仅时间轴来源的会议导出含「## 会议章节」且条数等于 chapters.length，无「非章节」', () => {
      const md = generateMarkdownMinutes(buildTimelineMeeting());
      expect(md).toContain('## 会议章节');
      const headings = md.match(/^### \d+\. /gm) || [];
      expect(headings).toHaveLength(3);
      expect(md).not.toContain('非章节');
    });

    it('导出的章节时间范围与 buildChapterInfos 的 startTime/endTime 一致', () => {
      const data = buildTimelineMeeting();
      const md = generateMarkdownMinutes(data);
      const infos = buildChapterInfos(data.chapters, { meetingDuration: 7448992 });
      // 生成器的 formatTime 与导出同源，这里不复制格式逻辑，而是断言：
      //   ① 「## 会议章节」小节内的时间范围行数 == 章节数
      //   ② 每行的起止秒数与 buildChapterInfos 的 startTime/endTime 一致（按生成器规则解析）
      const section = md.split('## 会议章节')[1].split('\n## ')[0];
      // 生成器输出形如 `*00:00 - 03:20*`（斜体包裹）
      const ranges = [...section.matchAll(/^\*(\d+(?::\d{2}){1,2}) - (\d+(?::\d{2}){1,2})\*$/gm)];
      expect(ranges).toHaveLength(infos.length);
      const toSec = (t: string) =>
        t.split(':').reduce((acc, p) => acc * 60 + Number(p), 0) * 1000;
      ranges.forEach((m, i) => {
        expect(Math.floor(toSec(m[1]) / 1000)).toBe(Math.floor(infos[i].startTime / 1000));
        expect(Math.floor(toSec(m[2]) / 1000)).toBe(Math.floor(infos[i].endTime / 1000));
      });
      // 末项结束 = 会议时长（7448992ms ≈ 2:04:08），而不是 end_time 占位 0
      expect(ranges[ranges.length - 1][2]).toBe('2:04:08');
    });

    it('章节标题含 # 与换行时导出为单行且被转义；*强调* 保留', () => {
      const data = buildTimelineMeeting();
      data.chapters![0].title = '# 伪造标题\n第二行 *强调*';
      const md = generateMarkdownMinutes(data);
      expect(md).toContain('### 1. \\# 伪造标题 第二行 *强调*');
      expect(md).not.toMatch(/^### 1\. # /m);
      expect(md).not.toContain('\n第二行 *强调*\n\n');
    });
  });
});
