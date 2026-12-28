// pages/notes/notes.js
const request = require('../../utils/request');

Page({
  data: {
    notes: [],              // 全部笔记
    filteredNotes: [],      // 过滤后的笔记
    noteCount: 0,           // 当前显示的笔记数量
    totalCount: 0,          // 全部笔记数量
    searchKeyword: '',      // 搜索关键词
    // 课程分类相关
    courses: [],            // 课程列表（只显示有笔记的）
    selectedCourseId: null, // 当前选中的课程ID，null表示"全部"
    courseScrollLeft: 0     // 分类栏滚动位置
  },

  onShow() {
    // ✅ 先加载笔记，再根据笔记生成分类
    this.loadDataAndCourses();
  },

  // ✅ 加载笔记 + 生成分类
  async loadDataAndCourses() {
    try {
      console.log('=== 开始获取笔记 ===');
      const res = await request.get('/note/list');
      
      const notes = Array.isArray(res) ? res : [];
      
      console.log('✅ 解析后笔记数量:', notes.length);
      
      // 统计哪些课程有笔记
      const usedCourseIds = new Set();
      notes.forEach(note => {
        if (note.courseId !== null && note.courseId !== undefined) {
          usedCourseIds.add(parseInt(note.courseId));
        }
      });
      
      console.log('✅ 有笔记的课程ID:', Array.from(usedCourseIds));
      
      // 加载所有课程，过滤出有笔记的
      await this.loadCoursesByUsedIds(usedCourseIds);
      
      this.setData({
        notes: notes,
        totalCount: notes.length
      });

      this.filterNotes();
      console.log('✅ 笔记加载完成');
    } catch (e) {
      console.error('❌ 加载笔记失败:', e);
      if (e && e.code === 401) {
        wx.removeStorageSync('token');
        wx.removeStorageSync('userId');
        wx.removeStorageSync('username');
        wx.showToast({ title: '请重新登录', icon: 'none' });
        setTimeout(() => {
          wx.reLaunch({ url: '/pages/login/login' });
        }, 1500);
      } else {
        wx.showToast({ title: e?.msg || '加载笔记失败', icon: 'none' });
      }
      this.setData({
        notes: [],
        filteredNotes: [],
        noteCount: 0,
        totalCount: 0,
        courses: [{ id: null, name: '全部' }]
      });
    }
  },

  // ✅ 根据实际使用的课程ID加载课程
  async loadCoursesByUsedIds(usedCourseIds) {
    try {
      const res = await request.get('/course/list');
      const allCourses = Array.isArray(res) ? res : [];
      
      // 只保留用户有笔记的课程
      const usedCourses = allCourses.filter(course => 
        usedCourseIds.has(course.id)
      );
      
      // 按 ID 排序，保证顺序稳定
      usedCourses.sort((a, b) => a.id - b.id);
      
      // 在列表最前面加上"全部"
      const allCourse = { id: null, name: '全部' };
      
      this.setData({
        courses: [allCourse, ...usedCourses]
      });
      
      console.log('✅ 分类列表:', this.data.courses.map(c => c.name).join(', '));
    } catch (e) {
      console.error('❌ 加载课程列表失败:', e);
      // 失败时至少显示"全部"
      this.setData({
        courses: [{ id: null, name: '全部' }]
      });
    }
  },

  // 监听搜索输入
  handleSearchInput(e) {
    this.setData({ searchKeyword: e.detail.value });
    this.filterNotes();
  },

  // 监听课程筛选点击
  handleCourseSelect(e) {
    const courseId = e.currentTarget.dataset.id;
    console.log('=== 选择课程 ===', courseId);
    
    this.setData({ 
      selectedCourseId: courseId === 'null' || courseId === null ? null : parseInt(courseId)
    });
    
    this.filterNotes();
  },

  // 过滤笔记（关键词 + 课程分类）
  filterNotes() {
    const keyword = this.data.searchKeyword.trim().toLowerCase();
    const selectedCourseId = this.data.selectedCourseId;
    const allNotes = Array.isArray(this.data.notes) ? this.data.notes : [];
    
    let filtered = allNotes;
    
    // 1. 按课程过滤
    if (selectedCourseId !== null) {
      filtered = filtered.filter(note => {
        return note.courseId !== null && 
               note.courseId !== undefined && 
               parseInt(note.courseId) === selectedCourseId;
      });
    }
    
    // 2. 按关键词过滤
    if (keyword) {
      filtered = filtered.filter(note => {
        const titleMatch = note.title && note.title.toLowerCase().includes(keyword);
        const contentMatch = note.content && note.content.toLowerCase().includes(keyword);
        const courseMatch = note.courseName && note.courseName.toLowerCase().includes(keyword);
        return titleMatch || contentMatch || courseMatch;
      });
    }
    
    this.setData({ 
      filteredNotes: filtered,
      noteCount: filtered.length
    });
  },

  // 跳转到详情
  goToDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({
      url: `/pages/detail/detail?id=${id}`
    });
  },

  // 删除笔记
  async deleteNote(e) {
    const id = e.currentTarget.dataset.id;
    const that = this;

    wx.showModal({
      title: '确认删除',
      content: '确定要删除这篇笔记吗？',
      success: async (res) => {
        if (res.confirm) {
          try {
            await request.delete(`/note/delete/${id}`);
            wx.showToast({ title: '已删除', icon: 'success' });
            that.loadDataAndCourses();
          } catch (e) {
            console.error('删除失败:', e);
            wx.showToast({ title: e?.msg || '删除失败', icon: 'none' });
          }
        }
      }
    });
  },

  // 下拉刷新
  onPullDownRefresh() {
    this.loadDataAndCourses().then(() => {
      wx.stopPullDownRefresh();
    });
  },
  goToCreateNote() {
    wx.navigateTo({
      url: '/pages/note-edit/note-edit'
    });
  }
});