// pages/profile/profile.js
const request = require('../../utils/request');
const shareStats = require('../../utils/shareStats');

Page({
  data: {
    username: '未登录',
    displayName: '未登录',
    userId: '',
    noteCount: 0,
    continuousDays: 0,
    totalLikes: 0,
    totalFavorites: 0,
    totalComments: 0,
    avatarUrl: '',
    avatarText: '用',
    isLoggedIn: false
  },

  onShow() {
    this.checkLoginStatus();
    wx.nextTick(() => {
      this.fetchUserInfo();
      this.loadShareStats();
    });
  },

  checkLoginStatus() {
    const token = wx.getStorageSync('token') || '';
    const username = wx.getStorageSync('username') || '';
    const userId = wx.getStorageSync('userId') || '';
    const localAvatar = wx.getStorageSync('avatar') || '';

    if (token && username) {
      const finalAvatar = (localAvatar && localAvatar.startsWith('http'))
        ? localAvatar
        : '/images/default-avatar.png';

      this.setData({
        username,
        displayName: this.formatName(username),
        userId,
        avatarUrl: finalAvatar,
        avatarText: this.safeFirstChar(username),
        isLoggedIn: true
      });

      wx.nextTick(() => this.getNoteCount());
    } else {
      this.clearLocalState();
    }
  },

  async fetchUserInfo() {
    const token = wx.getStorageSync('token') || '';
    if (!token) return;

    try {
      const res = await request.get('/user/info');
      if (res && typeof res === 'object') {
        const finalAvatar = (res.avatar && String(res.avatar).startsWith('http'))
          ? res.avatar
          : '/images/default-avatar.png';

        const name = (typeof res.username === 'string' && res.username)
          ? res.username
          : (this.data.username || '');

        const streak = this.pickStreak(res);

        const update = {
          username: name || '未登录',
          displayName: this.formatName(name),
          userId: res.id || this.data.userId || '',
          avatarUrl: finalAvatar,
          avatarText: this.safeFirstChar(name)
        };
        if (streak !== null) update.continuousDays = streak;

        this.setData(update);

        if (name) wx.setStorageSync('username', name);
        wx.setStorageSync('avatar', finalAvatar);
      }
    } catch (e) {}
  },

  async loadShareStats() {
    const token = wx.getStorageSync('token') || '';
    if (!token) {
      this.setData({ totalLikes: 0, totalFavorites: 0, totalComments: 0 });
      return;
    }

    let list = [];
    try {
      const res = await request.get('/share/my-list');
      list = Array.isArray(res) ? res : [];
    } catch (e) {
      list = [];
    }

    const { totalLikes, totalFavorites, totalComments } = shareStats.aggregate(list);
    this.setData({ totalLikes, totalFavorites, totalComments });
  },

  safeFirstChar(str) {
    if (typeof str !== 'string' || !str.length) return '用';
    return str.substring(0, 1).toUpperCase();
  },

  pickStreak(obj) {
    if (!obj || typeof obj !== 'object') return null;
    const keys = ['continuousDays', 'checkinDays', 'streakDays', 'continuousCheckIn', 'continuous', 'streak'];
    for (let i = 0; i < keys.length; i++) {
      const v = obj[keys[i]];
      if (typeof v === 'number' && !isNaN(v)) return v;
      if (typeof v === 'string' && v !== '' && !isNaN(Number(v))) return Number(v);
    }
    return null;
  },

  formatName(name) {
    if (typeof name !== 'string' || !name) return '未登录';
    if (name.startsWith('wx_') && name.length > 15) {
      return '微信用户_' + name.slice(-4).toUpperCase();
    }
    return name;
  },

  clearLocalState() {
    this.setData({
      username: '未登录',
      displayName: '未登录',
      userId: '',
      avatarUrl: '',
      avatarText: '用',
      noteCount: 0,
      continuousDays: 0,
      totalLikes: 0,
      totalFavorites: 0,
      totalComments: 0,
      isLoggedIn: false
    });
  },

  async getNoteCount() {
    try {
      const res = await request.get('/note/list');
      const notes = Array.isArray(res) ? res : [];
      this.setData({ noteCount: notes.length });

      if (this.data.continuousDays === 0) {
        this.setData({ continuousDays: this.calcStreakFromNotes(notes) });
      }
    } catch (e) {
      if (e && e.code === 401) this.clearLoginInfo();
      this.setData({ noteCount: 0 });
    }
  },

  calcStreakFromNotes(notes) {
    if (!Array.isArray(notes) || notes.length === 0) return 0;
    const daySet = new Set();
    notes.forEach(n => {
      const t = (n && (n.createTime || n.createdAt || n.createDate)) || '';
      if (!t) return;
      const d = String(t).slice(0, 10).replace(/\//g, '-');
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) daySet.add(d);
    });
    if (daySet.size === 0) return 0;

    const fmt = date => {
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    const today = new Date();
    let cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (!daySet.has(fmt(cursor))) cursor.setDate(cursor.getDate() - 1);

    let streak = 0;
    while (daySet.has(fmt(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  },

  clearLoginInfo() {
    wx.clearStorageSync();
    this.clearLocalState();
  },

  onAvatarError() {
    wx.removeStorageSync('avatar');
    this.setData({ avatarUrl: '/images/default-avatar.png' });
    this.fetchUserInfo();
  },

  goToEditProfile() {
    if (!this.data.isLoggedIn) return this.goToLoginWithToast();
    wx.navigateTo({ url: '/pages/edit-profile/edit-profile' });
  },

  goToLiked() {
    if (!this.data.isLoggedIn) return this.goToLoginWithToast();
    wx.switchTab({ url: '/pages/community/community?tab=liked' });
  },

  goToFavorited() {
    if (!this.data.isLoggedIn) return this.goToLoginWithToast();
    wx.switchTab({ url: '/pages/community/community?tab=favorite' });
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
      success: res => {
        if (res.confirm) {
          this.clearLoginInfo();
          wx.showToast({ title: '已退出', icon: 'success' });
          setTimeout(() => { wx.reLaunch({ url: '/pages/login/login' }); }, 1000);
        }
      }
    });
  },

  goToLogin() { wx.reLaunch({ url: '/pages/login/login' }); },

  goToWeeklyReport() {
    if (!this.data.isLoggedIn) return this.goToLoginWithToast();
    wx.showToast({ title: 'AI 学情周报即将上线', icon: 'none' });
  }
});