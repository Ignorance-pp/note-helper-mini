// pages/share/share.js
const request = require('../../utils/request');
const shareStats = require('../../utils/shareStats');

Page({
  data: {
    shareList: [],
    activeCount: 0,
    totalViews: 0
  },

  onShow() {
    this.loadShareList();
  },

  async loadShareList() {
    try {
      wx.showLoading({ title: '加载中...' });
      const res = await request.get('/share/my-list');
      wx.hideLoading();

      let activeCount = 0;
      let totalViews = 0;

      const list = (Array.isArray(res) ? res : []).map(item => {
        const isExpired = new Date(item.expireTime) < new Date();
        const remainDays = Math.ceil((new Date(item.expireTime) - new Date()) / (1000 * 60 * 60 * 24));

        if (!isExpired) activeCount++;
        totalViews += (item.viewCount || 0);

        let createTime = item.createTime || '';
        if (createTime) createTime = createTime.replace('T', ' ').substring(0, 16);

        const stat = shareStats.getStat(item);
        const comments = shareStats.getComments(item);

        const likeCount = stat.likeCount !== undefined
          ? Number(stat.likeCount) || 0
          : Number(item.likeCount || 0);

        const favoriteCount = stat.favoriteCount !== undefined
          ? Number(stat.favoriteCount) || 0
          : Number(item.favoriteCount || 0);

        const commentCount = comments.length > 0
          ? comments.length
          : Number(item.commentCount || 0);

        return {
          ...item,
          createTime,
          isExpired,
          remainDays: remainDays > 0 ? remainDays : 0,
          noteTitle: item.noteTitle || '未命名笔记',
          likeCount,
          favoriteCount,
          commentCount
        };
      });

      this.setData({ shareList: list, activeCount, totalViews });
    } catch (e) {
      wx.hideLoading();
      console.error('加载分享列表失败', e);
    }
  },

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
      wx.showToast({ title: newPermission === 1 ? '已公开到社区' : '已设为私有', icon: 'success' });
      this.loadShareList();
    } catch (err) {
      wx.hideLoading();
      console.error('修改权限失败', err);
      wx.showToast({ title: '操作失败', icon: 'none' });
    }
  },

  async cancelShare(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '确认取消',
      content: '取消后，该笔记将从学习社区移除',
      success: async res => {
        if (res.confirm) {
          try {
            await request.delete(`/share/${id}`);
            wx.showToast({ title: '已取消分享', icon: 'success' });
            this.loadShareList();
          } catch (err) {
            wx.showToast({ title: '操作失败', icon: 'none' });
          }
        }
      }
    });
  },

  goToNote(e) {
    const noteId = e.currentTarget.dataset.noteid;
    const shareCode = e.currentTarget.dataset.code;
  
    if (shareCode) {
      wx.navigateTo({
        url: `/pages/shared-note/shared-note?code=${shareCode}`
      });
      return;
    }
    if (noteId) {
      wx.navigateTo({
        url: `/pages/detail/detail?id=${noteId}`
      });
    }
  },

  goToNotes() { wx.switchTab({ url: '/pages/notes/notes' }); },
  goBack() { wx.navigateBack(); },

  onShareAppMessage() {
    return {
      title: '我的分享 - 课堂笔记助手',
      path: '/pages/share/share'
    };
  }
});