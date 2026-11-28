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
    if (!that.data.username || !that.data.password) {
      wx.showToast({ title: '请输入用户名和密码', icon: 'none' });
      return;
    }

    if (that.data.password !== that.data.confirmPassword) {
      wx.showToast({ title: '两次密码不一致', icon: 'none' });
      return;
    }

    wx.request({
      url: 'http://localhost:8080/user/register',
      method: 'POST',
      data: { username: that.data.username, password: that.data.password },
      success(res) {
        if (res.statusCode === 200 && res.data.code === 200) {
          wx.showToast({ title: '注册成功', icon: 'success' });
          setTimeout(() => {
            wx.navigateBack();
          }, 1000);
        } else {
          wx.showToast({ title: res.data.msg || '注册失败', icon: 'none' });
        }
      }
    });
  },

  // ✅ 添加 goBack 方法
  goBack() {
    wx.navigateBack();
  }
});