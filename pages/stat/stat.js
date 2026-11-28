// pages/stat/stat.js
const request = require('../../utils/request');

Page({
  data: {
    totalNotes: 0,
    thisMonthNotes: 0,
    continuousDays: 0,
    trendData: [],
    calendarDays: [],
    weekDays: ['日', '一', '二', '三', '四', '五', '六'],
    courseDistribution: [],
    loading: true
  },

  onShow() {
    this.loadAllData();
  },

  async loadAllData() {
    this.setData({ loading: true });
    
    try {
      await Promise.all([
        this.loadStats(),
        this.loadTrend(),
        this.loadCalendar(),
        this.loadCourseDistribution()
      ]);
    } catch (e) {
      console.error('加载数据失败', e);
    } finally {
      this.setData({ loading: false });
    }
  },

  async loadStats() {
    try {
      const res = await request.get('/stats/learning');
      // ✅ request 工具已经解包，res 直接是 data 对象
      const data = res || {};
      this.setData({
        totalNotes: data.totalNotes || 0,
        thisMonthNotes: data.thisMonthNotes || 0,
        continuousDays: data.continuousDays || 0
      });
    } catch (e) {
      console.error('加载统计失败', e);
      this.setData({
        totalNotes: 0,
        thisMonthNotes: 0,
        continuousDays: 0
      });
    }
  },

  async loadTrend() {
    try {
      const res = await request.get('/stats/trend');
      // ✅ request 工具已经解包，res 直接是 data 数组
      const trendData = Array.isArray(res) ? res : [];
      this.setData({ trendData });
    } catch (e) {
      console.error('加载趋势失败', e);
      this.setData({
        trendData: [
          { date: this.getDateStr(-6), count: 0 },
          { date: this.getDateStr(-5), count: 0 },
          { date: this.getDateStr(-4), count: 0 },
          { date: this.getDateStr(-3), count: 0 },
          { date: this.getDateStr(-2), count: 0 },
          { date: this.getDateStr(-1), count: 0 },
          { date: this.getDateStr(0), count: 0 }
        ]
      });
    }
  },

  getDateStr(offset) {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  },

  async loadCalendar() {
    try {
      const res = await request.get('/stats/calendar');
      // ✅ request 工具已经解包，res 直接是 data 对象
      const data = res || {};
      const noteDays = data.noteDays || [];
      const year = data.year || new Date().getFullYear();
      const month = data.month || new Date().getMonth() + 1;
      const calendarDays = this.generateCalendar(year, month, noteDays);
      this.setData({ calendarDays });
    } catch (e) {
      console.error('加载日历失败', e);
      this.setData({
        calendarDays: this.generateEmptyCalendar()
      });
    }
  },

  generateCalendar(year, month, noteDays) {
    const days = [];
    const firstDay = new Date(year, month - 1, 1).getDay();
    const daysInMonth = new Date(year, month, 0).getDate();
    const noteSet = new Set(noteDays);

    for (let i = 0; i < firstDay; i++) {
      days.push({ day: '', hasNote: false });
    }

    for (let i = 1; i <= daysInMonth; i++) {
      days.push({
        day: i,
        hasNote: noteSet.has(i)
      });
    }

    return days;
  },

  generateEmptyCalendar() {
    const days = [];
    const today = new Date();
    const year = today.getFullYear();
    const month = today.getMonth() + 1;
    const firstDay = new Date(year, month - 1, 1).getDay();
    const daysInMonth = new Date(year, month, 0).getDate();

    for (let i = 0; i < firstDay; i++) {
      days.push({ day: '', hasNote: false });
    }

    for (let i = 1; i <= daysInMonth; i++) {
      days.push({ day: i, hasNote: false });
    }

    return days;
  },

  async loadCourseDistribution() {
    try {
      const res = await request.get('/stats/course-distribution');
      // ✅ request 工具已经解包，res 直接是 data 数组
      const distribution = Array.isArray(res) ? res : [];
      this.setData({ courseDistribution: distribution });
    } catch (e) {
      console.error('加载课程分布失败', e);
      this.setData({ courseDistribution: [] });
    }
  },

  onPullDownRefresh() {
    this.loadAllData().then(() => {
      wx.stopPullDownRefresh();
    });
  },

  onShareAppMessage() {
    return {
      title: '📊 我的学习进度 - 课堂笔记助手',
      path: '/pages/stat/stat'
    };
  }
});