// pages/index/index.js
const request = require('../../utils/request');
const { parseMarkdown } = require('../../utils/markdown'); // ✅ 新增这一行

Page({
  data: {
    imagePaths: [],        // ✅ 待发送的图片（数组）
    messages: [],          // ✅ 对话消息（user 消息可能带 images）
    question: '',
    currentNoteId: null,
    isConversationActive: false,
    userId: '',
    isProcessing: false,
    recognizedContent: ''  // ✅ 暂存图片识别结果
  },

  onLoad() {
    this.checkLoginStatus();
  },

  onShow() {
    this.checkLoginStatus();
  },

  checkLoginStatus() {
    const token = wx.getStorageSync('token');
    const userId = wx.getStorageSync('userId');
    
    if (!token || !userId) {
      wx.showToast({ title: '请先登录', icon: 'none' });
      setTimeout(() => {
        wx.reLaunch({ url: '/pages/login/login' });
      }, 1500);
      return;
    }
    
    this.setData({ userId: userId });
  },

    // ✅ 拍照/选图（支持多选，立即上传到服务器）
    takePhoto() {
      const that = this;
      
      const token = wx.getStorageSync('token');
      if (!token) {
        wx.showToast({ title: '请先登录', icon: 'none' });
        setTimeout(() => {
          wx.reLaunch({ url: '/pages/login/login' });
        }, 1500);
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
          
          // 显示上传中的提示
          wx.showLoading({ title: '上传图片中...', mask: true });
          
          // 循环上传每一张图片到后端
          const uploadPromises = tempFiles.map(tempPath => {
            return request.upload('/file/upload', tempPath, {})
              .then(url => {
                 return url; // 成功后拿到 http://localhost:8080/uploads/xxx.png
              })
              .catch(err => {
                 console.error('图片上传失败:', err);
                 return null; 
              });
          });
  
          Promise.all(uploadPromises).then(urls => {
            wx.hideLoading();
            // 过滤掉上传失败的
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
          console.error('选择图片失败:', err);
          if (err.errMsg && err.errMsg.includes('cancel')) return;
          wx.showToast({ title: '选择图片失败', icon: 'none' });
        }
      });
    },

  // ✅ 删除指定索引的待发送图片
  removeImage(e) {
    const index = e.currentTarget.dataset.index;
    const paths = [...this.data.imagePaths];
    paths.splice(index, 1);
    
    this.setData({ 
      imagePaths: paths,
      recognizedContent: paths.length === 0 ? '' : this.data.recognizedContent
    });
  },

  // ✅ 清除所有待发送图片
  clearImage() {
    this.setData({ 
      imagePaths: [],
      currentNoteId: null,
      recognizedContent: ''
    });
  },

  // ✅ 点击消息中的图片 → 预览大图
  previewMessageImage(e) {
    const { msgIndex, imgIndex } = e.currentTarget.dataset;
    const msg = this.data.messages[msgIndex];
    if (!msg || !msg.images || msg.images.length === 0) return;
    
    wx.previewImage({
      current: msg.images[imgIndex],
      urls: msg.images
    });
  },

  // 处理输入框事件
  handleQuestionInput(e) {
    this.setData({ question: e.detail.value });
  },
  // ✅ 新增：快捷提问模板点击事件
  usePrompt(e) {
    const text = e.currentTarget.dataset.text;
    this.setData({ question: text }, () => {
      // 填入后自动发送
      this.sendMessage();
    });
  },

     // 发送消息
  sendMessage() {
    const that = this;
    const q = that.data.question.trim();
    const hasImages = that.data.imagePaths.length > 0;
    const hasNoteId = !!that.data.currentNoteId;

    if (!q && !hasImages) {
      wx.showToast({ title: '请输入问题或上传图片', icon: 'none' });
      return;
    }
    if (this.data.isProcessing) return;

    // 记录当前图片
    const currentImages = [...that.data.imagePaths];
    let userContent = q || '请分析这些图片';
    
    // 更新 UI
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

    // 如果有图片，我们需要把网络图片下载成临时文件，才能传给 AI 接口
    if (currentImages.length > 0) {
      wx.showLoading({ title: 'AI分析图片中...', mask: true });
      
      // 只取第一张图进行分析（体验最好）
      const imgUrl = currentImages[0];
      
      // 核心：下载图片获取本地路径
      wx.downloadFile({
        url: imgUrl,
        success(res) {
          if (res.statusCode === 200) {
            // 拿到本地临时路径后，再上传给 AI 接口
            request.upload('/rag/ask/upload', res.tempFilePath, {
              question: q || '请分析这张图片',
              history: JSON.stringify(historyMessages),
              noteId: that.data.currentNoteId || '',
              userId: userId,
              hasNewImage: 'true'
            })
            .then(data => {
              wx.hideLoading();
              that.setData({ isProcessing: false });
              const content = data && data.content ? data.content : '分析失败';
              const aiMsg = { type: 'ai', content: content };
              that.setData({ messages: [...that.data.messages, aiMsg] });
            })
            .catch(err => {
              wx.hideLoading();
              that.setData({ isProcessing: false });
              console.error('AI分析失败:', err);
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
          console.error('图片下载失败:', err);
          wx.showToast({ title: '网络异常', icon: 'none' });
        }
      });
      
      return; // 图片分支执行完就结束
    }

    // --- 纯文字提问分支 ---
    wx.showLoading({ title: 'AI思考中...', mask: true });
    request.post('/rag/ask', {
      question: q,
      imageBase64: '',
      hasNewImage: false,
      history: historyMessages,
      noteId: that.data.currentNoteId,
      userId: userId
    })
    .then(data => {
      wx.hideLoading();
      that.setData({ isProcessing: false });
      const content = typeof data === 'object' ? data.content : data;
      const aiMsg = { type: 'ai', content: content || '回答失败' };
      that.setData({ messages: [...that.data.messages, aiMsg] });
    })
    .catch(err => {
      wx.hideLoading();
      that.setData({ isProcessing: false });
      console.error('纯文字提问失败:', err);
      wx.showToast({ title: err?.msg || '请求失败', icon: 'none' });
    });
  },

      // 结束对话，生成笔记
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
    
    // ✅ 把用户发的图片拼进去（解除对 tmp 的过滤）
    that.data.messages.forEach(msg => {
      if (msg.type === 'user' && msg.images && msg.images.length > 0) {
        msg.images.forEach((img, idx) => {
          summary += `![图片${idx + 1}](${img})\n\n`; // <--- 这里解除限制
        });
      }
    });
    
    // ✅ 拼接 AI 的回答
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
    })
    .then(() => {
      wx.hideLoading();
      that.setData({ isProcessing: false });
      wx.showToast({ title: '✅ 笔记已保存', icon: 'success' });
      that.resetPage();
      setTimeout(() => { wx.switchTab({ url: '/pages/notes/notes' }); }, 1000);
    })
    .catch(err => {
      wx.hideLoading();
      that.setData({ isProcessing: false });
      wx.showToast({ title: err?.msg || '保存失败', icon: 'none' });
    });
  },

  // 重置页面状态
  resetPage() {
    this.setData({ 
      messages: [], 
      currentNoteId: null, 
      isConversationActive: false, 
      question: '',
      imagePaths: [],
      isProcessing: false,
      recognizedContent: ''
    });
  },

  onShareAppMessage() {
    return {
      title: '🤖 AI 课堂笔记助手',
      path: '/pages/index/index'
    };
  }
});