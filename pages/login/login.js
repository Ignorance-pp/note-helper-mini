// pages/login/login.js
Page({
  data: {
    username: '',
    password: '',
    isLoading: false, // ✅ 防连点锁
    agreed: true      // ✅ 用户协议默认勾选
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

    // ✅ 修复：从 data 中获取变量，并做非空校验
    const username = that.data.username.trim();
    if (username.length === 0) {
      return wx.showToast({ title: '请输入账号', icon: 'none' });
    }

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
          
          wx.showToast({ title: '登录成功', icon: 'success' });
          setTimeout(() => { wx.switchTab({ url: '/pages/index/index' }); }, 1000);
        } else {
          wx.showToast({ title: res.data.msg || '登录失败', icon: 'none' });
        }
      },
      fail(err) {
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
    
    // ✅ 优化：如果用户拒绝授权，我们依然允许他登录（用默认信息）
    wx.getUserProfile({
      desc: '用于完善用户资料',
      success: (profileRes) => {
        that.doWxLoginRequest(profileRes.userInfo);
      },
      fail: () => {
        // 用户拒绝了，给他默认信息兜底登录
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

                const finalAvatar = data.avatar || userInfo.avatarUrl;
                const finalName = data.username || userInfo.nickName;
                wx.setStorageSync('username', finalName); 
                wx.setStorageSync('avatar', finalAvatar); 

                that.updateProfile(data.token, userInfo.avatarUrl, userInfo.nickName, () => {
                  wx.hideLoading();
                  that.setData({ isLoading: false });
                  wx.showToast({ title: '登录成功', icon: 'success' });
                  setTimeout(() => { wx.switchTab({ url: '/pages/index/index' }); }, 1000);
                });
              } else {
                wx.hideLoading();
                that.setData({ isLoading: false });
                wx.showToast({ title: resp.data.msg || '登录失败', icon: 'none' });
              }
            },
            fail: () => { wx.hideLoading(); that.setData({ isLoading: false }); wx.showToast({ title: '网络异常', icon: 'none' }); }
          });
        }
      }
    });
  },
  
  updateProfile(token, avatar, nickname, callback) {
    const app = getApp();
    // 如果没有传头像，就不更新头像
    const reqData = { nickname: nickname };
    if (avatar) reqData.avatar = avatar;

    wx.request({
      url: app.globalData.baseUrl + '/user/updateInfo',
      method: 'POST',
      header: { 'Authorization': 'Bearer ' + token },
      data: reqData,
      complete: () => { if (callback) callback(); }
    });
  },

  goToRegister() {
    wx.navigateTo({ url: '/pages/register/register' });
  }
});