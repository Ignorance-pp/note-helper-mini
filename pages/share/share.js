// pages/share/share.js
const request = require('../../utils/request');

Page({
  data: {
    shareList: [],
    activeCount: 0,
    totalViews: 0
  },

  onShow() {
    this.loadShareList();
  },

  // 加载我的分享列表
  async loadShareList() {
    try {
      wx.showLoading({ title: '加载中...' });
      const res = await request.get('/share/my-list');
      wx.hideLoading();

      let activeCount = 0;
      let totalViews = 0;

      // ✅ request 已解包，res 直接是数组
      const list = (Array.isArray(res) ? res : []).map(item => {
        const isExpired = new Date(item.expireTime) < new Date();
        const remainDays = Math.ceil((new Date(item.expireTime) - new Date()) / (1000 * 60 * 60 * 24));

        if (!isExpired) activeCount++;
        totalViews += (item.viewCount || 0);

        // 格式化时间
        let createTime = item.createTime || '';
        if (createTime) {
          createTime = createTime.replace('T', ' ').substring(0, 16);
        }

        return {
          ...item,
          createTime,
          isExpired,
          remainDays: remainDays > 0 ? remainDays : 0,
          noteTitle: item.noteTitle || '未命名笔记'
        };
      });

      this.setData({
        shareList: list,
        activeCount,
        totalViews
      });
    } catch (e) {
      wx.hideLoading();
      console.error('加载分享列表失败', e);
    }
  },

  // 切换权限
  async togglePermission(e) {
    const { id, permission } = e.currentTarget.dataset;
    const newPermission = permission === 1 ? 0 : 1;

    try {
      wx.showLoading({ title: '切换中...' });
      await request.post('/share/update-permission', {
        shareId: id,
        permission: newPermission
      });
      wx.hideLoading();
      wx.showToast({
        title: newPermission === 1 ? '已公开到社区' : '已设为私有',
        icon: 'success'
      });
      this.loadShareList();
    } catch (e) {
      wx.hideLoading();
      console.error('修改权限失败', e);
      wx.showToast({ title: '操作失败', icon: 'none' });
    }
  },

  // 取消分享
  async cancelShare(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '确认取消',
      content: '取消后，该笔记将从学习社区移除',
      success: async (res) => {
        if (res.confirm) {
          try {
            await request.delete(`/share/${id}`);
            wx.showToast({ title: '已取消分享', icon: 'success' });
            this.loadShareList();
          } catch (e) {
            console.error('取消分享失败', e);
            wx.showToast({ title: '操作失败', icon: 'none' });
          }
        }
      }
    });
  },

  // 查看笔记
  goToNote(e) {
    const noteId = e.currentTarget.dataset.noteid;
    if (noteId) {
      wx.navigateTo({
        url: `/pages/detail/detail?id=${noteId}`
      });
    }
  },

  // 跳转到笔记库
  goToNotes() {
    wx.switchTab({ url: '/pages/notes/notes' });
  },

  // 返回上一页
  goBack() {
    wx.navigateBack();
  },

  // 分享配置
  onShareAppMessage() {
    return {
      title: '📤 我的分享 - 课堂笔记助手',
      path: '/pages/share/share'
    };
  }
});