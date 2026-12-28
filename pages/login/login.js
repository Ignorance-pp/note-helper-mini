// pages/login/login.js
Page({
  data: {
    username: '',
    password: '',
    isLoading: false,
    agreed: true
  },

  handleUsername(e) { this.setData({ username: e.detail.value }); },
  handlePassword(e) { this.setData({ password: e.detail.value }); },
  toggleAgreement() { this.setData({ agreed: !this.data.agreed }); },

  // 1. 普通账号登录
  doLogin() {
    const that = this;
    if (that.data.isLoading) return;
    if (!that.data.username || !that.data.password) {
      wx.showToast({ title: '请输入账号密码', icon: 'none' });
      return;
    }
    if (!that.data.agreed) {
      wx.showToast({ title: '请先勾选用户协议', icon: 'none' });
      return;
    }

    const username = that.data.username.trim();
    if (username.length === 0) return wx.showToast({ title: '请输入账号', icon: 'none' });

    that.setData({ isLoading: true });
    wx.showLoading({ title: '登录中...' });
    const app = getApp();

    wx.request({
      url: app.globalData.baseUrl + '/user/login',
      method: 'POST',
      data: { username: username, password: that.data.password },
      success(res) {
        wx.hideLoading();
        that.setData({ isLoading: false });

        if (res.statusCode === 200 && res.data.code === 200) {
          const data = res.data.data;
          wx.setStorageSync('token', data.token);
          wx.setStorageSync('userId', data.userId);
          wx.setStorageSync('username', data.username);
          wx.setStorageSync('loginType', 'account');
          if (data.avatar) wx.setStorageSync('avatar', data.avatar);
          else wx.removeStorageSync('avatar');

          // ✅ 同步 AI 助教形象，退出重登后不丢失
          if (data.aiAvatar) wx.setStorageSync('aiAvatar', data.aiAvatar);
          else wx.removeStorageSync('aiAvatar');

          wx.showToast({ title: '登录成功', icon: 'success' });
          setTimeout(() => { wx.switchTab({ url: '/pages/index/index' }); }, 1500);
        } else {
          wx.showToast({ title: res.data.msg || '登录失败', icon: 'none' });
        }
      },
      fail() {
        wx.hideLoading();
        that.setData({ isLoading: false });
        wx.showToast({ title: '网络请求失败', icon: 'none' });
      }
    });
  },

  // 2. 微信一键登录
  doWxLogin() {
    const that = this;
    if (that.data.isLoading) return;
    if (!that.data.agreed) return wx.showToast({ title: '请先勾选用户协议', icon: 'none' });

    that.setData({ isLoading: true });
    wx.showLoading({ title: '授权中...' });

    wx.getUserProfile({
      desc: '用于完善用户资料',
      success: (profileRes) => {
        that.doWxLoginRequest(profileRes.userInfo);
      },
      fail: () => {
        that.doWxLoginRequest({ nickName: '微信用户', avatarUrl: '' });
      }
    });
  },

  doWxLoginRequest(userInfo) {
    const that = this;
    wx.login({
      success(res) {
        if (res.code) {
          const app = getApp();
          wx.request({
            url: app.globalData.baseUrl + '/user/wxlogin',
            method: 'POST',
            data: { code: res.code, mockName: userInfo.nickName },
            success(resp) {
              if (resp.statusCode === 200 && resp.data.code === 200) {
                const data = resp.data.data;

                wx.setStorageSync('token', data.token);
                wx.setStorageSync('userId', data.userId);
                wx.setStorageSync('loginType', 'wx');

                // ✅ 优先用后端返回的持久化头像；只有后端为空时才用微信临时头像兜底
                const finalAvatar = data.avatar || userInfo.avatarUrl || '';
                const finalName = data.username || userInfo.nickName || '微信用户';
                wx.setStorageSync('username', finalName);
                wx.setStorageSync('avatar', finalAvatar);

                // ✅ 同步 AI 助教形象
                if (data.aiAvatar) wx.setStorageSync('aiAvatar', data.aiAvatar);
                else wx.removeStorageSync('aiAvatar');

                wx.hideLoading();
                that.setData({ isLoading: false });
                wx.showToast({ title: '登录成功', icon: 'success' });
                setTimeout(() => { wx.switchTab({ url: '/pages/index/index' }); }, 1500);
              } else {
                wx.hideLoading();
                that.setData({ isLoading: false });
                wx.showToast({ title: resp.data.msg || '登录失败', icon: 'none' });
              }
            },
            fail: () => {
              wx.hideLoading();
              that.setData({ isLoading: false });
              wx.showToast({ title: '网络异常', icon: 'none' });
            }
          });
        }
      }
    });
  },

  goToRegister() {
    wx.navigateTo({ url: '/pages/register/register' });
  }
});