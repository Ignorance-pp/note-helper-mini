// pages/edit-profile/edit-profile.js
const request = require('../../utils/request');
const { parseAiAvatar } = require('../../utils/aiAvatarUtil');

Page({
  data: {
    username: '',
    displayName: '',
    userId: '',
    avatarUrl: '',
    avatarText: '👤',
    isWxLogin: false,
    isUploading: false,

    aiAvatarObj: parseAiAvatar('default'),
    showAiSelector: false,
    sysAiList: [
      { id: 'sys_1', name: '小蓝', cls: 'sys-blue' },
      { id: 'sys_2', name: '小紫', cls: 'sys-purple' },
      { id: 'sys_3', name: '小橙', cls: 'sys-orange' },
      { id: 'sys_4', name: '小绿', cls: 'sys-green' },
      { id: 'sys_5', name: '小粉', cls: 'sys-pink' },
      { id: 'sys_6', name: '小青', cls: 'sys-cyan' },
      { id: 'sys_7', name: '小红', cls: 'sys-red' },
      { id: 'sys_8', name: '小金', cls: 'sys-gold' }
    ],
    customColor: '',
    aiPrompt: '',

    // ✅ 色盘相关
    wheelAngle: 0,          // 当前选中的色相角度
    hueColors: [            // 供离散点备用（如果你仍想用点选，也可保留）
      '#FF3B30', '#FF9500', '#FFCC00', '#34C759',
      '#00C7BE', '#30B0C7', '#007AFF', '#5856D6',
      '#AF52DE', '#FF2D55', '#FF6B6B', '#8E8E93'
    ],

    showNicknameModal: false,
    tempNickname: '',
    showPwdModal: false,
    oldPwd: '',
    newPwd: ''
  },

  onLoad() {
    this.syncLocalUser();
    this.fetchUserInfo();
  },

  onShow() {
    this.syncLocalUser();
  },

  syncLocalUser() {
    const localName = wx.getStorageSync('username') || '用户';
    const localAvatar = wx.getStorageSync('avatar');
    const savedAi = wx.getStorageSync('aiAvatar') || 'default';
    const finalAvatar = (localAvatar && localAvatar.startsWith('http')) ? localAvatar : '/images/default-avatar.png';

    let aiObj = parseAiAvatar(savedAi);
    if (savedAi.startsWith('#')) {
      aiObj = { type: 'default', cls: '', url: '', style: `background:${savedAi}` };
    }

    this.setData({
      avatarUrl: finalAvatar,
      aiAvatarObj: aiObj,
      username: localName,
      displayName: this.formatName(localName),
      avatarText: localName.substring(0, 1).toUpperCase(),
      isWxLogin: wx.getStorageSync('loginType') === 'wx'
    });
  },

  async fetchUserInfo() {
    try {
      const res = await request.get('/user/info');
      if (res) {
        const backAvatar = (res.avatar && res.avatar.startsWith('http')) ? res.avatar : '/images/default-avatar.png';
        const savedAi = res.aiAvatar || 'default';
        let aiObj = parseAiAvatar(savedAi);
        if (savedAi.startsWith('#')) {
          aiObj = { type: 'default', cls: '', url: '', style: `background:${savedAi}` };
        }
        this.setData({
          username: res.username,
          displayName: this.formatName(res.username),
          userId: res.id,
          avatarText: res.username.substring(0, 1).toUpperCase(),
          avatarUrl: backAvatar,
          aiAvatarObj: aiObj
        });
        wx.setStorageSync('aiAvatar', savedAi);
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

  onAvatarError() {
    wx.removeStorageSync('avatar');
    this.setData({ avatarUrl: '/images/default-avatar.png' });
    this.fetchUserInfo();
  },
  onChooseAvatar(e) { this.uploadAvatar(e.detail.avatarUrl); },
  chooseLocalAvatar() {
    wx.chooseMedia({ count: 1, mediaType: ['image'], sourceType: ['album'], sizeType: ['compressed'], success: (res) => { this.uploadAvatar(res.tempFiles[0].tempFilePath); } });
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
        }).catch(() => { wx.hideLoading(); this.setData({ isUploading: false }); });
    }).catch(() => { wx.hideLoading(); this.setData({ isUploading: false }); });
  },

  // ========== AI 形象 ==========
  openAiSelector() { this.setData({ showAiSelector: true }); },
  closeAiSelector() { this.setData({ showAiSelector: false }); },

  saveAiAvatar(val, displayObj) {
    wx.setStorageSync('aiAvatar', val);
    this.setData({ aiAvatarObj: displayObj, showAiSelector: false });
    request.post('/user/updateInfo', { aiAvatar: val });
  },

  selectSystemAi(e) {
    const id = e.currentTarget.dataset.id;
    const aiObj = parseAiAvatar(id);
    this.saveAiAvatar(id, aiObj);
    wx.showToast({ title: '已切换系统形象', icon: 'success' });
  },

  // ✅ 连续色盘：根据点击位置计算角度 → HSV 转 Hex
  onWheelTap(e) {
    const query = wx.createSelectorQuery();
    query.select('.color-wheel').boundingClientRect(rect => {
      if (!rect) return;
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const touch = e.touches && e.touches[0] ? e.touches[0] : e;
      const dx = touch.clientX - centerX;
      const dy = touch.clientY - centerY;

      // conic-gradient 从正上方开始顺时针：用 atan2 后 +90 校准
      let angle = Math.atan2(dy, dx) * 180 / Math.PI + 90;
      if (angle < 0) angle += 360;

      const hue = angle % 360;
      const hex = this.hsvToHex(hue, 75, 95);

      this.setData({
        customColor: hex,
        wheelAngle: hue
      });
    }).exec();
  },

  hsvToHex(h, s, v) {
    s /= 100; v /= 100;
    let r, g, b;
    const i = Math.floor(h / 60) % 6;
    const f = h / 60 - Math.floor(h / 60);
    const p = v * (1 - s);
    const q = v * (1 - f * s);
    const t = v * (1 - (1 - f) * s);

    switch (i) {
      case 0: r = v; g = t; b = p; break;
      case 1: r = q; g = v; b = p; break;
      case 2: r = p; g = v; b = t; break;
      case 3: r = p; g = q; b = v; break;
      case 4: r = t; g = p; b = v; break;
      default: r = v; g = p; b = q; break;
    }

    const toHex = (x) => {
      const hex = Math.round(x * 255).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    };
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
  },

  onColorInput(e) { this.setData({ customColor: e.detail.value }); },

  applyCustomColor() {
    const hex = this.data.customColor.trim();
    if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) {
      return wx.showToast({ title: '请输入正确的十六进制颜色码', icon: 'none' });
    }
    if (hex.toLowerCase() === '#000000' || hex.toLowerCase() === '#ffffff') {
      return wx.showToast({ title: '该颜色对比度不佳，请换一个', icon: 'none' });
    }
    const aiObj = { type: 'default', cls: '', url: '', style: `background:${hex}` };
    this.saveAiAvatar(hex, aiObj);
    wx.showToast({ title: '自定义配色已应用', icon: 'success' });
  },

  uploadCustomAi() {
    this.setData({ showAiSelector: false });
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'], sizeType: ['compressed'],
      success: (res) => {
        const file = res.tempFiles[0];
        if (file.size > 2 * 1024 * 1024) {
          return wx.showToast({ title: '图片超过2MB，请重新选择', icon: 'none' });
        }
        wx.showLoading({ title: '上传中...', mask: true });
        request.upload('/file/upload', file.tempFilePath, {}).then(url => {
            const realUrl = url.data || url;
            const aiObj = { type: 'img', cls: '', url: realUrl };
            this.saveAiAvatar(realUrl, aiObj);
            wx.hideLoading();
            wx.showToast({ title: 'AI形象已更新', icon: 'success' });
        }).catch(() => { wx.hideLoading(); wx.showToast({ title: '上传失败', icon: 'none' }); });
      }
    });
  },

  onAiPromptInput(e) { this.setData({ aiPrompt: e.detail.value }); },

  generateAiAvatar() {
    wx.showLoading({ title: 'AI 绘画中，请稍候...', mask: true });
    request.post('/ai/generate-avatar', {
      prompt: this.data.aiPrompt || ''
    }, {
      timeout: 180000
    }).then(url => {
      wx.hideLoading();
      const aiObj = { type: 'img', cls: '', url: url, style: '' };
      this.saveAiAvatar(url, aiObj);
      wx.showToast({ title: 'AI 形象已生成', icon: 'success' });
    }).catch(err => {
      wx.hideLoading();
      wx.showToast({ title: err.msg || '生成失败', icon: 'none' });
    });
  },

  onAiImgError() {
    console.warn('AI 形象图片加载失败，回退默认');
    this.setData({ aiAvatarObj: parseAiAvatar('default') });
    wx.showToast({ title: '生成失败，已回退默认', icon: 'none' });
  },

  // 昵称 / 密码等保持不变
  openNicknameModal() {
    let initName = this.data.username;
    if (initName.startsWith('wx_')) initName = '';
    this.setData({ showNicknameModal: true, tempNickname: initName });
  },
  closeNicknameModal() { this.setData({ showNicknameModal: false }); },
  onNicknameInput(e) { this.setData({ tempNickname: e.detail.value }); },
  onNicknameBlur(e) { if (e.detail.value) this.setData({ tempNickname: e.detail.value }); },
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
        this.setData({ username: newName, displayName: this.formatName(newName), avatarText: newName.substring(0, 1).toUpperCase(), showNicknameModal: false });
        wx.setStorageSync('username', newName);
    }).catch(err => {
      wx.hideLoading();
      wx.showToast({ title: err.msg || '修改失败', icon: 'none' });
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
        setTimeout(() => { wx.clearStorageSync(); wx.reLaunch({ url: '/pages/login/login' }); }, 1500);
    }).catch(err => { wx.hideLoading(); wx.showToast({ title: err.msg || '修改失败', icon: 'none' }); });
  },

  stopPropagation() {},
  goBack() { wx.navigateBack(); }
});