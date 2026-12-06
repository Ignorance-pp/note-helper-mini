// pages/stat/stat.js
const request = require('../../utils/request');

Page({
  data: {
    totalNotes: 0,
    thisMonthNotes: 0,
    continuousDays: 0,
    
    // === 趋势图相关 ===
    trendData: [],
    trendMode: 'month', // 默认按月看
    trendYear: new Date().getFullYear(),
    trendMonth: new Date().getMonth() + 1,
    scrollLeft: 0,
    maxTrendCount: 1,
    
    // ✅ 核心新增：加在这里！多列选择器的数据
    multiYearList: [],
    multiMonthList: [],
    multiIndex: [0, 0], // 默认选中的索引

    // ✅ 新增：日历专用的选择器数据
    calYearList: [],
    calMonthList: [],
    calIndex: [0, 0],
    
    // === 日历相关 ===
    calendarDays: [],
    weekDays: ['日', '一', '二', '三', '四', '五', '六'],
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth() + 1,
    calendarTitle: '',
    
    courseDistribution: [],
    loading: true,
    
    todayStr: '',
    minDateStr: '', // 控制最早只能查到注册月
    
    // 用于隐藏左右箭头的边界控制
    nowYear: new Date().getFullYear(),
    nowMonth: new Date().getMonth() + 1,
    minYear: new Date().getFullYear(),
    minMonth: 1
  },

  onLoad() {
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    this.setData({ todayStr: today });
  },

  onShow() {
    this.loadAllData();
  },

  async loadAllData() {
    this.setData({ loading: true });
    try {
      await this.loadStats(); 
      await Promise.all([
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
      const data = res || {};
      
      // 从后端拿到用户注册的月份
      let minDate = data.registerDate;
      if (!minDate) {
        const d = new Date();
        d.setMonth(d.getMonth() - 3);
        minDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      }

      const [minY, minM] = minDate.split('-').map(Number);

      this.setData({
        totalNotes: data.totalNotes || 0,
        thisMonthNotes: data.thisMonthNotes || 0,
        continuousDays: data.continuousDays || 0,
        minDateStr: minDate,
        minYear: minY,
        minMonth: minM
      }, () => {
        // ✅ 拿到时间边界后，初始化选择器列表
        this.initPickerData();      // 初始化趋势选择器
        this.initCalendarPicker();  // ✅ 初始化日历选择器
      });
    } catch (e) { console.error(e); }
  },

  // ========== 多列选择器逻辑 ==========
  initPickerData() {
    const now = new Date();
    const nowYear = now.getFullYear();
    const nowMonth = now.getMonth() + 1;
    
    let minY = this.data.minYear;
    let minM = this.data.minMonth;

    const yearList = [];
    for (let y = minY; y <= nowYear; y++) {
      yearList.push(y);
    }

    this.setData({
      multiYearList: yearList,
      multiMonthList: this.getValidMonths(minY, minY, minM, nowYear, nowMonth) 
    }, () => {
      this.updatePickerIndex();
    });
  },
    // ✅ 新增：初始化日历选择器
    initCalendarPicker() {
      const now = new Date();
      const nowYear = now.getFullYear();
      const nowMonth = now.getMonth() + 1;
      
      let minY = this.data.minYear;
      let minM = this.data.minMonth;
  
      const yearList = [];
      for (let y = minY; y <= nowYear; y++) {
        yearList.push(y);
      }
  
      this.setData({
        calYearList: yearList,
        calMonthList: this.getValidMonths(minY, minY, minM, nowYear, nowMonth) 
      }, () => {
        this.updateCalPickerIndex();
      });
    },
  
    // ✅ 新增：计算日历当前的索引
    updateCalPickerIndex() {
      const yIndex = this.data.calYearList.indexOf(this.data.calYear);
      let mIndex = 0;
      if (yIndex !== -1) {
        mIndex = this.data.calMonthList.indexOf(this.data.calMonth);
        if (mIndex === -1) mIndex = 0;
      }
      this.setData({ calIndex: [yIndex !== -1 ? yIndex : 0, mIndex] });
    },
  
    // ✅ 新增：日历滚轮滑动事件（联动年份和月份）
    onCalPickerColumnChange(e) {
      if (e.detail.column === 0) {
        const selectedYear = this.data.calYearList[e.detail.value];
        const now = new Date();
        const newMonthList = this.getValidMonths(
          selectedYear, 
          this.data.minYear, 
          this.data.minMonth, 
          now.getFullYear(), 
          now.getMonth() + 1
        );
        
        let newMonthIndex = this.data.calMonthList.indexOf(this.data.calMonth);
        if (newMonthIndex >= newMonthList.length) newMonthIndex = newMonthList.length - 1;
        if (newMonthIndex < 0) newMonthIndex = 0;
  
        this.setData({
          calMonthList: newMonthList,
          calIndex: [e.detail.value, newMonthIndex]
        });
      } else if (e.detail.column === 1) {
        this.setData({
          'calIndex[1]': e.detail.value
        });
      }
    },
  
    // ✅ 新增：日历滚轮点击确定
    onCalPickerChange(e) {
      const [yIndex, mIndex] = e.detail.value;
      const year = this.data.calYearList[yIndex];
      const month = this.data.calMonthList[mIndex];
  
      this.setData({ 
        calIndex: [yIndex, mIndex],
        calYear: year, 
        calMonth: month 
      }, () => {
        this.loadCalendar();
      });
    },

  getValidMonths(selectedYear, minY, minM, nowYear, nowMonth) {
    let startM = (selectedYear === minY) ? minM : 1;
    let endM = (selectedYear === nowYear) ? nowMonth : 12;
    let months = [];
    for (let m = startM; m <= endM; m++) {
      months.push(m);
    }
    return months;
  },

  updatePickerIndex() {
    const yIndex = this.data.multiYearList.indexOf(this.data.trendYear);
    let mIndex = 0;
    if (yIndex !== -1) {
      mIndex = this.data.multiMonthList.indexOf(this.data.trendMonth);
      if (mIndex === -1) mIndex = 0;
    }
    this.setData({ multiIndex: [yIndex !== -1 ? yIndex : 0, mIndex] });
  },

  onMultiPickerColumnChange(e) {
    if (e.detail.column === 0) {
      const selectedYear = this.data.multiYearList[e.detail.value];
      const now = new Date();
      const newMonthList = this.getValidMonths(
        selectedYear, 
        this.data.minYear, 
        this.data.minMonth, 
        now.getFullYear(), 
        now.getMonth() + 1
      );
      
      let newMonthIndex = this.data.multiMonthList.indexOf(this.data.trendMonth);
      if (newMonthIndex >= newMonthList.length) newMonthIndex = newMonthList.length - 1;
      if (newMonthIndex < 0) newMonthIndex = 0;

      this.setData({
        multiMonthList: newMonthList,
        multiIndex: [e.detail.value, newMonthIndex]
      });
    } else if (e.detail.column === 1) {
      this.setData({
        'multiIndex[1]': e.detail.value
      });
    }
  },

  onMultiPickerChange(e) {
    const [yIndex, mIndex] = e.detail.value;
    const year = this.data.multiYearList[yIndex];
    const month = this.data.multiMonthList[mIndex];

    this.setData({ 
      multiIndex: [yIndex, mIndex],
      trendYear: year, 
      trendMonth: month 
    }, () => {
      this.loadTrend();
    });
  },

  // ========== 趋势图 ==========
  async loadTrend() {
    try {
      let params = {};
      if (this.data.trendMode === 'week') {
        params = { days: 7 };
      } else {
        params = { 
          days: 31,
          year: this.data.trendYear,
          month: this.data.trendMonth
        };
      }
      
      const res = await request.get('/stats/trend', params);
      const trendData = Array.isArray(res) ? res : [];
      
      let max = 1;
      trendData.forEach(item => { if(item.count > max) max = item.count; });

      this.setData({ 
        trendData, 
        maxTrendCount: max,
        scrollLeft: this.data.trendMode === 'month' ? 9999 : 0 
      });
    } catch (e) { console.error(e); }
  },

  switchTrendMode(e) {
    this.setData({ trendMode: e.currentTarget.dataset.mode }, () => { this.loadTrend(); });
  },

  prevTrendMonth() {
    let { trendYear, trendMonth } = this.data;
    trendMonth--;
    if (trendMonth < 1) { trendMonth = 12; trendYear--; }
    
    if (trendYear < this.data.minYear || (trendYear === this.data.minYear && trendMonth < this.data.minMonth)) {
      wx.showToast({ title: '只能查看到注册当月哦', icon: 'none' });
      return;
    }
    this.setData({ trendYear, trendMonth }, () => {
        this.updatePickerIndex();
        this.loadTrend();
    });
  },

  nextTrendMonth() {
    let { trendYear, trendMonth } = this.data;
    const now = new Date();
    if (trendYear > now.getFullYear() || (trendYear === now.getFullYear() && trendMonth >= now.getMonth() + 1)) {
      wx.showToast({ title: '已经在当前月啦', icon: 'none' });
      return;
    }
    trendMonth++;
    if (trendMonth > 12) { trendMonth = 1; trendYear++; }
    this.setData({ trendYear, trendMonth }, () => {
        this.updatePickerIndex();
        this.loadTrend();
    });
  },

  // ========== 日历 ==========
  async loadCalendar() {
    try {
      const { calYear, calMonth } = this.data;
      const res = await request.get('/stats/calendar', { year: calYear, month: calMonth });
      const noteDays = (res && res.noteDays) || [];
      
      const calendarDays = this.generateCalendar(calYear, calMonth, noteDays);
      this.setData({ 
        calendarDays,
        calendarTitle: `${calYear}年 ${calMonth}月`
      });
    } catch (e) { console.error(e); }
  },

  generateCalendar(year, month, noteDays) {
    const days = [];
    const firstDay = new Date(year, month - 1, 1).getDay();
    const daysInMonth = new Date(year, month, 0).getDate();
    const noteSet = new Set(noteDays.map(d => String(d)));

    for (let i = 0; i < firstDay; i++) {
      days.push({ day: '', hasNote: false, isToday: false });
    }
    for (let i = 1; i <= daysInMonth; i++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      days.push({ 
        day: i, 
        hasNote: noteSet.has(String(i)),
        isToday: dateStr === this.data.todayStr 
      });
    }
    return days;
  },

  prevCalMonth() {
    let { calYear, calMonth } = this.data;
    calMonth--;
    if (calMonth < 1) { calMonth = 12; calYear--; }

    if (calYear < this.data.minYear || (calYear === this.data.minYear && calMonth < this.data.minMonth)) {
      wx.showToast({ title: '不能查看注册前的日历', icon: 'none' });
      return;
    }
    this.setData({ calYear, calMonth }, () => this.loadCalendar());
  },

  nextCalMonth() {
    let { calYear, calMonth } = this.data;
    const now = new Date();
    if (calYear > now.getFullYear() || (calYear === now.getFullYear() && calMonth >= now.getMonth() + 1)) {
      wx.showToast({ title: '不能查看未来日历', icon: 'none' });
      return;
    }
    calMonth++;
    if (calMonth > 12) { calMonth = 1; calYear++; }
    this.setData({ calYear, calMonth }, () => this.loadCalendar());
  },

  onPickCalDate(e) {
    const val = e.detail.value;
    if (val < this.data.minDateStr) {
      wx.showToast({ title: '不能早于注册月份', icon: 'none' });
      return;
    }
    const [year, month] = val.split('-').map(Number);
    this.setData({ calYear: year, calMonth: month }, () => this.loadCalendar());
  },

  backToToday() {
    const d = new Date();
    this.setData({ 
      calYear: d.getFullYear(), 
      calMonth: d.getMonth() + 1 
    }, () => { 
      this.updateCalPickerIndex(); // ✅ 重置日历选择器索引
      this.loadCalendar(); 
    });
  },

  async loadCourseDistribution() {
    try {
      const res = await request.get('/stats/course-distribution');
      this.setData({ courseDistribution: Array.isArray(res) ? res : [] });
    } catch (e) { console.error(e); }
  },

  onPullDownRefresh() {
    this.loadAllData().then(() => { wx.stopPullDownRefresh(); });
  }
});