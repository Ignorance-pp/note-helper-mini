// pages/notes/notes.js
const request = require('../../utils/request');
const shareStats = require('../../utils/shareStats');

Page({
  data: {
    notes: [],
    filteredNotes: [],
    noteCount: 0,
    totalCount: 0,
    searchKeyword: '',
    courses: [],
    selectedCourseId: null,
    courseScrollLeft: 0
  },

  onShow() {
    this.loadDataAndCourses();
  },

  async loadDataAndCourses() {
    try {
      const res = await request.get('/note/list');
      const notes = Array.isArray(res) ? res : [];

      const usedCourseIds = new Set();
      notes.forEach(note => {
        if (note.courseId !== null && note.courseId !== undefined) {
          usedCourseIds.add(parseInt(note.courseId));
        }
      });

      await this.loadCoursesByUsedIds(usedCourseIds);

      const decorated = notes.map(n => {
        const s = shareStats.getStat(n);
        return {
          ...n,
          likeCount: s.likeCount !== undefined ? Number(s.likeCount) || 0 : Number(n.likeCount || 0),
          favoriteCount: s.favoriteCount !== undefined ? Number(s.favoriteCount) || 0 : Number(n.favoriteCount || 0),
          hasShare: !!n.shareId
        };
      });

      this.setData({
        notes: decorated,
        totalCount: decorated.length
      });

      this.filterNotes();
    } catch (e) {
      if (e && e.code === 401) {
        wx.removeStorageSync('token');
        wx.removeStorageSync('userId');
        wx.removeStorageSync('username');
        wx.showToast({ title: '请重新登录', icon: 'none' });
        setTimeout(() => { wx.reLaunch({ url: '/pages/login/login' }); }, 1500);
      } else {
        wx.showToast({ title: (e && e.msg) || '加载笔记失败', icon: 'none' });
      }
      this.setData({
        notes: [], filteredNotes: [], noteCount: 0, totalCount: 0,
        courses: [{ id: null, name: '全部' }]
      });
    }
  },

  async loadCoursesByUsedIds(usedCourseIds) {
    try {
      const res = await request.get('/course/list');
      const allCourses = Array.isArray(res) ? res : [];
      const usedCourses = allCourses.filter(course => usedCourseIds.has(course.id));
      usedCourses.sort((a, b) => a.id - b.id);
      this.setData({ courses: [{ id: null, name: '全部' }, ...usedCourses] });
    } catch (e) {
      this.setData({ courses: [{ id: null, name: '全部' }] });
    }
  },

  handleSearchInput(e) {
    this.setData({ searchKeyword: e.detail.value });
    this.filterNotes();
  },

  handleCourseSelect(e) {
    const courseId = e.currentTarget.dataset.id;
    this.setData({
      selectedCourseId: courseId === 'null' || courseId === null ? null : parseInt(courseId)
    });
    this.filterNotes();
  },

  filterNotes() {
    const keyword = this.data.searchKeyword.trim().toLowerCase();
    const selectedCourseId = this.data.selectedCourseId;
    const allNotes = Array.isArray(this.data.notes) ? this.data.notes : [];
    let filtered = allNotes;

    if (selectedCourseId !== null) {
      filtered = filtered.filter(note =>
        note.courseId !== null && note.courseId !== undefined && parseInt(note.courseId) === selectedCourseId
      );
    }

    if (keyword) {
      filtered = filtered.filter(note => {
        const titleMatch = note.title && note.title.toLowerCase().includes(keyword);
        const contentMatch = note.content && note.content.toLowerCase().includes(keyword);
        const courseMatch = note.courseName && note.courseName.toLowerCase().includes(keyword);
        return titleMatch || contentMatch || courseMatch;
      });
    }

    this.setData({ filteredNotes: filtered, noteCount: filtered.length });
  },

  goToDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}` });
  },

  async deleteNote(e) {
    const id = e.currentTarget.dataset.id;
    const that = this;
    wx.showModal({
      title: '确认删除',
      content: '确定要删除这篇笔记吗？',
      success: async res => {
        if (res.confirm) {
          try {
            await request.delete(`/note/delete/${id}`);
            wx.showToast({ title: '已删除', icon: 'success' });
            that.loadDataAndCourses();
          } catch (err) {
            wx.showToast({ title: (err && err.msg) || '删除失败', icon: 'none' });
          }
        }
      }
    });
  },

  onPullDownRefresh() {
    this.loadDataAndCourses().then(() => wx.stopPullDownRefresh());
  },

  goToCreateNote() {
    wx.navigateTo({ url: '/pages/note-edit/note-edit' });
  }
});