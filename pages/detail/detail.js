// pages/detail/detail.js
const request = require('../../utils/request');
const { parseMarkdown } = require('../../utils/markdown');

Page({
  data: {
    noteId: '',
    noteTitle: '',
    noteContent: '',
    parsedContent: '', // ✅ 新增：解析后的富文本内容
    chatHistory: [],
    currentQuestion: '',
    loading: true,
    showShareModal: false,
    shareCode: '',
    sharePermission: 1,
    existingShareId: null
  },

  onLoad(options) {
    if (options.id) {
      this.setData({ noteId: options.id });
      this.loadNoteData(options.id);
    } else {
      wx.showToast({ title: '笔记ID不存在', icon: 'none' });
      setTimeout(() => {
        wx.navigateBack();
      }, 1500);
    }
  },

  async loadNoteData(id) {
    try {
      this.setData({ loading: true });
      
      const res = await request.get(`/note/detail/${id}`);
      console.log('=== 笔记详情响应 ===', res);
      
      const data = res || {};
      
      let chatHistory = [];
      if (data.chatHistory) {
        try {
          chatHistory = typeof data.chatHistory === 'string' 
            ? JSON.parse(data.chatHistory) 
            : data.chatHistory;

             // ✅ 同样把对话记录里的 answer 也进行 Markdown 解析
          chatHistory = chatHistory.map(item => {
            return {
              ...item,
              parsedAnswer: parseMarkdown(item.answer)
            };
          });
        } catch (e) {
          console.error('解析 chatHistory 失败:', e);
          chatHistory = [];
        }
      }
      
      let createTime = data.createTime || '';
      if (createTime) {
        createTime = createTime.replace('T', ' ').substring(0, 16);
      }
      
      this.setData({
        noteTitle: data.title || '无标题',
        noteContent: data.content || '暂无内容',
        parsedContent: parseMarkdown(data.content || '暂无内容'), // ✅ 解析正文
        chatHistory: chatHistory.map(item => ({
            ...item,
            parsedAnswer: parseMarkdown(item.answer) // ✅ 解析历史问答
        })), 
        createTime: createTime,
        courseName: data.courseName || '',
        loading: false
      });
      
    } catch (e) {
      console.error('❌ 加载笔记详情失败:', e);
      this.setData({ loading: false });
      
      if (e && e.code === 401) {
        wx.removeStorageSync('token');
        wx.removeStorageSync('userId');
        wx.removeStorageSync('username');
        wx.showToast({ title: '请重新登录', icon: 'none' });
        setTimeout(() => {
          wx.reLaunch({ url: '/pages/login/login' });
        }, 1500);
      } else {
        wx.showToast({ title: e?.msg || '加载失败', icon: 'none' });
        setTimeout(() => {
          wx.navigateBack();
        }, 1500);
      }
    }
  },

  // 处理输入框
  handleChatInput(e) {
    this.setData({ currentQuestion: e.detail.value });
  },

  async askForNote() {
    const q = this.data.currentQuestion.trim();
    
    if (!q) {
      wx.showToast({ title: '请输入问题', icon: 'none' });
      return;
    }

    if (this.data.loading) {
      return;
    }

    const token = wx.getStorageSync('token');
    if (!token) {
      wx.showToast({ title: '请先登录', icon: 'none' });
      setTimeout(() => {
        wx.reLaunch({ url: '/pages/login/login' });
      }, 1500);
      return;
    }

    this.setData({ loading: true });

    try {
      wx.showLoading({ title: 'AI回答中...', mask: true });
      
      const res = await request.post('/rag/ask', {
        question: q,
        noteId: this.data.noteId,
        userId: wx.getStorageSync('userId') || '1'
      });
      
      wx.hideLoading();
      this.setData({ loading: false });
      
      const answer = typeof res === 'object' ? res.content : res;
      
      let newHistory = [...this.data.chatHistory];
      newHistory.push({ question: q, answer: answer || '暂无回答' });
      this.setData({ 
        chatHistory: newHistory, 
        currentQuestion: '' 
      });

      try {
        await request.post('/note/chat/add', {
          noteId: this.data.noteId,
          question: q,
          answer: answer || '暂无回答'
        });
      } catch (e) {
        console.error('保存对话记录失败:', e);
      }
      
    } catch (e) {
      wx.hideLoading();
      this.setData({ loading: false });
      console.error('❌ AI回答失败:', e);
      
      if (e && e.code === 401) {
        wx.removeStorageSync('token');
        wx.removeStorageSync('userId');
        wx.removeStorageSync('username');
        wx.showToast({ title: '请重新登录', icon: 'none' });
        setTimeout(() => {
          wx.reLaunch({ url: '/pages/login/login' });
        }, 1500);
      } else {
        wx.showToast({ title: e?.msg || 'AI回答失败', icon: 'none' });
      }
    }
  },

  // ========== 分享相关方法 ==========

  // 显示分享弹窗
  showShareModal() {
    const token = wx.getStorageSync('token');
    const userId = wx.getStorageSync('userId');
    
    if (!token || !userId) {
      wx.showToast({ title: '请先登录', icon: 'none' });
      setTimeout(() => {
        wx.reLaunch({ url: '/pages/login/login' });
      }, 1500);
      return;
    }
    
    // 打开弹窗，默认公开
    this.setData({
      showShareModal: true,
      shareCode: '',
      sharePermission: 1,
      existingShareId: null
    });
    
    // 后台静默检查是否有已存在的分享
    this.checkShareStatusSilent();
  },

  // 静默检查分享状态
  async checkShareStatusSilent() {
    try {
      const res = await request.get('/share/my-list');
      const shareList = Array.isArray(res) ? res : [];
      const existingShare = shareList.find(item => item.noteId === parseInt(this.data.noteId));
      
      if (existingShare) {
        console.log('✅ 找到已存在的分享:', existingShare);
        this.setData({
          shareCode: existingShare.shareCode,
          sharePermission: existingShare.permission || 1,
          existingShareId: existingShare.id
        });
      }
    } catch (e) {
      console.log('检查分享状态失败（静默）:', e);
      if (e && e.code === 401) {
        wx.removeStorageSync('token');
        wx.removeStorageSync('userId');
        wx.removeStorageSync('username');
      }
    }
  },

  // 关闭分享弹窗
  closeShareModal() {
    this.setData({ showShareModal: false });
  },

  // 阻止事件冒泡
  stopPropagation() {
    // 空方法
  },

  // 设置权限
  setPermission(e) {
    const value = parseInt(e.currentTarget.dataset.value);
    this.setData({ sharePermission: value });
  },

  // 创建/更新分享
  async createShare() {
    try {
      const userId = wx.getStorageSync('userId');
      const token = wx.getStorageSync('token');
      
      if (!userId || !token) {
        wx.showToast({ title: '请先登录', icon: 'none' });
        setTimeout(() => {
          wx.reLaunch({ url: '/pages/login/login' });
        }, 1500);
        return;
      }
      
      wx.showLoading({ title: '处理中...' });
      
      // 如果已有分享，更新权限
      if (this.data.shareCode && this.data.existingShareId) {
        console.log('=== 更新分享权限 ===');
        await request.post('/share/update-permission', {
          shareId: this.data.existingShareId,
          permission: this.data.sharePermission
        });
        
        wx.hideLoading();
        wx.showToast({
          title: this.data.sharePermission === 1 ? '已公开到学习社区' : '已设为私有',
          icon: 'success'
        });
      } else {
        // 创建新分享
        console.log('=== 创建分享 ===');
        const res = await request.post('/share/create', {
          noteId: parseInt(this.data.noteId),
          permission: this.data.sharePermission,
          expireDays: 365  // ✅ 延长到一年，避免频繁过期
        });
        
        wx.hideLoading();
        
        const data = res.data || res;
        if (data && data.shareCode) {
          this.setData({
            shareCode: data.shareCode,
            existingShareId: data.id
          });
          
          wx.showToast({
            title: this.data.sharePermission === 1 ? '已公开到学习社区' : '已设为私有',
            icon: 'success'
          });
        } else {
          wx.showToast({ title: '操作失败，请重试', icon: 'none' });
        }
      }
    } catch (e) {
      wx.hideLoading();
      console.error('分享操作失败:', e);
      
      if (e && e.code === 401) {
        wx.removeStorageSync('token');
        wx.removeStorageSync('userId');
        wx.removeStorageSync('username');
        wx.showToast({ title: '请重新登录', icon: 'none' });
        setTimeout(() => {
          wx.reLaunch({ url: '/pages/login/login' });
        }, 1500);
      } else if (e && e.code === 403) {
        wx.showToast({ title: '无权限分享此笔记', icon: 'none' });
      } else {
        wx.showToast({ title: e?.msg || '操作失败', icon: 'none' });
      }
    }
  },

    // 导出 Markdown
    async exportNote() {
      const token = wx.getStorageSync('token');
      if (!token) {
        wx.showToast({ title: '请先登录', icon: 'none' });
        setTimeout(() => { wx.reLaunch({ url: '/pages/login/login' }); }, 1500);
        return;
      }
  
      wx.showLoading({ title: '获取导出内容...', mask: true });
      
      try {
        // 请求后端的导出接口（你后端返回的是 byte[] 文件流，这里做一下兼容处理）
        wx.request({
          url: `http://localhost:8080/export/markdown/${this.data.noteId}`,
          header: { 'Authorization': 'Bearer ' + token },
          responseType: 'text', // 确保按照文本接收
          success: (res) => {
            wx.hideLoading();
            if (res.statusCode === 200) {
              // 如果是文件流，数据可能在 res.data 中，我们直接复制
              wx.setClipboardData({
                data: res.data || this.data.noteContent, // 兜底：万一后端没返回，就复制当前内容
                success: () => {
                  wx.showModal({
                    title: '导出成功',
                    content: '已清洗的 Markdown 内容已复制到剪贴板！\n\n你可以直接粘贴到 Typora、备忘录或微信对话框中查看最终效果。',
                    showCancel: false
                  });
                }
              });
            } else {
              wx.showToast({ title: '获取失败，复制原始文本', icon: 'none' });
              wx.setClipboardData({ data: this.data.noteContent });
            }
          },
          fail: () => {
            wx.hideLoading();
            wx.setClipboardData({ data: this.data.noteContent });
          }
        });
      } catch (e) {
        wx.hideLoading();
        console.error('导出失败:', e);
        wx.showToast({ title: '导出失败', icon: 'none' });
      }
    },

  // 返回上一页
  onBack() {
    wx.navigateBack();
  },

  onShareAppMessage() {
    return {
      title: `📝 ${this.data.noteTitle || '笔记详情'}`,
      path: `/pages/detail/detail?id=${this.data.noteId}`
    };
  }
});