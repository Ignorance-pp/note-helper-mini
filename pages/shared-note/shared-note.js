// pages/shared-note/shared-note.js
const request = require('../../utils/request');
const { parseMarkdown } = require('../../utils/markdown');
const { parseAiAvatar } = require('../../utils/aiAvatarUtil'); // ✅ 引入统一解析

Page({
  data: {
    loading: true,
    note: {},
    shareCode: '',
    error: '',
    showLoginTip: false,
    showAiChat: false,
    aiMessages: [],
    aiQuestion: '',
    scrollToView: '',
    isAiProcessing: false,
    // ✅ 统一的 AI 形象结构
    aiAvatarObj: { type: 'default', cls: 'sys-blue', url: '', style: '' }
  },

  onLoad(options) {
    const token = wx.getStorageSync('token');
    if (!token) {
      this.setData({ loading: false, showLoginTip: true });
      return;
    }

    if (options.code) {
      this.setData({ shareCode: options.code });
      this.loadSharedNote(options.code);
    } else {
      this.setData({ loading: false, error: '无效的分享链接' });
    }
  },

  // ✅ 每次页面显示时刷新 AI 形象（从资料页改完切回来立即生效）
  onShow() {
    this.refreshAiAvatar();
  },

  refreshAiAvatar() {
    const saved = wx.getStorageSync('aiAvatar') || 'default';
    this.setData({ aiAvatarObj: parseAiAvatar(saved) });
  },

  async loadSharedNote(code) {
    try {
      const res = await request.get(`/share/${code}`);
      const note = res || {};
      
      if (note.createTime) {
        note.createTime = note.createTime.replace('T', ' ').substring(0, 16);
      }
      
      const rawLines = (note.content || '暂无内容').split('\n').filter(line => line.trim() !== '');
      const parsedLines = rawLines.map(line => {
        let cleanLine = line.replace(/\{\{.*?\}\}/g, '').trim();
        return parseMarkdown(cleanLine);
      });

      note.parsedLines = parsedLines;
      this.setData({ loading: false, note: note });
    } catch (e) {
      console.error('加载分享笔记失败', e);
      this.setData({ loading: false, error: '分享链接已过期或不存在' });
    }
  },

  goToLogin() { wx.reLaunch({ url: '/pages/login/login' }); },
  goToHome() { wx.switchTab({ url: '/pages/index/index' }); },
  
  toggleAiChat() {
    this.refreshAiAvatar();
    this.setData({ showAiChat: !this.data.showAiChat });
  },
  closeAiChat() { this.setData({ showAiChat: false }); },
  handleAiInput(e) { this.setData({ aiQuestion: e.detail.value }); },

  async askAi() {
    const q = this.data.aiQuestion.trim();
    if (!q) return wx.showToast({ title: '请输入问题', icon: 'none' });
    if (this.data.isAiProcessing) return;

    let msgs = [...this.data.aiMessages];
    msgs.push({ type: 'user', content: q });
    
    this.setData({
      aiMessages: msgs,
      aiQuestion: '',
      isAiProcessing: true,
      scrollToView: `msg-${msgs.length - 1}`
    });

    wx.showLoading({ title: 'AI思考中...', mask: true });

    try {
      const noteTitle = this.data.note.title || '无标题';
      const noteContent = this.data.note.content || '';
      const promptWithContext = `【当前阅读的笔记内容】\n标题：${noteTitle}\n正文：${noteContent}\n\n【用户提问】${q}`;

      const res = await request.post('/rag/ask', {
        question: promptWithContext,
        noteId: '', 
        userId: wx.getStorageSync('userId') || '1'
      });

      wx.hideLoading();
      const answer = typeof res === 'object' ? res.content : res;
      
      msgs = [...this.data.aiMessages];
      msgs.push({ 
        type: 'ai', 
        content: answer || 'AI 暂时无法回答',
        parsedContent: parseMarkdown(answer || '') 
      });
      
      this.setData({
        aiMessages: msgs,
        isAiProcessing: false,
        scrollToView: `msg-${msgs.length - 1}`
      });

    } catch (e) {
      wx.hideLoading();
      this.setData({ isAiProcessing: false });
      wx.showToast({ title: 'AI 提问失败', icon: 'none' });
      console.error(e);
    }
  },

  onShareAppMessage() {
    if (this.data.shareCode) {
      return { title: `📚 ${this.data.note.title || '分享的笔记'}`, path: `/pages/shared-note/shared-note?code=${this.data.shareCode}` };
    }
    return { title: '📚 课堂笔记助手', path: '/pages/index/index' };
  }
});