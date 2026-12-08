// pages/login/login.js
Page({
  data: {
    username: '',
    password: ''
  },

  handleUsername(e) {
    this.setData({ username: e.detail.value });
  },

  handlePassword(e) {
    this.setData({ password: e.detail.value });
  },

  // 登录
  doLogin() {
    const that = this;
    if (!that.data.username || !that.data.password) {
      wx.showToast({ title: '请输入账号密码', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '登录中...' });

    wx.request({
      url: 'http://localhost:8080/user/login',
      method: 'POST',
      data: { 
        username: that.data.username, 
        password: that.data.password 
      },
      success(res) {
        wx.hideLoading();
        
        if (res.statusCode === 200 && res.data.code === 200) {
          const data = res.data.data;
          
          // ✅ 确保所有信息都存储了
          wx.setStorageSync('token', data.token);
          wx.setStorageSync('userId', data.userId);
          wx.setStorageSync('username', data.username);
          
          console.log('=== 登录成功，存储信息 ===');
          console.log('Token:', wx.getStorageSync('token'));
          console.log('UserId:', wx.getStorageSync('userId'));
          console.log('Username:', wx.getStorageSync('username'));

          wx.showToast({ title: '登录成功', icon: 'success' });
          
          setTimeout(() => {
            wx.switchTab({ url: '/pages/index/index' });
          }, 1000);
        } else {
          wx.showToast({ title: res.data.msg || '登录失败', icon: 'none' });
        }
      },
      fail(err) {
        wx.hideLoading();
        wx.showToast({ title: '网络请求失败', icon: 'none' });
        console.error('登录请求失败:', err);
      }
    });
  },
    // 微信一键登录
    doWxLogin() {
      const that = this;
      wx.showLoading({ title: '获取授权中...' });
      
      // 1. 先调用 wx.getUserProfile 弹窗获取微信头像和昵称
      wx.getUserProfile({
        desc: '用于完善用户资料',
        success: (profileRes) => {
          const userInfo = profileRes.userInfo; // 这里有真实头像和昵称
          
          // 2. 然后调用 wx.login 获取 Code 传给后端
          wx.login({
            success(res) {
              if (res.code) {
                const app = getApp();
                wx.request({
                  url: app.globalData.baseUrl + '/user/wxlogin',
                  method: 'POST',
                  data: { 
                    code: res.code,
                    mockName: userInfo.nickName // 传给后端防翻车兜底
                  },
                  success(resp) {
                    wx.hideLoading();
                    if (resp.statusCode === 200 && resp.data.code === 200) {
                      const data = resp.data.data;
                      
                      // ✅ 3. 核心：把真实的微信昵称和头像存入本地 Storage！
                      wx.setStorageSync('token', data.token);
                      wx.setStorageSync('userId', data.userId);
                      wx.setStorageSync('username', userInfo.nickName); 
                      wx.setStorageSync('avatar', userInfo.avatarUrl); 
  
                      wx.showToast({ title: '登录成功', icon: 'success' });
                      setTimeout(() => { wx.switchTab({ url: '/pages/index/index' }); }, 1000);
                    } else {
                      wx.showToast({ title: resp.data.msg || '登录失败', icon: 'none' });
                    }
                  },
                  fail: () => { wx.hideLoading(); wx.showToast({ title: '网络异常', icon: 'none' }); }
                });
              }
            }
          });
        },
        fail: () => {
          wx.hideLoading();
          wx.showToast({ title: '您取消了授权', icon: 'none' });
        }
      });
    },
  
    // 辅助方法：更新资料到后端
    updateProfile(token, avatar, nickname) {
      const app = getApp();
      wx.request({
        url: app.globalData.baseUrl + '/user/updateInfo',
        method: 'POST',
        header: { 'Authorization': 'Bearer ' + token },
        data: { avatar: avatar, nickname: nickname }
      });
    },

  // 跳转到注册页面
  goToRegister() {
    wx.navigateTo({ url: '/pages/register/register' });
  }
});
