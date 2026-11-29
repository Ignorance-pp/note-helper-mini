// pages/shared-note/shared-note.js
const request = require('../../utils/request');
const { parseMarkdown } = require('../../utils/markdown');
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
    isAiProcessing: false
  },

  onLoad(options) {
    // 检查是否登录
    const token = wx.getStorageSync('token');
    if (!token) {
      this.setData({
        loading: false,
        showLoginTip: true
      });
      return;
    }

    if (options.code) {
      this.setData({ shareCode: options.code });
      this.loadSharedNote(options.code);
    } else {
      this.setData({
        loading: false,
        error: '无效的分享链接'
      });
    }
  },

  async loadSharedNote(code) {
    try {
      const res = await request.get(`/share/${code}`);
      const note = res || {};
      
      if (note.createTime) {
        note.createTime = note.createTime.replace('T', ' ').substring(0, 16);
      }
      
      // ✅ 核心修改：按行拆分并解析
      const rawLines = (note.content || '暂无内容').split('\n').filter(line => line.trim() !== '');
      const parsedLines = rawLines.map(line => {
        // 剔除批注标签（如果有的话）
        let cleanLine = line.replace(/\{\{.*?\}\}/g, '').trim();
        return parseMarkdown(cleanLine);
      });

      // 把拆分好的行数组存进 data
      note.parsedLines = parsedLines;

      this.setData({ loading: false, note: note });
    } catch (e) {
      console.error('加载分享笔记失败', e);
      this.setData({ loading: false, error: '分享链接已过期或不存在' });
    }
  },

  // 跳转登录
  goToLogin() {
    wx.reLaunch({ url: '/pages/login/login' });
  },

  // 返回首页
  goToHome() {
    wx.switchTab({ url: '/pages/index/index' });
  },
    // ========== 悬浮 AI 助教逻辑 ==========
  
    toggleAiChat() {
      this.setData({
        showAiChat: !this.data.showAiChat
      });
    },
  
    closeAiChat() {
      this.setData({ showAiChat: false });
    },
  
    handleAiInput(e) {
      this.setData({ aiQuestion: e.detail.value });
    },
  
    async askAi() {
      const q = this.data.aiQuestion.trim();
      if (!q) {
        wx.showToast({ title: '请输入问题', icon: 'none' });
        return;
      }
      if (this.data.isAiProcessing) return;
  
      // 1. 把用户消息加入列表
      let msgs = [...this.data.aiMessages];
      msgs.push({ type: 'user', content: q });
      
      // 2. 清空输入框，滚动到底部
      this.setData({
        aiMessages: msgs,
        aiQuestion: '',
        isAiProcessing: true,
        scrollToView: `msg-${msgs.length - 1}`
      });
  
      wx.showLoading({ title: 'AI思考中...', mask: true });
  
      try {
        // ✅ 核心：把这篇文章的标题和正文，作为 hidden context 拼在问题后面
        const noteTitle = this.data.note.title || '无标题';
        const noteContent = this.data.note.content || '';
        
        const promptWithContext = `【当前阅读的笔记内容】\n标题：${noteTitle}\n正文：${noteContent}\n\n【用户提问】${q}`;
  
        // 调用后端的 RAG 问答接口（可以直接复用之前的接口）
        const res = await request.post('/rag/ask', {
          question: promptWithContext, // 塞入带上下文的提问
          noteId: '', // 不传特定笔记ID，纯靠 prompt 处理
          userId: wx.getStorageSync('userId') || '1'
        });
  
        wx.hideLoading();
        
        const answer = typeof res === 'object' ? res.content : res;
        
        // ✅ 核心修改：把 AI 回复加入列表时，加上 parsedContent
        msgs = [...this.data.aiMessages];
        msgs.push({ 
          type: 'ai', 
          content: answer || 'AI 暂时无法回答',
          parsedContent: parseMarkdown(answer || '') // 使用 markdown 解析器渲染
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

  // 分享配置
  onShareAppMessage() {
    if (this.data.shareCode) {
      return {
        title: `📚 ${this.data.note.title || '分享的笔记'}`,
        path: `/pages/shared-note/shared-note?code=${this.data.shareCode}`
      };
    }
    return {
      title: '📚 课堂笔记助手',
      path: '/pages/index/index'
    };
  }
});