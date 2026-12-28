// pages/note-edit/note-edit.js
const request = require('../../utils/request');
const { parseMarkdown } = require('../../utils/markdown');

Page({
  data: {
    noteId: '',
    isEdit: false,
    title: '',
    content: '',
    courseName: '',
    courseId: null,
    currentTime: '',
    saving: false,

    showPreview: false,
    previewNodes: [],

    showFormulaPanel: false,
    formulaTab: 'common',
    formulaDraft: '',
    formulaTemplates: {
      common: [
        { label: '分式', preview: 'a/b', latex: '\\frac{a}{b}' },
        { label: '根号', preview: '√x', latex: '\\sqrt{x}' },
        { label: '求和', preview: '∑', latex: '\\sum_{i=1}^{n}' },
        { label: '极限', preview: 'lim', latex: '\\lim_{x \\to 0}' },
        { label: '积分', preview: '∫', latex: '\\int_{a}^{b}' },
        { label: '平方', preview: 'x²', latex: 'x^{2}' }
      ],
      frac: [
        { label: '分式', preview: 'a/b', latex: '\\frac{a}{b}' },
        { label: '根号', preview: '√x', latex: '\\sqrt{x}' },
        { label: 'n次根', preview: 'ⁿ√x', latex: '\\sqrt[n]{x}' },
        { label: '嵌套分式', preview: 'a/b/c', latex: '\\frac{\\frac{a}{b}}{c}' }
      ],
      script: [
        { label: '上标', preview: 'x²', latex: 'x^{2}' },
        { label: '下标', preview: 'x₂', latex: 'x_{2}' },
        { label: '上下标', preview: 'x²₃', latex: 'x_{3}^{2}' }
      ],
      sum: [
        { label: '求和', preview: '∑', latex: '\\sum_{i=1}^{n}' },
        { label: '无穷求和', preview: '∑∞', latex: '\\sum_{n=1}^{\\infty}' },
        { label: '积分', preview: '∫', latex: '\\int_{a}^{b}' },
        { label: '极限', preview: 'lim', latex: '\\lim_{x \\to 0}' }
      ],
      greek: [
        { label: 'α', preview: 'α', latex: '\\alpha' },
        { label: 'β', preview: 'β', latex: '\\beta' },
        { label: 'γ', preview: 'γ', latex: '\\gamma' },
        { label: 'θ', preview: 'θ', latex: '\\theta' },
        { label: 'λ', preview: 'λ', latex: '\\lambda' },
        { label: 'π', preview: 'π', latex: '\\pi' },
        { label: 'σ', preview: 'σ', latex: '\\sigma' },
        { label: 'ω', preview: 'ω', latex: '\\omega' },
        { label: 'Δ', preview: 'Δ', latex: '\\Delta' },
        { label: 'Ω', preview: 'Ω', latex: '\\Omega' }
      ],
      arrow: [
        { label: '→', preview: '→', latex: '\\to' },
        { label: '∞', preview: '∞', latex: '\\infty' },
        { label: '≤', preview: '≤', latex: '\\leq' },
        { label: '≥', preview: '≥', latex: '\\geq' },
        { label: '≠', preview: '≠', latex: '\\neq' },
        { label: '≈', preview: '≈', latex: '\\approx' },
        { label: '±', preview: '±', latex: '\\pm' },
        { label: '×', preview: '×', latex: '\\times' }
      ]
    }
  },

  onLoad(options) {
    const now = new Date();
    const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    this.setData({ currentTime: timeStr });

    if (options.id) {
      this.setData({ noteId: options.id, isEdit: true });
      this.loadNote(options.id);
    }
  },

  async loadNote(id) {
    try {
      wx.showLoading({ title: '加载中...' });
      const res = await request.get(`/note/detail/${id}`);
      wx.hideLoading();
      if (res) {
        this.setData({
          title: res.title || '',
          content: res.content || '',
          courseName: res.courseName || '',
          courseId: res.courseId || null
        });
      }
    } catch (e) {
      wx.hideLoading();
      wx.showToast({ title: '加载笔记失败', icon: 'none' });
    }
  },

  goBack() { wx.navigateBack(); },
  onTitleInput(e) { this.setData({ title: e.detail.value }); },
  onContentInput(e) { this.setData({ content: e.detail.value }); },

  // ===== 预览 =====
  togglePreview() {
    if (this.data.showPreview) {
      this.setData({ showPreview: false });
      return;
    }
    const nodes = parseMarkdown(this.data.content || '');
    this.setData({
      showPreview: true,
      previewNodes: nodes
    });
  },

  // ===== 插入 =====
  appendText(text) {
    const content = this.data.content || '';
    this.setData({ content: content + text });
  },

  insertBold() {
    this.appendText('**加粗文字**');
  },

  insertColor(e) {
    const tag = e.currentTarget.dataset.color;
    this.appendText(`\n${tag}重点内容`);
  },

  chooseImage() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: (res) => {
        const filePath = res.tempFiles[0].tempFilePath;
        wx.showLoading({ title: '上传图片中...', mask: true });
        request.upload('/file/upload', filePath, {})
          .then(url => {
            wx.hideLoading();
            const realUrl = url.data || url;
            this.appendText(`\n![图片](${realUrl})\n`);
          })
          .catch(err => {
            wx.hideLoading();
            wx.showToast({ title: err?.msg || '上传失败', icon: 'none' });
          });
      }
    });
  },

  // ===== 公式面板 =====
  openFormulaPanel() {
    this.setData({ showFormulaPanel: true, formulaDraft: '' });
  },
  closeFormulaPanel() {
    this.setData({ showFormulaPanel: false });
  },
  stopPropagation() {},
  switchFormulaTab(e) {
    this.setData({ formulaTab: e.currentTarget.dataset.tab });
  },
  insertFormulaTemplate(e) {
    const latex = e.currentTarget.dataset.latex;
    this.setData({ formulaDraft: (this.data.formulaDraft || '') + latex });
  },
  onFormulaInput(e) {
    this.setData({ formulaDraft: e.detail.value });
  },
  confirmFormula() {
    const latex = (this.data.formulaDraft || '').trim();
    if (!latex) {
      wx.showToast({ title: '请先输入或选择公式', icon: 'none' });
      return;
    }
    this.appendText(`\n$$${latex}$$\n`);
    this.setData({ showFormulaPanel: false, formulaDraft: '' });
  },

  // ===== 保存 =====
  async saveNote() {
    if (this.data.saving) return;
    const content = (this.data.content || '').trim();
    if (!content) {
      wx.showToast({ title: '内容不能为空', icon: 'none' });
      return;
    }

    this.setData({ saving: true });
    wx.showLoading({ title: '保存中...', mask: true });

    try {
      await request.post('/note/update/title', {
        noteId: this.data.noteId || '',
        title: this.data.title.trim(),
        content: content
      });
      wx.hideLoading();
      this.setData({ saving: false });
      wx.showToast({ title: this.data.isEdit ? '已保存' : '笔记创建成功', icon: 'success' });

      setTimeout(() => {
        if (this.data.isEdit) wx.navigateBack();
        else wx.switchTab({ url: '/pages/notes/notes' });
      }, 1000);
    } catch (e) {
      wx.hideLoading();
      this.setData({ saving: false });
      wx.showToast({ title: e?.msg || '保存失败', icon: 'none' });
    }
  }
});