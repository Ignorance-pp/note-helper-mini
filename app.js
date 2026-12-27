// app.js
App({
  onLaunch() {
    const token = wx.getStorageSync('token');
    const username = wx.getStorageSync('username');

    console.log('=== App 启动 ===');
    console.log('Token:', token);
    console.log('Username:', username);

    if (!token || !username) {
      wx.clearStorageSync();
      wx.reLaunch({
        url: '/pages/login/login'
      });
    }
  },
  globalData: {
    // ✅ 确认端口正确
    baseUrl: 'http://localhost:8080',
    // baseUrl: 'http://192.168.134.1:8080',
    userInfo: null
  }
});