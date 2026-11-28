// pages/community/community.js
const request = require('../../utils/request');

Page({
  data: {
    notes: [],
    filteredNotes: [],
    loading: true,
    searchKeyword: '',
    page: 1,
    size: 20,
    hasMore: true
  },

  onLoad() {
    this.loadCommunityNotes();
  },

  onShow() {
    // 每次显示时刷新
    this.setData({ page: 1, hasMore: true });
    this.loadCommunityNotes();
  },

  // 加载社区笔记
  async loadCommunityNotes() {
    if (!this.data.hasMore) return;

    try {
      this.setData({ loading: true });

      const res = await request.get('/share/community', {
        page: this.data.page,
        size: this.data.size
      });

      const notes = Array.isArray(res) ? res : [];

      if (notes.length < this.data.size) {
        this.setData({ hasMore: false });
      }

      // 格式化时间
      const formattedNotes = notes.map(note => {
        let createTime = note.createTime || '';
        if (createTime) {
          createTime = createTime.replace('T', ' ').substring(0, 16);
        }
        return { ...note, createTime };
      });

      const allNotes = this.data.page === 1 ? formattedNotes : [...this.data.notes, ...formattedNotes];

      this.setData({
        notes: allNotes,
        filteredNotes: allNotes,
        loading: false
      });

      this.filterNotes();
    } catch (e) {
      console.error('加载社区笔记失败:', e);
      this.setData({ loading: false });
      wx.showToast({ title: e?.msg || '加载失败', icon: 'none' });
    }
  },

  // 加载更多
  loadMore() {
    if (!this.data.hasMore || this.data.loading) return;
    this.setData({ page: this.data.page + 1 });
    this.loadCommunityNotes();
  },

  // 搜索输入
  handleSearchInput(e) {
    this.setData({ searchKeyword: e.detail.value });
    this.filterNotes();
  },

  // 过滤笔记
  filterNotes() {
    const keyword = this.data.searchKeyword.trim().toLowerCase();
    const allNotes = this.data.notes;

    if (!keyword) {
      this.setData({ filteredNotes: allNotes });
      return;
    }

    const filtered = allNotes.filter(note => {
      const titleMatch = note.title && note.title.toLowerCase().includes(keyword);
      const contentMatch = note.content && note.content.toLowerCase().includes(keyword);
      const authorMatch = note.authorName && note.authorName.toLowerCase().includes(keyword);
      return titleMatch || contentMatch || authorMatch;
    });

    this.setData({ filteredNotes: filtered });
  },

  // 查看笔记详情
  goToDetail(e) {
    const shareCode = e.currentTarget.dataset.code;
    wx.navigateTo({
      url: `/pages/shared-note/shared-note?code=${shareCode}`
    });
  },

  // 下拉刷新
  onPullDownRefresh() {
    this.setData({ page: 1, hasMore: true });
    this.loadCommunityNotes().then(() => {
      wx.stopPullDownRefresh();
    });
  },

  // 分享配置
  onShareAppMessage() {
    return {
      title: '📚 学习社区 - 课堂笔记助手',
      path: '/pages/community/community'
    };
  }
});