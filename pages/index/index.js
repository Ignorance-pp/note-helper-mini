// pages/index/index.js
const request = require('../../utils/request');
const { parseMarkdown } = require('../../utils/markdown');
const { parseAiAvatar } = require('../../utils/aiAvatarUtil');

Page({
  data: {
    imagePaths: [],
    messages: [],
    question: '',
    currentNoteId: null,
    isConversationActive: false,
    userId: '',
    isProcessing: false,
    recognizedContent: '',
    aiAvatar: 'default',
    aiAvatarClass: 'sys-blue',
    aiAvatarObj: { type: 'default', cls: 'sys-blue', url: '', style: '' }
  },

  onLoad() {
    this.checkLoginStatus();
  },

  onShow() {
    this.checkLoginStatus();
    const saved = wx.getStorageSync('aiAvatar') || 'default';
    this.setData({
      aiAvatar: saved,
      aiAvatarObj: parseAiAvatar(saved)
    });
  },

  checkLoginStatus() {
    const token = wx.getStorageSync('token');
    const userId = wx.getStorageSync('userId');
    if (!token || !userId) {
      wx.showToast({ title: '请先登录', icon: 'none' });
      setTimeout(() => { wx.reLaunch({ url: '/pages/login/login' }); }, 1500);
      return;
    }
    this.setData({ userId: userId });
  },

  takePhoto() {
    const that = this;
    const token = wx.getStorageSync('token');
    if (!token) {
      wx.showToast({ title: '请先登录', icon: 'none' });
      setTimeout(() => { wx.reLaunch({ url: '/pages/login/login' }); }, 1500);
      return;
    }
    const remainCount = 9 - that.data.imagePaths.length;
    if (remainCount <= 0) {
      wx.showToast({ title: '最多选择 9 张图片', icon: 'none' });
      return;
    }

    wx.chooseMedia({
      count: remainCount,
      mediaType: ['image'],
      sourceType: ['camera', 'album'],
      success(res) {
        const tempFiles = res.tempFiles.map(f => f.tempFilePath);
        wx.showLoading({ title: '上传图片中...', mask: true });
        const uploadPromises = tempFiles.map(tempPath => {
          return request.upload('/file/upload', tempPath, {})
            .then(url => url)
            .catch(err => { console.error('图片上传失败:', err); return null; });
        });

        Promise.all(uploadPromises).then(urls => {
          wx.hideLoading();
          const validUrls = urls.filter(url => url !== null);
          if (validUrls.length > 0) {
            const allPaths = [...that.data.imagePaths, ...validUrls];
            that.setData({ imagePaths: allPaths });
            wx.showToast({ title: `✅ 成功上传 ${validUrls.length} 张`, icon: 'success' });
          } else {
            wx.showToast({ title: '上传失败', icon: 'none' });
          }
        });
      },
      fail(err) {
        if (err.errMsg && err.errMsg.includes('cancel')) return;
        wx.showToast({ title: '选择图片失败', icon: 'none' });
      }
    });
  },

  removeImage(e) {
    const index = e.currentTarget.dataset.index;
    const paths = [...this.data.imagePaths];
    paths.splice(index, 1);
    this.setData({
      imagePaths: paths,
      recognizedContent: paths.length === 0 ? '' : this.data.recognizedContent
    });
  },

  clearImage() {
    this.setData({ imagePaths: [], currentNoteId: null, recognizedContent: '' });
  },

  previewMessageImage(e) {
    const { msgIndex, imgIndex } = e.currentTarget.dataset;
    const msg = this.data.messages[msgIndex];
    if (!msg || !msg.images || msg.images.length === 0) return;
    wx.previewImage({ current: msg.images[imgIndex], urls: msg.images });
  },

  handleQuestionInput(e) { this.setData({ question: e.detail.value }); },

  usePrompt(e) {
    const text = e.currentTarget.dataset.text;
    this.setData({ question: text }, () => { this.sendMessage(); });
  },

  sendMessage() {
    const that = this;
    const q = that.data.question.trim();
    const hasImages = that.data.imagePaths.length > 0;
    if (!q && !hasImages) {
      wx.showToast({ title: '请输入问题或上传图片', icon: 'none' });
      return;
    }
    if (this.data.isProcessing) return;

    const imgKeywords = ['图片', '这张图', '图上', '图里', '照片', '截图', '图'];
    const mentionImage = imgKeywords.some(k => q.includes(k));
    if (mentionImage && !hasImages) {
      const hasImageInHistory = that.data.messages.some(m => m.images && m.images.length > 0);
      if (!hasImageInHistory) {
        wx.showToast({ title: '你还没有发送图片，请先上传一张图片', icon: 'none', duration: 2000 });
        return;
      }
    }

    const currentImages = [...that.data.imagePaths];
    let userContent = q || '请分析这些图片';

    this.setData({
      messages: [...this.data.messages, { type: 'user', content: userContent, images: currentImages }],
      question: '',
      imagePaths: []
    });
    that.setData({ isProcessing: true });

    const historyMessages = this.data.messages.map(msg => ({
      role: msg.type === 'user' ? 'user' : 'assistant',
      content: msg.content
    }));
    const userId = wx.getStorageSync('userId') || '1';

    if (currentImages.length > 0) {
      wx.showLoading({ title: 'AI分析图片中...', mask: true });
      const imgUrl = currentImages[0];
      wx.downloadFile({
        url: imgUrl,
        success(res) {
          if (res.statusCode === 200) {
            request.upload('/rag/ask/upload', res.tempFilePath, {
              question: q || '请分析这张图片',
              history: JSON.stringify(historyMessages),
              noteId: that.data.currentNoteId || '',
              userId: userId,
              hasNewImage: 'true'
            }).then(data => {
              wx.hideLoading();
              that.setData({ isProcessing: false });
              const content = data && data.content ? data.content : '分析失败';
              const aiMsg = {
                type: 'ai',
                content: content,
                parsedContent: parseMarkdown(content || '')
              };
              that.setData({ messages: [...that.data.messages, aiMsg] });
            }).catch(err => {
              wx.hideLoading();
              that.setData({ isProcessing: false });
              wx.showToast({ title: err?.msg || '分析失败', icon: 'none' });
            });
          } else {
            wx.hideLoading();
            that.setData({ isProcessing: false });
            wx.showToast({ title: '下载图片失败', icon: 'none' });
          }
        },
        fail(err) {
          wx.hideLoading();
          that.setData({ isProcessing: false });
          wx.showToast({ title: '网络异常', icon: 'none' });
        }
      });
      return;
    }

    const lastAiMsg = [...that.data.messages].reverse().find(m => m.type === 'ai');
    const contextFromLastImage = lastAiMsg ? lastAiMsg.content : '';

    wx.showLoading({ title: 'AI思考中...', mask: true });
    request.post('/rag/ask', {
      question: q,
      imageBase64: '',
      hasNewImage: false,
      context: contextFromLastImage,
      history: historyMessages,
      noteId: that.data.currentNoteId,
      userId: userId
    }).then(data => {
      wx.hideLoading();
      that.setData({ isProcessing: false });
      const content = typeof data === 'object' ? data.content : data;
      const aiMsg = {
        type: 'ai',
        content: content || '回答失败',
        parsedContent: parseMarkdown(content || '回答失败')
      };
      that.setData({ messages: [...that.data.messages, aiMsg] });
    }).catch(err => {
      wx.hideLoading();
      that.setData({ isProcessing: false });
      wx.showToast({ title: err?.msg || '请求失败', icon: 'none' });
    });
  },

  endAndSaveConversation() {
    const that = this;
    if (that.data.messages.length === 0) {
      wx.showToast({ title: '请先进行对话', icon: 'none' });
      return;
    }
    const token = wx.getStorageSync('token');
    if (!token) {
      wx.showToast({ title: '请先登录', icon: 'none' });
      setTimeout(() => { wx.reLaunch({ url: '/pages/login/login' }); }, 1500);
      return;
    }
    if (this.data.isProcessing) return;
    this.setData({ isProcessing: true });
    wx.showLoading({ title: '保存笔记中...', mask: true });

    let summary = '';
    that.data.messages.forEach(msg => {
      if (msg.type === 'user' && msg.images && msg.images.length > 0) {
        msg.images.forEach((img, idx) => { summary += `![图片${idx + 1}](${img})\n\n`; });
      }
    });
    that.data.messages.forEach(msg => {
      if (msg.type === 'ai') {
        const content = typeof msg.content === 'object' ? msg.content.content : msg.content;
        summary += `${content}\n\n`;
      }
    });

    const userId = wx.getStorageSync('userId') || '1';
    const noteId = that.data.currentNoteId || '';

    request.post('/note/update/title', {
      noteId: noteId,
      title: '',
      content: summary,
      userId: userId
    }).then(() => {
      wx.hideLoading();
      that.setData({ isProcessing: false });
      wx.showToast({ title: '✅ 笔记已保存', icon: 'success' });
      that.resetPage();
      setTimeout(() => { wx.switchTab({ url: '/pages/notes/notes' }); }, 1000);
    }).catch(err => {
      wx.hideLoading();
      that.setData({ isProcessing: false });
      wx.showToast({ title: err?.msg || '保存失败', icon: 'none' });
    });
  },

  resetPage() {
    this.setData({
      messages: [], currentNoteId: null, isConversationActive: false,
      question: '', imagePaths: [], isProcessing: false, recognizedContent: ''
    });
  },

  onShareAppMessage() {
    return { title: '🤖 AI 课堂笔记助手', path: '/pages/index/index' };
  }
});