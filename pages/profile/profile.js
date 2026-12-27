// pages/profile/profile.js
const request = require('../../utils/request');

Page({
  data: {
    username: '未登录',
    displayName: '未登录',
    userId: '',
    noteCount: 0,
    avatarUrl: '',     
    avatarText: '👤',  
    isLoggedIn: false
  },

  onShow() {
    // 先根据本地缓存快速渲染，防止白屏
    this.checkLoginStatus();
    // 然后立刻请求后端，确保拿到最新修改的名字
    this.fetchUserInfo();
  },

  checkLoginStatus() {
    const token = wx.getStorageSync('token');
    const username = wx.getStorageSync('username');
    const userId = wx.getStorageSync('userId');
    const localAvatar = wx.getStorageSync('avatar'); 

    if (token && username) {
      const finalAvatar = (localAvatar && localAvatar.startsWith('http')) 
          ? localAvatar 
          : '/images/default-avatar.png';

      this.setData({
        username: username,
        displayName: this.formatName(username),
        userId: userId || '',
        avatarUrl: finalAvatar, 
        avatarText: username.substring(0, 1).toUpperCase(), 
        isLoggedIn: true
      });
      this.getNoteCount();
    } else {
      this.clearLocalState();
    }
  },

  // ✅ 新增：从后端拉取最新用户信息，确保修改后立刻同步
  async fetchUserInfo() {
    const token = wx.getStorageSync('token');
    if (!token) return;
    
    try {
      const res = await request.get('/user/info');
      if (res) {
        const finalAvatar = (res.avatar && res.avatar.startsWith('http')) 
            ? res.avatar 
            : '/images/default-avatar.png';

        this.setData({
          username: res.username,
          displayName: this.formatName(res.username),
          userId: res.id,
          avatarUrl: finalAvatar,
          avatarText: res.username.substring(0, 1).toUpperCase()
        });
        // 同步更新本地缓存，保持一致
        wx.setStorageSync('username', res.username);
        wx.setStorageSync('avatar', finalAvatar);
      }
    } catch (e) {
      // 静默失败
    }
  },

  // ✅ 修复：只有当真的是默认生成的乱码时，才截断；用户改过的名字就保留
  formatName(name) {
    if (!name) return '';
    if (name.startsWith('wx_') && name.length > 15) {
      return '微信用户_' + name.slice(-4).toUpperCase();
    }
    return name; // 用户改的名字，如"小木"，原样返回
  },

  clearLocalState() {
    this.setData({
      username: '未登录', displayName: '未登录', userId: '', avatarUrl: '', avatarText: '👤',
      noteCount: 0, isLoggedIn: false
    });
  },

  async getNoteCount() {
    try {
      const res = await request.get('/note/list');
      const notes = Array.isArray(res) ? res : [];
      this.setData({ noteCount: notes.length });
    } catch (e) {
      if (e && e.code === 401) this.clearLoginInfo();
      this.setData({ noteCount: 0 });
    }
  },

  clearLoginInfo() {
    wx.clearStorageSync();
    this.clearLocalState();
  },

  onAvatarError() {
    console.warn('头像加载失败，清理死链并重新拉取');
    wx.removeStorageSync('avatar');
    this.setData({ avatarUrl: '/images/default-avatar.png' });
    this.fetchUserInfo(); // 重新从后端拉真实头像
  },

  async fetchUserInfo() {
    try {
      const res = await request.get('/user/info');
      if (res && res.avatar && res.avatar.startsWith('http')) {
        wx.setStorageSync('avatar', res.avatar);
        this.setData({ avatarUrl: res.avatar });
      }
    } catch (e) {}
  },

  goToEditProfile() {
    if (!this.data.isLoggedIn) return this.goToLoginWithToast();
    wx.navigateTo({ url: '/pages/edit-profile/edit-profile' });
  },

  goToMyNotes() {
    if (!this.data.isLoggedIn) return this.goToLoginWithToast();
    wx.switchTab({ url: '/pages/notes/notes' });
  },
  goToMyShares() {
    if (!this.data.isLoggedIn) return this.goToLoginWithToast();
    wx.navigateTo({ url: '/pages/share/share' });
  },
  goToStats() {
    if (!this.data.isLoggedIn) return this.goToLoginWithToast();
    wx.switchTab({ url: '/pages/stat/stat' });
  },
  goToLoginWithToast() {
    wx.showToast({ title: '请先登录', icon: 'none' });
    setTimeout(() => { wx.reLaunch({ url: '/pages/login/login' }); }, 1000);
  },
  logout() {
    wx.showModal({
      title: '退出登录',
      content: '确定要退出当前账号吗？',
      success: (res) => {
        if (res.confirm) {
          this.clearLoginInfo();
          wx.showToast({ title: '已退出', icon: 'success' });
          setTimeout(() => { wx.reLaunch({ url: '/pages/login/login' }); }, 1000);
        }
      }
    });
  },
  goToLogin() { wx.reLaunch({ url: '/pages/login/login' }); }
});