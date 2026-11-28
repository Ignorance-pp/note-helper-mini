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

  // 跳转到注册页面
  goToRegister() {
    wx.navigateTo({ url: '/pages/register/register' });
  }
});