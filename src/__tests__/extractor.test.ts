import {
  extractMeetingData,
  extractFromMinutesDetail,
  extractFromCommonRecordInfo,
  sanitizeText,
  formatTimestamp,
  validateMeetingData,
  extractFromFullSummary,
  extractFromChapter,
  extractFromTimeLine,
  extractFromMulSummaryAndTodo,
  extractFromSmartTopic,
  extractFromMultiRecordFile,
  extractFromQuerySummaryAndNote,
  extractFromQueryTimeline,
  extractTodosFromMarkdown,
} from '../utils/extractor';
import { formatDuration } from '../utils/format';
import {
  MinutesDetailResponse,
  CommonRecordInfoResponse,
  GetFullSummaryResponse,
  GetChapterResponse,
  GetTimeLineResponse,
  GetMulSummaryAndTodoResponse,
  GetSmartTopicResponse,
  GetMultiRecordFileResponse,
  QuerySummaryAndNoteResponse,
  QueryTimelineResponse,
} from '../types/meeting';

describe('Extractor Utility Functions', () => {
  describe('extractFromMinutesDetail', () => {
    it('should extract data from minutes detail response', () => {
      const mockResponse: MinutesDetailResponse = {
        code: 0,
        minutes: {
          lang: 'zh-CN',
          paragraphs: [
            {
              pid: '1',
              lang: 'zh-CN',
              start_time: 1000,
              end_time: 2000,
              sentences: [
                {
                  sid: 's1',
                  start_time: 1000,
                  end_time: 1500,
                  words: [
                    {
                      wid: 'w1',
                      start_time: 1000,
                      end_time: 1250,
                      text: '你好',
                    },
                    {
                      wid: 'w2',
                      start_time: 1250,
                      end_time: 1500,
                      text: '世界',
                    },
                  ],
                },
              ],
              speaker: {
                user_id: 'user1',
                user_name: '张三',
              },
            },
          ],
          keywords: ['关键词1', '关键词2'],
          chapters: [
            {
              chapter_id: 'ch1',
              title: '第一章',
              start_time: 0,
              end_time: 10000,
              summary: '第一章摘要',
            },
          ],
          summary: '会议总结',
          action_items: [
            {
              id: 'ai1',
              content: '完成项目计划',
              assignee: '李四',
            },
          ],
        },
      };

      const result = extractFromMinutesDetail(mockResponse);

      expect(result.transcript!).toHaveLength(1);
      expect(result.transcript![0]).toEqual({
        pid: '1',
        start_time: 1000,
        end_time: 2000,
        text: '你好世界',
        speaker: '张三',
        speaker_id: 'user1',
      });

      expect(result.keywords).toEqual(['关键词1', '关键词2']);
      expect(result.chapters).toHaveLength(1);
      expect(result.chapters![0]).toEqual({
        id: 'ch1',
        title: '第一章',
        start_time: 0,
        end_time: 10000,
        summary: '第一章摘要',
      });

      expect(result.summary).toBe('会议总结');
      expect(result.action_items).toHaveLength(1);
      expect(result.action_items![0]).toEqual({
        id: 'ai1',
        description: '完成项目计划',
        assignee: '李四',
      });
    });

    it('should return empty object for invalid response', () => {
      const mockResponse: MinutesDetailResponse = {
        code: 1,
        minutes: undefined,
      };

      const result = extractFromMinutesDetail(mockResponse);
      expect(result).toEqual({});
    });
  });

  describe('extractFromCommonRecordInfo', () => {
    it('should extract data from common record info response', () => {
      const mockResponse: CommonRecordInfoResponse = {
        code: 0,
        data: {
          sharing_id: 'sharing123',
          pk_meeting_info_id: 'pk123',
          meeting_info: {
            subject: '会议主题',
            origin_subject: '原始主题',
            meeting_code: '123456789',
            meeting_id: 'meeting123',
            start_time: '1640995200000',
            end_time: '1640998800000',
            meeting_type: 1,
            is_rooms: false,
            is_oversea: false,
            hybrid_meeting_type: 0,
          },
          recordings: [
            {
              id: 'rec123',
              sharing_id: 'sharing123',
              name: '录制1',
              start_time: '1640995200000',
              end_time: '1640998800000',
              duration: '3600000',
              size: '1024000',
              state: 1,
            },
          ],
          meeting_members: [
            {
              app_uid: 'uid1',
              user_name: '张三',
              avatar_url: 'https://example.com/avatar.jpg',
            },
            {
              app_uid: 'uid2',
              user_name: '李四',
              avatar_url: 'https://example.com/avatar2.jpg',
            },
          ],
          share_id: 'share123',
        },
      };

      const result = extractFromCommonRecordInfo(mockResponse);

      expect(result.metadata).toBeDefined();
      expect(result.metadata!.meeting_id).toBe('meeting123');
      expect(result.metadata!.recording_id).toBe('rec123');
      expect(result.metadata!.title).toBe('会议主题');
      expect(result.metadata!.start_time).toBe(1640995200000);
      expect(result.metadata!.end_time).toBe(1640998800000);
      expect(result.metadata!.duration).toBe(3600000);
      expect(result.metadata!.share_id).toBe('share123');
      expect(result.metadata!.meeting_code).toBe('123456789');
      expect(result.metadata!.pk_meeting_info_id).toBe('pk123');

      expect(result.participants).toHaveLength(2);
      expect(result.participants![0]).toEqual({
        user_id: 'uid1',
        user_name: '张三',
        avatar_url: 'https://example.com/avatar.jpg',
      });
      expect(result.participants![1]).toEqual({
        user_id: 'uid2',
        user_name: '李四',
        avatar_url: 'https://example.com/avatar2.jpg',
      });

      expect(result.recording_info).toBeDefined();
      expect(result.recording_info!.id).toBe('rec123');
    });

    it('should return empty object for invalid response', () => {
      const mockResponse: CommonRecordInfoResponse = {
        code: 1,
        data: undefined,
      };

      const result = extractFromCommonRecordInfo(mockResponse);
      expect(result).toEqual({});
    });
    it('should extract creator and share info from common record info', () => {
      const mockResponse: CommonRecordInfoResponse = {
        code: 0,
        data: {
          pk_meeting_info_id: 'pk1',
          meeting_info: {
            meeting_id: 'm1',
            subject: '5YiY',
            start_time: '1786602658000',
            end_time: '1786610755000',
            meeting_code: '309625855',
          },
          recordings: [
            {
              id: 'rec123',
              sharing_id: 'sh1',
              name: '录制1',
              start_time: '1786602660959',
              end_time: '1786610755648',
              duration: '8090720',
              size: '154731313',
              state: 3,
              view_count: 7,
              download_count: 0,
            },
          ],
          record_creator: {
            creator_uid: 'uid1',
            creator_name: '刘振江',
            creator_appId: '200000001',
          },
          allow_download: false,
          sharing_state: '1',
          pwd: '',
          total_view_counts: '0',
          total_download_counts: '0',
        },
      };
      const result = extractFromCommonRecordInfo(mockResponse);
      expect(result.creator).toEqual({ uid: 'uid1', name: '刘振江', app_id: '200000001' });
      expect(result.share_info).toEqual({
        allow_download: false,
        sharing_state: '1',
        has_password: false,
        total_view_count: 0,
        total_download_count: 0,
      });
    });

    it('should fallback creator name and detect password from share info', () => {
      const mockResponse: CommonRecordInfoResponse = {
        code: 0,
        data: {
          pk_meeting_info_id: 'pk2',
          meeting_info: { meeting_id: 'm2', subject: 'aGVsbG8=', meeting_code: '309625855', start_time: '0', end_time: '0' },
          record_creator: { creator_name: '', creator_nick_name: '昵称', creator_appId: 'app1' },
          sharing_pwd: '123456',
          allow_download: true,
        },
      };
      const result = extractFromCommonRecordInfo(mockResponse);
      expect(result.creator!.name).toBe('昵称');
      expect(result.share_info!.has_password).toBe(true);
      expect(result.share_info!.allow_download).toBe(true);
    });
  });

  describe('extractMeetingData', () => {
    it('should merge data from multiple API responses', () => {
      const minutesDetail: MinutesDetailResponse = {
        code: 0,
        minutes: {
          lang: 'zh-CN',
          paragraphs: [
            {
              pid: '1',
              lang: 'zh-CN',
              start_time: 1000,
              end_time: 2000,
              sentences: [
                {
                  sid: 's1',
                  start_time: 1000,
                  end_time: 2000,
                  words: [
                    {
                      wid: 'w1',
                      start_time: 1000,
                      end_time: 2000,
                      text: '会议开始',
                    },
                  ],
                },
              ],
              speaker: {
                user_id: 'user1',
                user_name: '张三',
              },
            },
          ],
          summary: '会议总结',
        },
      };

      const commonRecordInfo: CommonRecordInfoResponse = {
        code: 0,
        data: {
          sharing_id: 'sharing123',
          pk_meeting_info_id: 'pk123',
          meeting_info: {
            subject: '会议主题',
            meeting_code: '123456789',
            meeting_id: 'meeting123',
            start_time: '1640995200000',
            end_time: '1640998800000',
            meeting_type: 1,
            is_rooms: false,
            is_oversea: false,
            hybrid_meeting_type: 0,
          },
          recordings: [
            {
              id: 'rec123',
              sharing_id: 'sharing123',
              name: '录制1',
              start_time: '1640995200000',
              end_time: '1640998800000',
              duration: '3600000',
              size: '1024000',
              state: 1,
            },
          ],
          meeting_members: [
            {
              app_uid: 'uid1',
              user_name: '张三',
            },
          ],
        },
      };

      const result = extractMeetingData({
        minutesDetail,
        commonRecordInfo,
      });

      expect(result).toBeDefined();
      expect(result!.metadata.meeting_id).toBe('meeting123');
      expect(result!.metadata.recording_id).toBe('rec123');
      expect(result!.transcript).toHaveLength(1);
      expect(result!.summary).toBe('会议总结');
      expect(result!.participants).toHaveLength(1);
    });

    it('should handle missing data gracefully', () => {
      const result = extractMeetingData({});
      expect(result).toBeNull();
    });
  });

  describe('sanitizeText', () => {
    it('should sanitize text to prevent XSS', () => {
      const maliciousText = '<script>alert("XSS")</script>';
      const sanitized = sanitizeText(maliciousText);

      expect(sanitized).toBe(
        '&lt;script&gt;alert(&quot;XSS&quot;)&lt;&#x2F;script&gt;'
      );
    });

    it('should handle normal text correctly', () => {
      const normalText = 'Hello, World!';
      const sanitized = sanitizeText(normalText);

      expect(sanitized).toBe('Hello, World!');
    });

    it('should handle empty text', () => {
      const emptyText = '';
      const sanitized = sanitizeText(emptyText);

      expect(sanitized).toBe('');
    });
  });

  describe('formatTimestamp', () => {
    it('should format timestamp to readable format', () => {
      const timestamp = 1640995200000; // 2022-01-01 00:00:00 UTC
      const formatted = formatTimestamp(timestamp);

      // Format depends on local timezone, but should contain date/time elements
      expect(formatted).toContain('2022');
    });
  });

  describe('formatDuration', () => {
    it('should format duration in milliseconds to readable format', () => {
      expect(formatDuration(5000)).toBe('5秒');
      expect(formatDuration(120000)).toBe('2分钟0秒');
      expect(formatDuration(7200000)).toBe('2小时0分钟');
    });
  });

  describe('validateMeetingData', () => {
    it('should validate complete meeting data', () => {
      const validData = {
        metadata: {
          meeting_id: 'meeting123',
          recording_id: 'rec123',
          title: 'Valid Meeting',
        },
        transcript: [
          {
            pid: '1',
            start_time: 1000,
            end_time: 2000,
            text: 'Test transcript',
            speaker: 'Speaker',
          },
        ],
        captured_at: Date.now(),
      };

      const result = validateMeetingData(validData as any);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should detect missing required fields', () => {
      const invalidData = {
        metadata: {
          meeting_id: '',
          recording_id: '',
          title: '未命名会议',
        },
        transcript: [],
        captured_at: Date.now(),
      };

      const result = validateMeetingData(invalidData as any);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('缺少会议 ID 或录制 ID');
      expect(result.errors).toContain('没有转写数据');
    });
  });

  describe('extractFromFullSummary', () => {
    it('should extract full summary data', () => {
      const mockResponse: GetFullSummaryResponse = {
        code: 0,
        data: {
          full_summary: '这是一份完整的会议纪要',
          summary_deal_status: 2,
          lang: 'zh-CN',
        },
      };

      const result = extractFromFullSummary(mockResponse);
      expect(result.full_summary).toEqual({
        full_summary: '这是一份完整的会议纪要',
        summary_deal_status: 2,
        lang: 'zh-CN',
      });
    });

    it('should return empty for invalid response', () => {
      const mockResponse: GetFullSummaryResponse = {
        code: 1,
        data: undefined,
      };

      const result = extractFromFullSummary(mockResponse);
      expect(result).toEqual({});
    });
  });

  describe('extractFromChapter', () => {
    it('should extract chapter details', () => {
      const mockResponse: GetChapterResponse = {
        code: 0,
        data: {
          chapter_list: [
            {
              chapter_id: 'ch1',
              title: '第一章',
              start_time: 0,
              end_time: 10000,
              summary: '第一章摘要',
              chapter_type: 1,
              lang: 'zh-CN',
            },
          ],
        },
      };

      const result = extractFromChapter(mockResponse);
      expect(result.chapter_details).toHaveLength(1);
      expect(result.chapter_details![0]).toEqual({
        chapter_id: 'ch1',
        title: '第一章',
        start_time: 0,
        end_time: 10000,
        summary: '第一章摘要',
        chapter_type: 1,
        lang: 'zh-CN',
      });
    });

    it('should return empty for invalid response', () => {
      const mockResponse: GetChapterResponse = {
        code: 1,
        data: undefined,
      };

      const result = extractFromChapter(mockResponse);
      expect(result).toEqual({});
    });
  });

  describe('extractFromTimeLine', () => {
    it('should extract timeline events', () => {
      const mockResponse: GetTimeLineResponse = {
        code: 0,
        data: {
          timeline_list: [
            {
              event_id: 'ev1',
              event_time: 5000,
              event_type: 1,
              event_title: '事件标题',
              event_content: '事件内容',
              participants: ['张三', '李四'],
            },
          ],
        },
      };

      const result = extractFromTimeLine(mockResponse);
      expect(result.timeline).toHaveLength(1);
      expect(result.timeline![0]).toEqual({
        event_id: 'ev1',
        event_time: 5000,
        event_type: 1,
        event_title: '事件标题',
        event_content: '事件内容',
        participants: ['张三', '李四'],
      });
    });

    it('should return empty for invalid response', () => {
      const mockResponse: GetTimeLineResponse = {
        code: 1,
        data: undefined,
      };

      const result = extractFromTimeLine(mockResponse);
      expect(result).toEqual({});
    });
  });

  describe('extractFromMulSummaryAndTodo', () => {
    it('should extract multiple summary types', () => {
      const mockResponses = {
        topicSummary: {
          code: 0,
          data: {
            topic_summary: {
              begin_summary: '开始总结',
              sub_points: [
                {
                  title: '要点1',
                  content: '要点内容1',
                },
              ],
              end_summary: '结束总结',
              summary_status: 2,
              lang: 'zh-CN',
              model_status: 1,
            },
          },
        } as unknown as GetMulSummaryAndTodoResponse,
        chapterSummary: {
          code: 0,
          data: {
            chapter_summary: {
              summary_list: [
                {
                  chapter_id: 'ch1',
                  chapter_title: '章节标题',
                  summary: '章节摘要',
                  start_time: 0,
                  end_time: 10000,
                },
              ],
              summary_status: 2,
              lang: 'zh-CN',
              model_status: 1,
            },
          },
        } as unknown as GetMulSummaryAndTodoResponse,
        speakerSummary: {
          code: 0,
          data: {
            speaker_summary: {
              speakers_opinions: [
                {
                  speaker_id: 'sp1',
                  sub_points: [
                    {
                      sub_point_title: '观点标题',
                      sub_point_vec_items: [
                        {
                          point: '具体观点',
                          refs: [],
                        },
                      ],
                    },
                  ],
                },
              ],
              custom_summary: '自定义摘要',
              orig_custom_summary: '原始摘要',
              summary_status: 2,
              lang: 'zh-CN',
              model_status: 1,
            },
            todo: {
              todo_list: [
                {
                  todo_id: 'td1',
                  todo_name: '待办事项',
                  todo_time: '2022-01-01',
                  background: '背景信息',
                  persons: ['张三'],
                  engine_type: 1,
                  sort_by: 1,
                },
              ],
              todo_status: 2,
            },
          },
        } as GetMulSummaryAndTodoResponse,
      };

      const result = extractFromMulSummaryAndTodo(mockResponses);

      expect(result.topic_summary_data).toBeDefined();
      expect(result.chapter_summary_data).toBeDefined();
      expect(result.speaker_summary_data).toBeDefined();
      expect(result.todo_items).toHaveLength(1);
    });

    it('should handle missing responses', () => {
      const result = extractFromMulSummaryAndTodo({});
      expect(result).toEqual({});
    });
  });

  describe('extractFromSmartTopic', () => {
    it('should extract smart topics', () => {
      const mockResponse: GetSmartTopicResponse = {
        code: 0,
        data: {
          topic_infos: [
            {
              topic_id: 'tp1',
              topic_name: '话题名称',
              start_time: '1640995200000',
              end_time: '1640995300000',
              percentage: 10,
              scope: [
                {
                  pid: 'p1',
                  start_time: '1640995200000',
                  end_time: '1640995250000',
                },
              ],
            },
          ],
        },
      };

      const result = extractFromSmartTopic(mockResponse);
      expect(result.smart_topics).toHaveLength(1);
      expect(result.smart_topics![0]).toEqual({
        topic_id: 'tp1',
        topic_name: '话题名称',
        start_time: '1640995200000',
        end_time: '1640995300000',
        percentage: 10,
        scope: [
          {
            pid: 'p1',
            start_time: '1640995200000',
            end_time: '1640995250000',
          },
        ],
      });
    });

    it('should return empty for invalid response', () => {
      const mockResponse: GetSmartTopicResponse = {
        code: 1,
        data: undefined,
      };

      const result = extractFromSmartTopic(mockResponse);
      expect(result).toEqual({});
    });
  });

  describe('extractFromMultiRecordFile', () => {
    it('should extract recording files', () => {
      const mockResponse: GetMultiRecordFileResponse = {
        code: 0,
        data: {
          file_list: [
            {
              file_id: 'f1',
              file_type: 'video',
              file_name: 'recording.mp4',
              file_size: 1024000,
              download_url: 'https://example.com/download',
              duration: 3600000,
              format: 'mp4',
              quality: 'hd',
            },
          ],
        },
      };

      const result = extractFromMultiRecordFile(mockResponse);
      expect(result.recording_files).toHaveLength(1);
      expect(result.recording_files![0]).toEqual({
        file_id: 'f1',
        file_type: 'video',
        file_name: 'recording.mp4',
        file_size: 1024000,
        download_url: 'https://example.com/download',
        duration: 3600000,
        format: 'mp4',
        quality: 'hd',
      });
    });

    it('should return empty for invalid response', () => {
      const mockResponse: GetMultiRecordFileResponse = {
        code: 1,
        data: undefined,
      };

      const result = extractFromMultiRecordFile(mockResponse);
      expect(result).toEqual({});
    });
  });

  // ==================== 新版页面 API 测试 ====================

  describe('extractFromQuerySummaryAndNote', () => {
    it('should extract official template summary with markdown content', () => {
      const mockResponse: QuerySummaryAndNoteResponse = {
        code: 0,
        data: {
          summary_version: 4,
          is_audio_detect_complete: true,
          official_template_summary: {
            summary_template_id: '1001',
            summary_template_title: '智能总结',
            summary_infos: [
              {
                summary_id: 'S1',
                content: '**会议主题**：测试会议',
                ori_content: '',
                time_list: [],
                type: 0,
              },
              {
                summary_id: 'S2',
                content: '### 一、讨论要点\n\n- 要点1\n- 要点2',
                ori_content: '',
                time_list: [357],
                type: 0,
              },
              {
                summary_id: 'S3',
                content: '### 二、待办事项\n\n- 任务1 **@张三**',
                ori_content: '',
                time_list: [600],
                type: 0,
              },
            ],
            status: 2,
            lang: 'default',
          },
        },
      };

      const result = extractFromQuerySummaryAndNote(mockResponse);
      expect(result.summary_version).toBe(4);
      expect(result.official_template_summary_data).toBeDefined();
      expect(
        result.official_template_summary_data!.summary_template_title
      ).toBe('智能总结');
      expect(result.official_template_summary_data!.status).toBe(2);
      expect(result.official_template_summary_data!.summary_infos).toHaveLength(
        3
      );

      // 验证 Markdown 拼接
      expect(result.official_template_summary_data!.full_markdown).toContain(
        '**会议主题**：测试会议'
      );
      expect(result.official_template_summary_data!.full_markdown).toContain(
        '### 一、讨论要点'
      );
      expect(result.official_template_summary_data!.full_markdown).toContain(
        '### 二、待办事项'
      );

      // 验证时间戳转换（秒 -> 毫秒）
      expect(
        result.official_template_summary_data!.summary_infos[1].time_list[0]
      ).toBe(357000);
      expect(
        result.official_template_summary_data!.summary_infos[2].time_list[0]
      ).toBe(600000);
    });

    it('should return empty for status !== 2', () => {
      const mockResponse: QuerySummaryAndNoteResponse = {
        code: 0,
        data: {
          official_template_summary: {
            summary_template_id: '1001',
            summary_template_title: '智能总结',
            summary_infos: [],
            status: 0, // 生成中
            lang: 'default',
          },
        },
      };

      const result = extractFromQuerySummaryAndNote(mockResponse);
      expect(result.official_template_summary_data).toBeUndefined();
    });

    it('should return empty for invalid response', () => {
      const mockResponse: QuerySummaryAndNoteResponse = {
        code: 1,
        data: undefined,
      };

      const result = extractFromQuerySummaryAndNote(mockResponse);
      expect(result).toEqual({});
    });
    it('should extract todo items from new query API when status is 2', () => {
      const mockResponse: QuerySummaryAndNoteResponse = {
        code: 0,
        data: {
          summary_version: 4,
          todo: {
            todo_status: 2,
            todo_list: [
              {
                todo_id: 't1',
                todo_name: '跟进需求',
                todo_time: '00:10:00',
                background: '背景',
                persons: ['张三'],
                engine_type: 1,
                sort_by: 0,
              },
              { todo_id: '', todo_name: '缺少ID的待办' },
            ],
          },
        },
      };
      const result = extractFromQuerySummaryAndNote(mockResponse);
      expect(result.todo_items).toBeDefined();
      expect(result.todo_items!).toHaveLength(1);
      expect(result.todo_items![0]).toEqual({
        todo_id: 't1',
        todo_name: '跟进需求',
        todo_time: '00:10:00',
        background: '背景',
        persons: ['张三'],
        engine_type: 1,
        sort_by: 0,
      });
    });

    it('should not extract todo when status is not 2', () => {
      const mockResponse: QuerySummaryAndNoteResponse = {
        code: 0,
        data: {
          todo: {
            todo_status: 0,
            todo_list: [{ todo_id: 't1', todo_name: '生成中' }],
          },
        },
      };
      const result = extractFromQuerySummaryAndNote(mockResponse);
      expect(result.todo_items).toBeUndefined();
    });

    it('should extract deepseek/template/yuanbao summaries from new query API', () => {
      const mockResponse: QuerySummaryAndNoteResponse = {
        code: 0,
        data: {
          deepseek_summary: {
            begin_summary: 'DeepSeek 开场',
            sub_points: [
              { sub_point_title: '要点', sub_point_vec_items: [{ point: '内容', refs: [] }] },
            ],
            summary_status: 2,
            lang: 'default',
          },
          template_summary: {
            begin_summary: '模板纪要开场',
            summary_status: 2,
            lang: 'default',
          },
          yuanbao_summary: null,
        },
      };
      const result = extractFromQuerySummaryAndNote(mockResponse);
      expect(result.deepseek_summary_data).toBeDefined();
      expect(result.deepseek_summary_data!.begin_summary).toBe('DeepSeek 开场');
      expect(result.template_summary_data).toBeDefined();
      expect(result.template_summary_data!.summary_status).toBe(2);
      expect(result.yuanbao_summary_data).toBeUndefined();
    });

    it('should unwrap topic_summary wrapper in deepseek_summary (real sample structure)', () => {
      const mockResponse: QuerySummaryAndNoteResponse = {
        code: 0,
        data: {
          deepseek_summary: {
            data_type: 1,
            summary_status: 2,
            summary_template_id: '8',
            summary_template_title: '主题摘要',
            lang: 'default',
            model_status: 0,
            custom_summary: '',
            orig_custom_summary: '<p>富文本总结</p>',
            topic_summary: {
              begin_summary: '这是一场关于开源技术贡献与模型开发的线上会议。',
              sub_points: [
                { sub_point_title: '新人介绍', sub_point_vec_items: [{ point: '介绍内容', refs: [] }] },
                { sub_point_title: '项目介绍', sub_point_vec_items: [{ point: '项目内容', refs: [] }] },
              ],
              end_summary: '',
            },
          },
        },
      };
      const result = extractFromQuerySummaryAndNote(mockResponse);
      expect(result.deepseek_summary_data).toBeDefined();
      expect(result.deepseek_summary_data!.begin_summary).toBe(
        '这是一场关于开源技术贡献与模型开发的线上会议。'
      );
      expect(result.deepseek_summary_data!.sub_points).toHaveLength(2);
      expect(result.deepseek_summary_data!.summary_status).toBe(2);
      expect(result.deepseek_summary_data!.orig_custom_summary).toBe('<p>富文本总结</p>');
    });

    it('should keep direct (non-wrapped) summary structure compatible', () => {
      const mockResponse: QuerySummaryAndNoteResponse = {
        code: 0,
        data: {
          template_summary: {
            begin_summary: '直接结构开场',
            sub_points: [],
            summary_status: 2,
            lang: 'default',
          },
        },
      };
      const result = extractFromQuerySummaryAndNote(mockResponse);
      expect(result.template_summary_data).toBeDefined();
      // 旧结构（begin_summary/sub_points）回退转换为 Markdown 正文
      expect(result.template_summary_data!.summary).toBe('直接结构开场');
      expect(result.template_summary_data!.summary_status).toBe(2);
    });

    it('should fallback to wrapper custom text when topic_summary has no content', () => {
      const mockResponse: QuerySummaryAndNoteResponse = {
        code: 0,
        data: {
          yuanbao_summary: {
            summary_status: 2,
            custom_summary: '包装层富文本',
            topic_summary: { begin_summary: '', sub_points: [], end_summary: '' },
          },
        },
      };
      const result = extractFromQuerySummaryAndNote(mockResponse);
      expect(result.yuanbao_summary_data).toBeDefined();
      expect(result.yuanbao_summary_data!.custom_summary).toBe('包装层富文本');
      // 无 Markdown 正文时 summary 为空，仅保留包装层 custom 文本
      expect(result.yuanbao_summary_data!.summary).toBe('');
    });
  });

  describe('extractTodosFromMarkdown', () => {
    const markdown = [
      '### 三、技术讨论',
      '',
      '- 讨论了 NPU 适配问题。',
      '',
      '### 四、待办事项',
      '',
      '- 发送5月23日线下活动邀请邮件并准备奖品及路费报销。 **@傅炜** **@李家乐**',
      '',
      '- 跟进PR #1327（AReaL 2.0）的Review与合并，并修改Code Owner。 **@李家乐** **@傅炜**',
      '',
      '- 协调华为团队（小杰）Review NPU相关的PR。 **@张勇**',
      '',
      '## 附录',
      '',
      '- 这条不应被当作待办。',
    ].join('\n');

    it('should parse todo items from the 待办事项 section with persons', () => {
      const items = extractTodosFromMarkdown(markdown);
      expect(items).toHaveLength(3);
      expect(items[0].todo_name).toBe(
        '发送5月23日线下活动邀请邮件并准备奖品及路费报销。'
      );
      expect(items[0].persons).toEqual(['傅炜', '李家乐']);
      expect(items[1].todo_id).toBe('md-todo-2');
      expect(items[2].persons).toEqual(['张勇']);
    });

    it('should stop at the next heading (section boundary)', () => {
      const items = extractTodosFromMarkdown(markdown);
      expect(items.some((t) => t.todo_name.includes('这条不应被当作待办'))).toBe(
        false
      );
    });

    it('should return empty when no 待办事项 section exists', () => {
      expect(extractTodosFromMarkdown('### 一、项目进展\n\n- 内容')).toEqual([]);
      expect(extractTodosFromMarkdown('')).toEqual([]);
    });

    it('should keep english names with spaces and stop chinese names at body text', () => {
      const md = [
        '### 待办事项',
        '',
        '- 在白盒测试中增加Memory Leak相关指标的观测。 @Rongzhi Gu',
        '',
        '- @张三 负责跟进该事项',
        '',
        '- 普通条目没有 at 人名',
      ].join('\n');
      const items = extractTodosFromMarkdown(md);
      expect(items).toHaveLength(3);
      expect(items[0].persons).toEqual(['Rongzhi Gu']);
      expect(items[0].todo_name).toBe(
        '在白盒测试中增加Memory Leak相关指标的观测。'
      );
      expect(items[1].persons).toEqual(['张三']);
      expect(items[1].todo_name).toBe('负责跟进该事项');
      expect(items[2].persons).toEqual([]);
      expect(items[2].todo_name).toBe('普通条目没有 at 人名');
    });
  });

  describe('extractFromQueryTimeline', () => {
    it('should convert timeline events to chapters', () => {
      const mockResponse: QueryTimelineResponse = {
        code: 0,
        data: {
          timeline_info: {
            timeline_infos: [
              {
                id: 'RT1',
                content: '会议进入核心议题讨论，回顾了项目进展。',
                ori_content: '',
                start_time: 5,
              },
              {
                id: 'RT2',
                content: '讨论了技术方案和实现细节。',
                ori_content: '',
                start_time: 200,
              },
              {
                id: 'RT3',
                content: '确定了后续工作安排和时间表。',
                ori_content: '',
                start_time: 474,
              },
            ],
            status: 2,
            lang: 'default',
          },
        },
      };

      const result = extractFromQueryTimeline(mockResponse);
      expect(result.timeline_chapters).toBeDefined();
      expect(result.timeline_chapters!).toHaveLength(3);

      // 验证章节转换
      expect(result.timeline_chapters![0].id).toBe('RT1');
      expect(result.timeline_chapters![0].start_time).toBe(5000); // 5秒 -> 5000毫秒
      expect(result.timeline_chapters![0].end_time).toBe(200000); // 200秒 -> 200000毫秒
      expect(result.timeline_chapters![0].title.length).toBeLessThanOrEqual(33); // 30字符 + '...'

      expect(result.timeline_chapters![1].start_time).toBe(200000);
      expect(result.timeline_chapters![1].end_time).toBe(474000);

      // 最后一个章节的 end_time 为 0
      expect(result.timeline_chapters![2].start_time).toBe(474000);
      expect(result.timeline_chapters![2].end_time).toBe(0);

      // 验证 summary 包含完整内容
      expect(result.timeline_chapters![0].summary).toContain(
        '会议进入核心议题讨论'
      );
    });

    it('should return empty for status !== 2', () => {
      const mockResponse: QueryTimelineResponse = {
        code: 0,
        data: {
          timeline_info: {
            timeline_infos: [],
            status: 0, // 生成中
            lang: 'default',
          },
        },
      };

      const result = extractFromQueryTimeline(mockResponse);
      expect(result.timeline_chapters).toBeUndefined();
    });

    it('should return empty for invalid response', () => {
      const mockResponse: QueryTimelineResponse = {
        code: 1,
        data: undefined,
      };

      const result = extractFromQueryTimeline(mockResponse);
      expect(result).toEqual({});
    });
  });

  describe('extractMeetingData with new APIs', () => {
    it('should extract data from new query-summary-and-note API', () => {
      const mockMinutesDetail: MinutesDetailResponse = {
        code: 0,
        minutes: {
          lang: 'zh-CN',
          paragraphs: [],
          keywords: [],
          chapters: [],
          summary: '测试总结',
        },
        more: false,
      };

      const mockSummaryNote: QuerySummaryAndNoteResponse = {
        code: 0,
        data: {
          summary_version: 4,
          official_template_summary: {
            summary_template_id: '1001',
            summary_template_title: '智能总结',
            summary_infos: [
              {
                summary_id: 'S1',
                content: '# 标题\n\n内容',
                ori_content: '',
                time_list: [],
                type: 0,
              },
            ],
            status: 2,
            lang: 'default',
          },
        },
      };

      const result = extractMeetingData({
        minutesDetail: mockMinutesDetail,
        querySummaryAndNote: mockSummaryNote,
      });

      expect(result).not.toBeNull();
      expect(result!.official_template_summary_data).toBeDefined();
      expect(result!.official_template_summary_data!.full_markdown).toBe(
        '# 标题\n\n内容'
      );
      expect(result!.summary_version).toBe(4);
    });

    it('should use timeline chapters as fallback when no chapter data', () => {
      const mockMinutesDetail: MinutesDetailResponse = {
        code: 0,
        minutes: {
          lang: 'zh-CN',
          paragraphs: [],
          keywords: [],
          summary: '测试总结',
        },
        more: false,
      };

      const mockQueryTimeline: QueryTimelineResponse = {
        code: 0,
        data: {
          timeline_info: {
            timeline_infos: [
              {
                id: 'RT1',
                content: '第一章内容',
                ori_content: '',
                start_time: 10,
              },
              {
                id: 'RT2',
                content: '第二章内容',
                ori_content: '',
                start_time: 60,
              },
            ],
            status: 2,
            lang: 'default',
          },
        },
      };

      const result = extractMeetingData({
        minutesDetail: mockMinutesDetail,
        queryTimeline: mockQueryTimeline,
      });

      expect(result).not.toBeNull();
      expect(result!.timeline_chapters).toHaveLength(2);
      // 章节数据应该使用 timeline_chapters（因为没有其他章节来源）
      expect(result!.chapters).toHaveLength(2);
      expect(result!.chapters![0].id).toBe('RT1');
    });

    it('should concat todo items from old and new chains without overwrite', () => {
      const mockMinutesDetail: MinutesDetailResponse = {
        code: 0,
        minutes: {
          lang: 'zh-CN',
          paragraphs: [],
          keywords: [],
          summary: '测试总结',
        },
        more: false,
      };
      const oldMul: GetMulSummaryAndTodoResponse = {
        code: 0,
        data: {
          todo: {
            todo_status: 2,
            todo_list: [{ todo_id: 'old1', todo_name: '旧链路待办' }],
          },
        },
      };
      const newQSN: QuerySummaryAndNoteResponse = {
        code: 0,
        data: {
          todo: {
            todo_status: 2,
            todo_list: [{ todo_id: 'new1', todo_name: '新链路待办' }],
          },
        },
      };

      const result = extractMeetingData({
        minutesDetail: mockMinutesDetail,
        mulSummaryAndTodo: { speakerSummary: oldMul },
        querySummaryAndNote: newQSN,
      });

      expect(result).not.toBeNull();
      expect(result!.todo_items).toHaveLength(2);
      expect(result!.todo_items!.map((t) => t.todo_id).sort()).toEqual([
        'new1',
        'old1',
      ]);
    });

    it('should mark chapters_source as timeline when only query-timeline provides chapters', () => {
      const mockMinutesDetail: MinutesDetailResponse = {
        code: 0,
        minutes: {
          lang: 'zh-CN',
          paragraphs: [],
          keywords: ['测试关键词'],
          summary: '',
        },
        more: false,
      };
      const mockQueryTimeline: QueryTimelineResponse = {
        code: 0,
        data: {
          timeline_info: {
            timeline_infos: [
              { id: 'RT1', content: '时间轴事件', ori_content: '', start_time: 10 },
            ],
            status: 2,
            lang: 'default',
          },
        },
      };

      const result = extractMeetingData({
        minutesDetail: mockMinutesDetail,
        queryTimeline: mockQueryTimeline,
      });

      expect(result).not.toBeNull();
      expect(result!.chapters_source).toBe('timeline');
      expect(result!.chapters).toHaveLength(1);
      expect(result!.timeline_chapters).toHaveLength(1);
    });

    it('should prefer chapter_details and mark chapters_source accordingly', () => {
      const mockMinutesDetail: MinutesDetailResponse = {
        code: 0,
        minutes: {
          lang: 'zh-CN',
          paragraphs: [],
          keywords: ['测试关键词'],
          summary: '',
        },
        more: false,
      };
      const mockChapter: GetChapterResponse = {
        code: 0,
        data: {
          chapter_list: [
            {
              chapter_id: 'c1',
              title: '章节一',
              start_time: 0,
              end_time: 1000,
              summary: '章节摘要',
              chapter_type: 0,
            },
          ],
          chapter_status: 2,
        },
      };
      const mockQueryTimeline: QueryTimelineResponse = {
        code: 0,
        data: {
          timeline_info: {
            timeline_infos: [
              { id: 'RT1', content: '时间轴事件', ori_content: '', start_time: 10 },
            ],
            status: 2,
            lang: 'default',
          },
        },
      };

      const result = extractMeetingData({
        minutesDetail: mockMinutesDetail,
        chapter: mockChapter,
        queryTimeline: mockQueryTimeline,
      });

      expect(result).not.toBeNull();
      expect(result!.chapters_source).toBe('chapter_details');
      expect(result!.chapters).toHaveLength(1);
      expect(result!.chapters![0].id).toBe('c1');
    });

    it('should fallback to markdown todos only when structured todos are absent', () => {
      const mockMinutesDetail: MinutesDetailResponse = {
        code: 0,
        minutes: {
          lang: 'zh-CN',
          paragraphs: [],
          keywords: ['测试关键词'],
          summary: '',
        },
        more: false,
      };
      const officialTemplate = {
        summary_template_id: '1',
        summary_template_title: '智能总结',
        summary_infos: [
          {
            summary_id: 'S1',
            content: '### 四、待办事项\n\n- 任务甲 **@张三**',
            ori_content: '',
            time_list: [],
            type: 0,
          },
        ],
        status: 2,
        lang: 'default',
      };

      // 仅 markdown 兜底：结构化 data.todo 为 null
      const onlyMarkdown: QuerySummaryAndNoteResponse = {
        code: 0,
        data: { todo: null, official_template_summary: officialTemplate },
      };
      const r1 = extractMeetingData({
        minutesDetail: mockMinutesDetail,
        querySummaryAndNote: onlyMarkdown,
      });
      expect(r1).not.toBeNull();
      expect(r1!.todo_items).toHaveLength(1);
      expect(r1!.todo_items![0].todo_name).toBe('任务甲');
      expect(r1!.todo_items![0].persons).toEqual(['张三']);

      // 结构化存在时：不使用 markdown 兜底，避免重复
      const withStructured: QuerySummaryAndNoteResponse = {
        code: 0,
        data: {
          todo: {
            todo_status: 2,
            todo_list: [{ todo_id: 't1', todo_name: '结构化待办' }],
          },
          official_template_summary: officialTemplate,
        },
      };
      const r2 = extractMeetingData({
        minutesDetail: mockMinutesDetail,
        querySummaryAndNote: withStructured,
      });
      expect(r2).not.toBeNull();
      expect(r2!.todo_items).toHaveLength(1);
      expect(r2!.todo_items![0].todo_name).toBe('结构化待办');
    });
  });
});
