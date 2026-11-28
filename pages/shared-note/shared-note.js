// pages/shared-note/shared-note.js
const request = require('../../utils/request');

Page({
  data: {
    loading: true,
    note: {},
    shareCode: '',
    error: '',
    showLoginTip: false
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
      console.log('=== 分享笔记响应 ===', res);
      
      // ✅ request 已解包，res 就是笔记数据
      const note = res || {};
      
      // 格式化时间
      if (note.createTime) {
        note.createTime = note.createTime.replace('T', ' ').substring(0, 16);
      }
      
      this.setData({
        loading: false,
        note: note
      });
      
      console.log('✅ 分享笔记加载成功:', note.title);
    } catch (e) {
      console.error('加载分享笔记失败', e);
      this.setData({
        loading: false,
        error: e?.msg || '分享链接已过期或不存在'
      });
      wx.showToast({ title: e?.msg || '分享已过期', icon: 'none' });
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