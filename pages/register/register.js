// pages/register/register.js
Page({
  data: {
    username: '',
    password: '',
    confirmPassword: ''
  },

  handleUsername(e) {
    this.setData({ username: e.detail.value });
  },

  handlePassword(e) {
    this.setData({ password: e.detail.value });
  },

  handleConfirmPassword(e) {
    this.setData({ confirmPassword: e.detail.value });
  },

    // 注册
    doRegister() {
      const that = this;
      const username = that.data.username.trim();
      const password = that.data.password;
  
      if (!username || !password) {
        wx.showToast({ title: '请输入用户名和密码', icon: 'none' });
        return;
      }
  
      // ✅ 前端正则校验
      if (!/^[a-zA-Z0-9_]{4,20}$/.test(username)) {
        wx.showToast({ title: '账号需4-20位字母数字', icon: 'none' });
        return;
      }
  
      if (!/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,}$/.test(password)) {
        wx.showToast({ title: '密码至少8位且含字母数字', icon: 'none' });
        return;
      }
  
      if (password !== that.data.confirmPassword) {
        wx.showToast({ title: '两次密码不一致', icon: 'none' });
        return;
      }
  
      // 发送请求（注意这里建议你换成 app.globalData.baseUrl 或 request.post，兼容之前的改动）
      wx.showLoading({ title: '注册中...' });
      const app = getApp();
      wx.request({
        url: app.globalData.baseUrl + '/user/register', // 确保这里用的是变量
        method: 'POST',
        data: { username: username, password: password },
        success(res) {
          wx.hideLoading();
          if (res.statusCode === 200 && res.data.code === 200) {
            wx.showToast({ title: '注册成功', icon: 'success' });
            setTimeout(() => { wx.navigateBack(); }, 1000);
          } else {
            wx.showToast({ title: res.data.msg || '注册失败', icon: 'none' });
          }
        },
        fail: () => { wx.hideLoading(); wx.showToast({ title: '网络异常', icon: 'none' }); }
      });
    },

  // ✅ 添加 goBack 方法
  goBack() {
    wx.navigateBack();
  }
});