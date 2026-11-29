// pages/detail/detail.js
const request = require('../../utils/request');
const { parseMarkdown } = require('../../utils/markdown');

Page({
  data: {
    noteId: '',
    noteTitle: '',
    noteContent: '',
    chatHistory: [],
    currentQuestion: '',
    loading: true,
    showShareModal: false,
    shareCode: '',
    sharePermission: 1,
    existingShareId: null,
    
    currentLines: [],       
    showActionSheet: false, 
    selectedLineIndex: -1,  
    
    showReviewModal: false, 
    redList: [],
    blueList: [],
    greenList: []
  },

  onLoad(options) {
    if (options.id) {
      this.setData({ noteId: options.id });
      this.loadNoteData(options.id);
    } else {
      wx.showToast({ title: '笔记ID不存在', icon: 'none' });
      setTimeout(() => { wx.navigateBack(); }, 1500);
    }
  },

  async loadNoteData(id) {
    try {
      this.setData({ loading: true });
      const res = await request.get(`/note/detail/${id}`);
      const data = res || {};
      
      // 1. 解析历史问答记录
      let chatHistory = [];
      if (data.chatHistory) {
        try {
          chatHistory = typeof data.chatHistory === 'string' ? JSON.parse(data.chatHistory) : data.chatHistory;
          chatHistory = chatHistory.map(item => ({ ...item, parsedAnswer: parseMarkdown(item.answer) }));
        } catch (e) { chatHistory = []; }
      }
      
      let createTime = data.createTime || '';
      if (createTime) createTime = createTime.replace('T', ' ').substring(0, 16);

      // 2. 按行拆分，提取批注
      const rawLines = (data.content || '暂无内容').split('\n').filter(line => line.trim() !== '');
      const currentLines = rawLines.map(line => {
        let annotation = '';
        const match = line.match(/\{\{(.*?)\}\}/);
        if (match) annotation = match[1];
        
        // 剔除批注标签，防止在富文本里直接显示
        let cleanLine = line.replace(/\{\{.*?\}\}/g, '').trim();

        return {
          raw: line, 
          parsedHtml: parseMarkdown(cleanLine),
          annotation: annotation
        };
      });
      
      this.setData({
        noteTitle: data.title || '无标题',
        noteContent: data.content || '暂无内容',
        currentLines: currentLines, 
        chatHistory: chatHistory,
        createTime: createTime,
        courseName: data.courseName || '',
        loading: false
      });
      
    } catch (e) {
      this.setData({ loading: false });
      wx.showToast({ title: '加载失败', icon: 'none' });
    }
  },

  // ========== AI 问答 ==========
  handleChatInput(e) { this.setData({ currentQuestion: e.detail.value }); },

  async askForNote() {
    const q = this.data.currentQuestion.trim();
    if (!q || this.data.loading) return;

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
      newHistory.push({ question: q, answer: answer || '暂无回答', parsedAnswer: parseMarkdown(answer || '暂无回答') });
      this.setData({ chatHistory: newHistory, currentQuestion: '' });

      await request.post('/note/chat/add', { noteId: this.data.noteId, question: q, answer: answer || '暂无回答' });
    } catch (e) {
      wx.hideLoading();
      this.setData({ loading: false });
      wx.showToast({ title: 'AI回答失败', icon: 'none' });
    }
  },

  // ========== 分享与导出 ==========
  showShareModal() {
    this.setData({ showShareModal: true, shareCode: '', sharePermission: 1, existingShareId: null });
    this.checkShareStatusSilent();
  },

  async checkShareStatusSilent() {
    try {
      const res = await request.get('/share/my-list');
      const shareList = Array.isArray(res) ? res : [];
      const existingShare = shareList.find(item => item.noteId === parseInt(this.data.noteId));
      if (existingShare) {
        this.setData({ shareCode: existingShare.shareCode, sharePermission: existingShare.permission || 1, existingShareId: existingShare.id });
      }
    } catch (e) {}
  },

  closeShareModal() { this.setData({ showShareModal: false }); },
  stopPropagation() {},
  setPermission(e) { this.setData({ sharePermission: parseInt(e.currentTarget.dataset.value) }); },

  async createShare() {
    try {
      wx.showLoading({ title: '处理中...' });
      if (this.data.shareCode && this.data.existingShareId) {
        await request.post('/share/update-permission', { shareId: this.data.existingShareId, permission: this.data.sharePermission });
        wx.hideLoading();
        wx.showToast({ title: '已更新', icon: 'success' });
      } else {
        const res = await request.post('/share/create', { noteId: parseInt(this.data.noteId), permission: this.data.sharePermission, expireDays: 365 });
        wx.hideLoading();
        const data = res.data || res;
        if (data && data.shareCode) {
          this.setData({ shareCode: data.shareCode, existingShareId: data.id });
          wx.showToast({ title: '分享成功', icon: 'success' });
        }
      }
    } catch (e) {
      wx.hideLoading();
      wx.showToast({ title: '操作失败', icon: 'none' });
    }
  },

  async exportNote() {
    wx.showLoading({ title: '获取导出内容...', mask: true });
    wx.request({
      url: `http://localhost:8080/export/markdown/${this.data.noteId}`,
      header: { 'Authorization': 'Bearer ' + wx.getStorageSync('token') },
      responseType: 'text',
      success: (res) => {
        wx.hideLoading();
        wx.setClipboardData({ data: res.statusCode === 200 ? res.data : this.data.noteContent });
        wx.showToast({ title: '已复制到剪贴板', icon: 'success' });
      },
      fail: () => { wx.hideLoading(); wx.setClipboardData({ data: this.data.noteContent }); }
    });
  },

  onBack() { wx.navigateBack(); },

  // ========== 核心：四色与批注交互 ==========

  // 1. 点击事件：有批注就查看批注
  onLineTap(e) {
    const index = e.currentTarget.dataset.index;
    const line = this.data.currentLines[index];
    if (line && line.annotation) {
      this.showAnnotationDetail(index);
    }
  },

  // 2. 长按事件：弹出四色菜单
  onLineLongPress(e) {
    const index = e.currentTarget.dataset.index;
    wx.vibrateShort({ type: 'light' }); // 震动反馈
    this.setData({ showActionSheet: true, selectedLineIndex: index });
  },

  closeActionSheet() { this.setData({ showActionSheet: false }); },

  // 3. 设置颜色
  applyColor(e) {
    const colorTag = e.currentTarget.dataset.color;
    const index = this.data.selectedLineIndex;
    let lines = [...this.data.currentLines];
    
    let rawText = lines[index].raw.replace(/\[红\]|\[蓝\]|\[绿\]/g, '');
    if (rawText.includes('- ')) {
      lines[index].raw = rawText.replace('- ', `- ${colorTag} `);
    } else {
      lines[index].raw = `${colorTag} ` + rawText;
    }

    this.saveAndRefresh(lines);
    this.closeActionSheet();
  },

  // 4. 取消颜色标记
  removeColor() {
    const index = this.data.selectedLineIndex;
    let lines = [...this.data.currentLines];
    let rawText = lines[index].raw.replace(/\[红\]|\[蓝\]|\[绿\]/g, '').trim();
    rawText = rawText.replace(/^-\s+/, '- ');
    lines[index].raw = rawText;
    this.saveAndRefresh(lines);
    this.closeActionSheet();
  },

  // 5. 添加/编辑批注
  addAnnotation() {
    const index = this.data.selectedLineIndex;
    let lines = [...this.data.currentLines];
    let rawText = lines[index].raw.replace(/\{\{.*?\}\}/g, '').trim();

    wx.showModal({
      title: '添加批注',
      editable: true,
      placeholderText: '输入备注内容',
      success: (res) => {
        if (res.confirm && res.content.trim() !== '') {
          lines[index].raw = rawText + ` {{${res.content.trim()}}}`;
          this.saveAndRefresh(lines);
          this.closeActionSheet();
        }
      }
    });
  },

  // ✅ 6. 查看/删除批注 (唯一的正确版本，不会再报错了)
  showAnnotationDetail(index) {
    const line = this.data.currentLines[index];
    if (!line || !line.annotation) return;

    wx.showModal({
      title: '查看批注',
      content: line.annotation,
      confirmText: '删除批注',
      confirmColor: '#ef4444',
      cancelText: '关闭',
      success: (res) => {
        if (res.confirm) {
          wx.showModal({
            title: '确认删除',
            content: '确定要删除这条批注吗？',
            success: (delRes) => {
              if (delRes.confirm) {
                let lines = [...this.data.currentLines];
                lines[index].raw = lines[index].raw.replace(/\{\{.*?\}\}/g, '').trim();
                this.saveAndRefresh(lines);
                wx.showToast({ title: '批注已删除', icon: 'success' });
              }
            }
          });
        }
      }
    });
  },

  // 7. 保存与刷新
  async saveAndRefresh(lines) {
    const newContent = lines.map(l => l.raw).join('\n');
    wx.showLoading({ title: '保存中...' });

    try {
      await request.post('/note/update/title', {
        noteId: this.data.noteId,
        title: this.data.noteTitle,
        content: newContent
      });

      wx.hideLoading();
      
      // 重新生成渲染数据
      const newLines = lines.map(line => {
        let annotation = '';
        const match = line.raw.match(/\{\{(.*?)\}\}/);
        if (match) annotation = match[1];
        let cleanLine = line.raw.replace(/\{\{.*?\}\}/g, '').trim();
        return {
          raw: line.raw,
          parsedHtml: parseMarkdown(cleanLine),
          annotation: annotation
        };
      });

      this.setData({ noteContent: newContent, currentLines: newLines });
    } catch (e) {
      wx.hideLoading();
      wx.showToast({ title: '保存失败', icon: 'none' });
    }
  },

  // ========== 分类复习 ==========
  openReview() {
    let content = this.data.noteContent || '';
    const extract = (regex) => {
      let match, list = [];
      while ((match = regex.exec(content)) !== null) {
        list.push(match[1].replace(/\[.*?\]|\{\{.*?\}\}|\*\*/g, '').trim());
      }
      return list;
    };

    this.setData({
      showReviewModal: true,
      redList: extract(/\[红\](.*?)(?=\n|$)/g),
      blueList: extract(/\[蓝\](.*?)(?=\n|$)/g),
      greenList: extract(/\[绿\](.*?)(?=\n|$)/g)
    });
  },

  closeReview() { this.setData({ showReviewModal: false }); },

  onShareAppMessage() {
    return {
      title: `📝 ${this.data.noteTitle || '笔记详情'}`,
      path: `/pages/detail/detail?id=${this.data.noteId}`
    };
  }
});