// pages/profile/profile.js
const request = require('../../utils/request');

Page({
  data: {
    username: '未登录',
    userId: '',
    noteCount: 0,
    avatarUrl: '',     // ✅ 用于存放微信头像
    avatarText: '👤',  // 兜底文字头像
    isLoggedIn: false
  },

  onShow() {
    this.checkLoginStatus();
  },

  checkLoginStatus() {
    const token = wx.getStorageSync('token');
    const username = wx.getStorageSync('username');
    const userId = wx.getStorageSync('userId');
    const avatar = wx.getStorageSync('avatar'); // ✅ 取出微信登录时存的头像

    console.log('=== 个人中心检查登录状态 ===');
    
    if (token && username) {
      this.setData({
        username: username,
        userId: userId || '',
        avatarUrl: avatar || '', // ✅ 设置头像链接
        avatarText: username.substring(0, 1).toUpperCase(), // 如果没有头像，取昵称首字母
        isLoggedIn: true
      });
      this.getNoteCount();
    } else {
      this.setData({
        username: '未登录',
        userId: '',
        avatarUrl: '',
        avatarText: '👤',
        noteCount: 0,
        isLoggedIn: false
      });
    }
  },

  async getNoteCount() {
    try {
      const res = await request.get('/note/list');
      const notes = Array.isArray(res) ? res : [];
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
    wx.removeStorageSync('avatar'); // ✅ 退出时清理头像
    this.setData({
      username: '未登录',
      userId: '',
      avatarUrl: '',
      avatarText: '👤',
      noteCount: 0,
      isLoggedIn: false
    });
  },

  // 跳转到我的笔记
  goToMyNotes() {
    if (!this.data.isLoggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' });
      setTimeout(() => { wx.reLaunch({ url: '/pages/login/login' }); }, 1000);
      return;
    }
    wx.switchTab({ url: '/pages/notes/notes' });
  },

  // 跳转到我的分享
  goToMyShares() {
    if (!this.data.isLoggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' });
      setTimeout(() => { wx.reLaunch({ url: '/pages/login/login' }); }, 1000);
      return;
    }
    wx.navigateTo({ url: '/pages/share/share' });
  },

  // 跳转到学习进度
  goToStats() {
    if (!this.data.isLoggedIn) {
      wx.showToast({ title: '请先登录', icon: 'none' });
      setTimeout(() => { wx.reLaunch({ url: '/pages/login/login' }); }, 1000);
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
            avatarUrl: '',
            avatarText: '👤',
            noteCount: 0,
            isLoggedIn: false
          });
          wx.showToast({ title: '已退出', icon: 'success' });
          setTimeout(() => { wx.reLaunch({ url: '/pages/login/login' }); }, 1000);
        }
      }
    });
  },
    // ✅ 处理头像更换
    onChooseAvatar(e) {
      const { avatarUrl } = e.detail;
      this.setData({ avatarUrl: avatarUrl });
      wx.setStorageSync('avatar', avatarUrl);
      wx.showToast({ title: '头像已更新', icon: 'success' });
    },
  
    // ✅ 处理昵称修改
    onNicknameChange(e) {
      const newNickname = e.detail.value;
      if (!newNickname || newNickname === this.data.username) return;
      this.setData({ username: newNickname });
      wx.setStorageSync('username', newNickname);
      wx.showToast({ title: '昵称已更新', icon: 'success' });
    },

  // 跳转到登录页
  goToLogin() {
    wx.reLaunch({ url: '/pages/login/login' });
  }
});