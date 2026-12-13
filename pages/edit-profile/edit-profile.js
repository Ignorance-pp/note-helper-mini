// pages/edit-profile/edit-profile.js
const request = require('../../utils/request');

Page({
  data: {
    username: '',
    displayName: '',
    userId: '',
    avatarUrl: '',
    avatarText: '👤',
    isWxLogin: false,
    isUploading: false,
    
    showNicknameModal: false,
    tempNickname: '',
    
    showPwdModal: false,
    oldPwd: '',
    newPwd: ''
  },

  onLoad() {
    const localName = wx.getStorageSync('username') || '用户';
    const localAvatar = wx.getStorageSync('avatar');

    const finalAvatar = (localAvatar && localAvatar.startsWith('http')) ? localAvatar : '/images/default-avatar.png';

    this.setData({
      avatarUrl: finalAvatar,
      username: localName,
      displayName: this.formatName(localName),
      avatarText: localName.substring(0, 1).toUpperCase(),
      isWxLogin: wx.getStorageSync('loginType') === 'wx'
    });
    this.fetchUserInfo();
  },

  async fetchUserInfo() {
    try {
      const res = await request.get('/user/info');
      if (res) {
        const backAvatar = (res.avatar && res.avatar.startsWith('http')) ? res.avatar : '/images/default-avatar.png';
        this.setData({
          username: res.username,
          displayName: this.formatName(res.username),
          userId: res.id,
          avatarText: res.username.substring(0, 1).toUpperCase(),
          avatarUrl: backAvatar
        });
      }
    } catch (e) {}
  },

  formatName(name) {
    if (!name) return '';
    if (name.startsWith('wx_') && name.length > 15) {
      return '微信用户_' + name.slice(-4).toUpperCase();
    }
    return name;
  },

  onAvatarError() { this.setData({ avatarUrl: '/images/default-avatar.png' }); },
  onChooseAvatar(e) { this.uploadAvatar(e.detail.avatarUrl); },
  chooseLocalAvatar() {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album'], sizeType: ['compressed'],
      success: (res) => { this.uploadAvatar(res.tempFiles[0].tempFilePath); }
    });
  },

  uploadAvatar(filePath) {
    if (this.data.isUploading) return;
    this.setData({ isUploading: true });
    wx.showLoading({ title: '上传中...', mask: true });
    
    request.upload('/file/upload', filePath, {}).then(url => {
        const realUrl = url.data || url; 
        request.post('/user/updateInfo', { avatar: realUrl }).then(() => {
            wx.hideLoading();
            wx.showToast({ title: '头像已更新', icon: 'success' });
            this.setData({ avatarUrl: realUrl, isUploading: false });
            wx.setStorageSync('avatar', realUrl);
        }).catch(() => {
            wx.hideLoading(); wx.showToast({ title: '同步失败', icon: 'none' }); this.setData({ isUploading: false });
        });
    }).catch(() => {
        wx.hideLoading(); wx.showToast({ title: '图片上传失败', icon: 'none' }); this.setData({ isUploading: false });
    });
  },

  openNicknameModal() {
    let initName = this.data.username;
    if (initName.startsWith('wx_')) initName = ''; 
    this.setData({ showNicknameModal: true, tempNickname: initName });
  },
  closeNicknameModal() { this.setData({ showNicknameModal: false }); },
  
  onNicknameInput(e) { 
    this.setData({ tempNickname: e.detail.value }); 
  },

  // ✅ 当输入框失去焦点时（比如用户选了微信推荐或者点到了别处），同步一次数据
  onNicknameBlur(e) {
    if (e.detail.value) {
      this.setData({ tempNickname: e.detail.value });
    }
  },

  // ✅ 随机生成逻辑保留，用于救命保底
  useRandomNickname() {
    const randomNames = ['星辰大海', '追光少年', '南风知我意', '一只学霸', '晚风', '笔记达人', '努力学习中'];
    const randomName = randomNames[Math.floor(Math.random() * randomNames.length)];
    this.setData({ tempNickname: randomName });
    wx.showToast({ title: '已生成推荐昵称', icon: 'none' });
  },

  saveNickname() {
    const newName = this.data.tempNickname.trim();
    if (!newName) return wx.showToast({ title: '昵称不能为空', icon: 'none' });
    if (newName === this.data.username) return this.closeNicknameModal();

    wx.showLoading({ title: '保存中...' });
    request.post('/user/updateInfo', { nickname: newName }).then(() => {
        wx.hideLoading();
        wx.showToast({ title: '昵称已更新', icon: 'success' });
        this.setData({ 
          username: newName, 
          displayName: this.formatName(newName),
          avatarText: newName.substring(0, 1).toUpperCase(),
          showNicknameModal: false 
        });
        wx.setStorageSync('username', newName);
    }).catch(() => {
        wx.hideLoading(); wx.showToast({ title: '修改失败', icon: 'none' });
    });
  },

  openPwdModal() {
    if (this.data.isWxLogin) return wx.showToast({ title: '微信登录用户无需密码', icon: 'none' });
    this.setData({ showPwdModal: true, oldPwd: '', newPwd: '' });
  },
  closePwdModal() { this.setData({ showPwdModal: false }); },
  onOldPwdInput(e) { this.setData({ oldPwd: e.detail.value }); },
  onNewPwdInput(e) { this.setData({ newPwd: e.detail.value }); },

  savePwd() {
    const { oldPwd, newPwd } = this.data;
    if (!oldPwd || !newPwd) return wx.showToast({ title: '密码不能为空', icon: 'none' });
    if (!/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,}$/.test(newPwd)) {
      return wx.showToast({ title: '新密码需8位含字母数字', icon: 'none' });
    }

    wx.showLoading({ title: '提交中...', mask: true });
    request.post('/user/updatePassword', { oldPassword: oldPwd, newPassword: newPwd }).then(() => {
        wx.hideLoading();
        wx.showToast({ title: '修改成功，请重新登录', icon: 'none' });
        setTimeout(() => {
          wx.clearStorageSync();
          wx.reLaunch({ url: '/pages/login/login' });
        }, 1500);
    }).catch(err => {
        wx.hideLoading(); wx.showToast({ title: err.msg || '修改失败', icon: 'none' });
    });
  },

  stopPropagation() {},
  goBack() { wx.navigateBack(); }
});