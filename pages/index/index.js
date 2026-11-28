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

  // ✅ 拍照/选图（支持多选）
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
        const newPaths = res.tempFiles.map(f => f.tempFilePath);
        const allPaths = [...that.data.imagePaths, ...newPaths];
        
        that.setData({ imagePaths: allPaths });
        
        wx.showToast({ 
          title: `✅ 已添加 ${newPaths.length} 张图片`, 
          icon: 'success' 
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

    if (this.data.isProcessing) {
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

    // ✅ 有图片但没有识别过 → 先识别所有图片（不创建笔记）
    if (hasImages && !that.data.recognizedContent) {
      this.setData({ isProcessing: true });
      wx.showLoading({ title: `识别中 1/${that.data.imagePaths.length}...`, mask: true });

      const userId = wx.getStorageSync('userId') || '1';
      const paths = that.data.imagePaths;

      const recognizeAll = async () => {
        let allContent = '';
        for (let i = 0; i < paths.length; i++) {
          wx.showLoading({ 
            title: `识别中 ${i + 1}/${paths.length}...`, 
            mask: true 
          });
          
          try {
            const data = await request.upload('/ai/recognize', paths[i], {
              activeNoteId: '',
              activeUserId: userId
            });
            
            if (data && data.content) {
              allContent += `\n\n--- 第 ${i + 1} 张图片 ---\n${data.content}`;
            }
          } catch (err) {
            console.error(`第 ${i + 1} 张图片识别失败:`, err);
          }
        }
        
        wx.hideLoading();
        
        if (allContent) {
          that.setData({ 
            recognizedContent: allContent.trim(),
            isProcessing: false 
          });
          that.sendMessage();
        } else {
          that.setData({ isProcessing: false });
          wx.showToast({ title: '图片识别失败', icon: 'none' });
        }
      };

      recognizeAll();
      return;
    }

    // ✅ 有 noteId 或已识别内容 → 直接发送
    this.setData({ isProcessing: true });

    // ✅ 关键改动：把当前图片路径一起放进 user 消息
    const currentImages = [...that.data.imagePaths];
    let userContent = q || '请分析这些图片';
    const userMsg = { 
      type: 'user', 
      content: userContent,
      images: currentImages    // ✅ 图片跟着消息走
    };
    
    this.setData({ 
      messages: [...this.data.messages, userMsg],
      question: '',
      imagePaths: []           // ✅ 发送后清空待发送区（但消息里的 images 保留）
    });

    wx.showLoading({ title: 'AI思考中...', mask: true });

    const historyMessages = this.data.messages.map(msg => ({
      role: msg.type === 'user' ? 'user' : 'assistant',
      content: msg.content
    }));

    const userId = wx.getStorageSync('userId') || '1';

    // ✅ 有图片 → 循环上传每张图片到 /rag/ask/upload
    if (currentImages.length > 0) {
      console.log('=== 发送带图片的消息 ===');
      
      const uploadAll = async () => {
        let lastContent = '';
        
        for (let i = 0; i < currentImages.length; i++) {
          wx.showLoading({ 
            title: `分析中 ${i + 1}/${currentImages.length}...`, 
            mask: true 
          });
          
          try {
            const data = await request.upload('/rag/ask/upload', currentImages[i], {
              question: i === 0 ? (q || '请分析这些图片') : `继续分析第 ${i + 1} 张图片`,
              history: JSON.stringify(historyMessages),
              noteId: that.data.currentNoteId || '',
              userId: userId,
              hasNewImage: 'true'
            });
            
            if (data && data.content) {
              lastContent += (lastContent ? '\n\n' : '') + 
                `【第 ${i + 1} 张图片】\n${data.content}`;
            }
          } catch (err) {
            console.error(`第 ${i + 1} 张图片分析失败:`, err);
          }
        }
        
        wx.hideLoading();
        that.setData({ isProcessing: false });
        
        const aiMsg = { 
          type: 'ai', 
          content: lastContent || '分析失败',
          parsedContent: parseMarkdown(lastContent || '分析失败') // <--- 关键
        };
        
        that.setData({ 
          messages: [...that.data.messages, aiMsg],
          currentNoteId: null
        });
      };

      uploadAll().catch(err => {
        wx.hideLoading();
        that.setData({ isProcessing: false });
        console.error('❌ 提问失败:', err);
        
        if (err && err.code === 401) {
          wx.removeStorageSync('token');
          wx.removeStorageSync('userId');
          wx.removeStorageSync('username');
          wx.showToast({ title: '请重新登录', icon: 'none' });
          setTimeout(() => {
            wx.reLaunch({ url: '/pages/login/login' });
          }, 1500);
        } else {
          wx.showToast({ title: err?.msg || '请求失败', icon: 'none' });
        }
      });
    } 
    // 没有图片 → 使用普通 ask 接口
    else {
      console.log('=== 发送纯文本消息 ===');
      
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
        that.setData({ 
          messages: [...that.data.messages, aiMsg]
        });
      })
      .catch(err => {
        wx.hideLoading();
        that.setData({ isProcessing: false });
        console.error('❌ 提问失败:', err);
        
        if (err && err.code === 401) {
          wx.removeStorageSync('token');
          wx.removeStorageSync('userId');
          wx.removeStorageSync('username');
          wx.showToast({ title: '请重新登录', icon: 'none' });
          setTimeout(() => {
            wx.reLaunch({ url: '/pages/login/login' });
          }, 1500);
        } else {
          wx.showToast({ title: err?.msg || '请求失败', icon: 'none' });
        }
      });
    }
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