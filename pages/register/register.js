Page({
  data: {
    username: '',
    password: '',
    confirmPassword: '',
    captcha: '',       // 用户输入的验证码
    captchaImage: '',  // 后端返回的图片 base64
    captchaUuid: '',   // ✅ 新增：必须保存后端给的 uuid
    isLoading: false,
    agreed: false,
    bgTapX: 50,
    bgTapY: 50,
    bgRipple: false
  },

  onLoad() {
    this.refreshCaptcha(); // 页面加载时立刻获取验证码
  },

  handleUsername(e) { this.setData({ username: e.detail.value }); },
  handlePassword(e) { this.setData({ password: e.detail.value }); },
  handleConfirmPassword(e) { this.setData({ confirmPassword: e.detail.value }); },
  handleCaptcha(e) { this.setData({ captcha: e.detail.value }); },
  toggleAgreement() { this.setData({ agreed: !this.data.agreed }); },

  // ✅ 刷新验证码（同步保存 uuid）
  refreshCaptcha() {
    const app = getApp();
    wx.request({
      url: app.globalData.baseUrl + '/user/captcha',
      method: 'GET',
      success: (res) => {
        if (res.data.code === 200) {
          this.setData({ 
            captchaImage: res.data.data.image, 
            captchaUuid: res.data.data.uuid, // ✅ 核心修复：把钥匙存起来
            captcha: '' 
          });
        }
      }
    });
  },

  doRegister() {
    const that = this;
    const { username, password, confirmPassword, captcha, captchaUuid, agreed, isLoading } = that.data;

    if (isLoading) return;
    if (!username || !password || !confirmPassword || !captcha) return wx.showToast({ title: '请填写完整信息', icon: 'none' });
    if (!agreed) return wx.showToast({ title: '请先勾选协议', icon: 'none' });

    // ✅ 放开中文正则校验
    if (!/^[\u4e00-\u9fa5a-zA-Z0-9_]{2,15}$/.test(username)) {
      return wx.showToast({ title: '账号需2-15位中英文或数字', icon: 'none' });
    }  
    if (!/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,}$/.test(password)) return wx.showToast({ title: '密码需8位含字母数字', icon: 'none' });
    if (password !== confirmPassword) return wx.showToast({ title: '两次密码不一致', icon: 'none' });

    that.setData({ isLoading: true });
    wx.showLoading({ title: '注册中...', mask: true });

    const app = getApp();
    wx.request({
      url: app.globalData.baseUrl + '/user/register',
      method: 'POST',
      // ✅ 核心修复：把 uuid 和 captcha 一起传给后端
      data: { 
        username, 
        password, 
        captcha, 
        uuid: captchaUuid 
      }, 
      success(res) {
        wx.hideLoading();
        that.setData({ isLoading: false });
        
        if (res.data.code === 200) {
          wx.showToast({ title: '注册成功', icon: 'success' });
          setTimeout(() => { wx.navigateBack(); }, 1000);
        } else {
          wx.showToast({ title: res.data.msg || '注册失败', icon: 'none' });
          that.refreshCaptcha(); // 注册失败刷新验证码
        }
      },
      fail() {
        wx.hideLoading();
        that.setData({ isLoading: false });
        wx.showToast({ title: '网络异常', icon: 'none' });
      }
    });
  },
  onBgTap(e) {
    const { clientX, clientY } = e.detail || {};
    const win = wx.getWindowInfo ? wx.getWindowInfo() : { windowWidth: 375, windowHeight: 667 };
    const x = clientX ? (clientX / win.windowWidth * 100) : 50;
    const y = clientY ? (clientY / win.windowHeight * 100) : 50;
    this.setData({ bgTapX: x, bgTapY: y, bgRipple: false }, () => {
      setTimeout(() => this.setData({ bgRipple: true }), 20);
      clearTimeout(this._rippleTimer);
      this._rippleTimer = setTimeout(() => {
        this.setData({ bgRipple: false });
      }, 900);
    });
  }
});