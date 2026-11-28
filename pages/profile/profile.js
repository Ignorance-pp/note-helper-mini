// pages/profile/profile.js
const request = require('../../utils/request');

Page({
  data: {
    username: '未登录',
    userId: '',
    noteCount: 0,
    avatarText: '👤',
    isLoggedIn: false
  },

  onShow() {
    this.checkLoginStatus();
  },

  checkLoginStatus() {
    const token = wx.getStorageSync('token');
    const username = wx.getStorageSync('username');
    const userId = wx.getStorageSync('userId');

    console.log('=== 个人中心检查登录状态 ===');
    console.log('Token:', token);
    console.log('Username:', username);
    console.log('UserId:', userId);

    if (token && username) {
      this.setData({
        username: username,
        userId: userId || '',
        avatarText: username.substring(0, 1).toUpperCase(),
        isLoggedIn: true
      });
      this.getNoteCount();
    } else {
      this.setData({
        username: '未登录',
        userId: '',
        avatarText: '👤',
        noteCount: 0,
        isLoggedIn: false
      });
    }
  },

  async getNoteCount() {
    try {
      console.log('=== 获取笔记数量 ===');
      const res = await request.get('/note/list');
      console.log('✅ 响应数据:', res);
      
      // ✅ request 工具已经解包，res 直接是 data 数组
      const notes = Array.isArray(res) ? res : [];
      console.log('✅ 笔记数量:', notes.length);
      this.setData({ noteCount: notes.length });
    } catch (e) {
      console.error('获取笔记数量失败:', e);
      if (e && e.code === 401) {
        this.clearLoginInfo();
      }
      this.setData({ noteCount: 0 });
    }
  },

  clearLoginInfo() {
    wx.removeStorageSync('token');
    wx.removeStorageSync('userId');
    wx.removeStorageSync('username');
    this.setData({
      username: '未登录',
      userId: '',
      avatarText: '👤',
      noteCount: 0,
      isLoggedIn: false
    });
  },

  // 跳转到我的笔记
  goToMyNotes() {
    if (!this.data.isLoggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' });
      setTimeout(() => {
        wx.reLaunch({ url: '/pages/login/login' });
      }, 1000);
      return;
    }
    wx.switchTab({ url: '/pages/notes/notes' });
  },

  // 跳转到我的分享
  goToMyShares() {
    if (!this.data.isLoggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' });
      setTimeout(() => {
        wx.reLaunch({ url: '/pages/login/login' });
      }, 1000);
      return;
    }
    wx.navigateTo({
      url: '/pages/share/share'
    });
  },

  // 跳转到学习进度
  goToStats() {
    if (!this.data.isLoggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' });
      setTimeout(() => {
        wx.reLaunch({ url: '/pages/login/login' });
      }, 1000);
      return;
    }
    wx.switchTab({ url: '/pages/stat/stat' });
  },

  // 退出登录
  logout() {
    wx.showModal({
      title: '退出登录',
      content: '确定要退出当前账号吗？',
      success: (res) => {
        if (res.confirm) {
          wx.clearStorageSync();
          this.setData({
            username: '未登录',
            userId: '',
            avatarText: '👤',
            noteCount: 0,
            isLoggedIn: false
          });
          wx.showToast({ title: '已退出', icon: 'success' });
          setTimeout(() => {
            wx.reLaunch({ url: '/pages/login/login' });
          }, 1000);
        }
      }
    });
  },

  // 跳转到登录页
  goToLogin() {
    wx.reLaunch({ url: '/pages/login/login' });
  }
});