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
    createTime: '',
    courseName: '',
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

  // 把跨行的 \[...\] 和 $$...$$ 合并成单行，供 KaTeX 识别
  mergeMultiLineFormulas(text) {
    if (!text) return '';
    let content = text;
    content = content.replace(/\\\[([\s\S]*?)\\\]/g, (m, inner) =>
      '$$' + inner.replace(/\n+/g, ' ').trim() + '$$'
    );
    content = content.replace(/\$\$([\s\S]*?)\$\$/g, (m, inner) =>
      '$$' + inner.replace(/\n+/g, ' ').trim() + '$$'
    );
    return content;
  },

  async loadNoteData(id) {
    try {
      this.setData({ loading: true });
      const res = await request.get(`/note/detail/${id}`);
      const data = res || {};
      console.log('=== RAW CONTENT ===', JSON.stringify(data.content));

      let chatHistory = [];
      if (data.chatHistory) {
        try {
          chatHistory = typeof data.chatHistory === 'string'
            ? JSON.parse(data.chatHistory)
            : data.chatHistory;
          chatHistory = chatHistory.map(item => ({
            ...item,
            parsedAnswer: parseMarkdown(item.answer)
          }));
        } catch (e) { chatHistory = []; }
      }

      let createTime = data.createTime || '';
      if (createTime) createTime = createTime.replace('T', ' ').substring(0, 16);

      const mergedContent = this.mergeMultiLineFormulas(data.content || '暂无内容');
      const rawLines = mergedContent.split('\n').filter(line => line.trim() !== '');

      const currentLines = rawLines.map((line, idx) => {
        let annotation = '';
        const match = line.match(/\{\{(.*?)\}\}/);
        if (match) annotation = match[1];
        let cleanLine = line.replace(/\{\{.*?\}\}/g, '').trim();
        const parsedNodes = parseMarkdown(cleanLine);

        // ✅ 适配 nodes 数组的验证打印
        const hasKatex = Array.isArray(parsedNodes) && JSON.stringify(parsedNodes).includes('katex');
        console.log(`=== LINE ${idx} PARSED NODES ===`, JSON.stringify(parsedNodes).slice(0, 200));
        if (hasKatex) {
          console.log(`✅ LINE ${idx} 含 katex 结构`);
        } else {
          console.log(`❌ LINE ${idx} 不含 katex 结构，原始行:`, cleanLine);
        }

        return {
          raw: line,
          parsedHtml: parsedNodes,   // 名字保留 parsedHtml，但里面是 nodes 数组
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
      console.error('loadNoteData error:', e);
      this.setData({ loading: false });
      wx.showToast({ title: '加载失败', icon: 'none' });
    }
  },

  handleChatInput(e) { this.setData({ currentQuestion: e.detail.value }); },

  async askForNote() {
    const q = this.data.currentQuestion.trim();
    if (!q || this.data.loading) return;
    this.setData({ loading: true });
    try {
      wx.showLoading({ title: 'AI回答中...', mask: true });
      const res = await request.post('/rag/ask', {
        question: q, noteId: this.data.noteId,
        userId: wx.getStorageSync('userId') || '1'
      });
      wx.hideLoading();
      this.setData({ loading: false });
      const answer = typeof res === 'object' ? res.content : res;
      let newHistory = [...this.data.chatHistory];
      newHistory.push({
        question: q, answer: answer || '暂无回答',
        parsedAnswer: parseMarkdown(answer || '暂无回答')
      });
      this.setData({ chatHistory: newHistory, currentQuestion: '' });
      await request.post('/note/chat/add', {
        noteId: this.data.noteId, question: q, answer: answer || '暂无回答'
      });
    } catch (e) {
      wx.hideLoading();
      this.setData({ loading: false });
      wx.showToast({ title: 'AI回答失败', icon: 'none' });
    }
  },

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
        this.setData({
          shareCode: existingShare.shareCode,
          sharePermission: existingShare.permission || 1,
          existingShareId: existingShare.id
        });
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
        await request.post('/share/update-permission', {
          shareId: this.data.existingShareId, permission: this.data.sharePermission
        });
        wx.hideLoading(); wx.showToast({ title: '已更新', icon: 'success' });
      } else {
        const res = await request.post('/share/create', {
          noteId: parseInt(this.data.noteId), permission: this.data.sharePermission, expireDays: 365
        });
        wx.hideLoading();
        const data = res.data || res;
        if (data && data.shareCode) {
          this.setData({ shareCode: data.shareCode, existingShareId: data.id });
          wx.showToast({ title: '分享成功', icon: 'success' });
        }
      }
    } catch (e) {
      wx.hideLoading(); wx.showToast({ title: '操作失败', icon: 'none' });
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
      fail: () => {
        wx.hideLoading();
        wx.setClipboardData({ data: this.data.noteContent });
      }
    });
  },
  onBack() { wx.navigateBack(); },
  onLineTap(e) {
    const index = e.currentTarget.dataset.index;
    const line = this.data.currentLines[index];
    if (line && line.annotation) this.showAnnotationDetail(index);
  },
  onLineLongPress(e) {
    const index = e.currentTarget.dataset.index;
    wx.vibrateShort({ type: 'light' });
    this.setData({ showActionSheet: true, selectedLineIndex: index });
  },
  closeActionSheet() { this.setData({ showActionSheet: false }); },
  applyColor(e) {
    const colorTag = e.currentTarget.dataset.color;
    const index = this.data.selectedLineIndex;
    let lines = [...this.data.currentLines];
    let rawText = lines[index].raw.replace(/\[红\]|\[蓝\]|\[绿\]/g, '');
    if (rawText.includes('- ')) lines[index].raw = rawText.replace('- ', `- ${colorTag} `);
    else lines[index].raw = `${colorTag} ` + rawText;
    this.saveAndRefresh(lines);
    this.closeActionSheet();
  },
  removeColor() {
    const index = this.data.selectedLineIndex;
    let lines = [...this.data.currentLines];
    let rawText = lines[index].raw.replace(/\[红\]|\[蓝\]|\[绿\]/g, '').trim();
    rawText = rawText.replace(/^-\s+/, '- ');
    lines[index].raw = rawText;
    this.saveAndRefresh(lines);
    this.closeActionSheet();
  },
  addAnnotation() {
    const index = this.data.selectedLineIndex;
    let lines = [...this.data.currentLines];
    let rawText = lines[index].raw.replace(/\{\{.*?\}\}/g, '').trim();
    wx.showModal({
      title: '添加批注', editable: true, placeholderText: '输入备注内容',
      success: (res) => {
        if (res.confirm && res.content.trim() !== '') {
          lines[index].raw = rawText + ` {{${res.content.trim()}}}`;
          this.saveAndRefresh(lines);
          this.closeActionSheet();
        }
      }
    });
  },
  showAnnotationDetail(index) {
    const line = this.data.currentLines[index];
    if (!line || !line.annotation) return;
    wx.showModal({
      title: '查看批注', content: line.annotation,
      confirmText: '删除批注', confirmColor: '#ef4444', cancelText: '关闭',
      success: (res) => {
        if (res.confirm) {
          wx.showModal({
            title: '确认删除', content: '确定要删除这条批注吗？',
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
  async saveAndRefresh(lines) {
    const newContent = lines.map(l => l.raw).join('\n');
    wx.showLoading({ title: '保存中...' });
    try {
      await request.post('/note/update/title', {
        noteId: this.data.noteId, title: this.data.noteTitle, content: newContent
      });
      wx.hideLoading();

      const newLines = lines.map(line => {
        let annotation = '';
        const match = line.raw.match(/\{\{(.*?)\}\}/);
        if (match) annotation = match[1];
        let cleanLine = line.raw.replace(/\{\{.*?\}\}/g, '').trim();
        cleanLine = this.mergeMultiLineFormulas(cleanLine);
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
  openReview() {
    let content = this.data.noteContent || '';
    const extract = (regex) => {
      let match, list = [];
      while ((match = regex.exec(content)) !== null) {
        const raw = match[1].replace(/\[.*?\]|\{\{.*?\}\}|\*\*/g, '').trim();
        // ✅ 用 parseMarkdown 解析，得到 rich-text 可渲染的 nodes 数组
        list.push(parseMarkdown(raw));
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
    return { title: `📝 ${this.data.noteTitle || '笔记详情'}`, path: `/pages/detail/detail?id=${this.data.noteId}` };
  },
  goToEditNote() {
    wx.navigateTo({
      url: `/pages/note-edit/note-edit?id=${this.data.noteId}`
    });
  }
});