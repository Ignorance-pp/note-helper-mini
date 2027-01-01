// pages/community/community.js
const request = require('../../utils/request');
const shareStats = require('../../utils/shareStats');

const LIKE_API = '/share/like';
const FAV_API = '/share/favorite';

Page({
  data: {
    notes: [],
    filteredNotes: [],
    displayNotes: [],
    loading: true,
    loadingMore: false,
    searchKeyword: '',
    page: 1,
    size: 20,
    hasMore: true,
    currentTab: 'all'
  },

  _inited: false,
  _loadingReset: false,
  _searchTimer: null,

  onLoad(options) {
    this._inited = true;
    const tab = (options && options.tab) || 'all';
    if (['all', 'liked', 'favorite'].includes(tab)) {
      this.setData({ currentTab: tab });
    }
    this.loadCommunityNotes(true);
  },

  onShow() {
    if (!this._inited) return;
    this.applyLocalStats();
    if (!this.data.notes || this.data.notes.length === 0) {
      this.loadCommunityNotes(true);
    }
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    if (!tab || tab === this.data.currentTab) return;
    this.setData({ currentTab: tab }, () => this.filterNotes());
  },

  mergeLocalState(arr) {
    return arr.map(n => {
      const s = shareStats.getStat(n);
      const c = shareStats.getComments(n);
      return {
        ...n,
        liked: s.liked !== undefined ? s.liked : n.liked,
        favorited: s.favorited !== undefined ? s.favorited : n.favorited,
        likeCount: s.likeCount !== undefined ? Number(s.likeCount) || 0 : Number(n.likeCount || 0),
        favoriteCount: s.favoriteCount !== undefined ? Number(s.favoriteCount) || 0 : Number(n.favoriteCount || 0),
        commentCount: c.length > 0 ? c.length : Number(n.commentCount || 0)
      };
    });
  },

  applyLocalStats() {
    if (!this.data.notes.length) return;
    this.setData({
      notes: this.mergeLocalState(this.data.notes),
      filteredNotes: this.mergeLocalState(this.data.filteredNotes)
    }, () => this.computeDisplayNotes());
  },

  async loadCommunityNotes(reset) {
    if (reset && this._loadingReset) return;
    if (!reset && (this.data.loading || this.data.loadingMore)) return;
    if (!reset && !this.data.hasMore) return;

    const page = reset ? 1 : this.data.page;

    try {
      if (reset) {
        this._loadingReset = true;
        this.setData({ loading: true });
      } else {
        this.setData({ loadingMore: true });
      }

      const res = await request.get('/share/community', { page, size: this.data.size });
      const list = Array.isArray(res) ? res : [];
      const myUserId = wx.getStorageSync('userId');
      const myAvatar = wx.getStorageSync('avatar') || '';

      const formatted = list.map(note => {
        let createTime = note.createTime || '';
        let shortTime = '';
        if (createTime) {
          createTime = createTime.replace('T', ' ').substring(0, 16);
          shortTime = this.formatShortTime(createTime);
        }

        let avatarRaw =
          note.authorAvatar ||
          note.authorAvatarUrl ||
          note.avatar ||
          note.avatarUrl ||
          '';
        if (!avatarRaw && myUserId && String(note.authorId) === String(myUserId)) {
          avatarRaw = myAvatar;
        }
        const isImageAvatar = typeof avatarRaw === 'string' && /^https?:\/\//.test(avatarRaw);

        return {
          ...note,
          createTime,
          shortTime,
          avatarRaw,
          isImageAvatar,
          authorInitial: this.safeFirstChar(note.authorName),
          previewText: this.cleanPreview(note.content),
          commentCount: Number(note.commentCount || 0)
        };
      });

      const mergedNew = this.mergeLocalState(formatted);
      const allNotes = reset ? mergedNew : [...this.data.notes, ...mergedNew];

      this.setData({
        notes: allNotes,
        page: page + 1,
        hasMore: list.length >= this.data.size,
        loading: false,
        loadingMore: false
      }, () => {
        this._loadingReset = false;
        this.filterNotes();
      });
    } catch (e) {
      this._loadingReset = false;
      this.setData({ loading: false, loadingMore: false });
      wx.showToast({ title: (e && e.msg) || '加载失败', icon: 'none' });
    }
  },

  safeFirstChar(str) {
    if (typeof str !== 'string' || !str.length) return '学';
    return str.substring(0, 1).toUpperCase();
  },

  cleanPreview(content) {
    if (!content || typeof content !== 'string') return '';
    let text = this.latexToText(content);
    text = text
      .replace(/[#>*`~_]/g, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    return text.substring(0, 160);
  },

  replaceBraced(str, command, formatter) {
    let result = str;
    let guard = 0;
    while (guard < 20) {
      guard++;
      const idx = result.indexOf(command);
      if (idx === -1) break;
      let i = idx + command.length;
      while (i < result.length && /\s/.test(result[i])) i++;
      if (result[i] !== '{') {
        result = result.slice(0, idx) + result.slice(idx + command.length);
        continue;
      }
      let depth = 0, start = i, end = -1;
      for (let j = i; j < result.length; j++) {
        if (result[j] === '{') depth++;
        else if (result[j] === '}') { depth--; if (depth === 0) { end = j; break; } }
      }
      if (end === -1) break;
      const first = result.slice(start + 1, end);

      if (formatter && formatter.needTwo) {
        let k = end + 1;
        while (k < result.length && /\s/.test(result[k])) k++;
        if (result[k] === '{') {
          let depth2 = 0, end2 = -1;
          for (let j = k; j < result.length; j++) {
            if (result[j] === '{') depth2++;
            else if (result[j] === '}') { depth2--; if (depth2 === 0) { end2 = j; break; } }
          }
          if (end2 !== -1) {
            const second = result.slice(k + 1, end2);
            result = result.slice(0, idx) + formatter(first, second) + result.slice(end2 + 1);
            continue;
          }
        }
      } else {
        result = result.slice(0, idx) + (formatter ? formatter(first) : first) + result.slice(end + 1);
        continue;
      }
    }
    return result;
  },

  latexToText(input) {
    if (!input) return '';
    let str = input;
    str = str.replace(/\$\$?/g, ' ').replace(/`/g, ' ');
    str = this.replaceBraced(str, '\\frac', (a, b) => `(${this.latexToText(a)})/(${this.latexToText(b)})`);
    str = this.replaceBraced(str, '\\sqrt', (a) => `√(${this.latexToText(a)})`);
    str = this.replaceBraced(str, '\\text', (a) => this.latexToText(a));
    str = this.replaceBraced(str, '\\mathrm', (a) => this.latexToText(a));
    str = str.replace(/\\lim\s*_\s*\{([^{}]*)\}/g, (_, a) => `lim(${this.latexToText(a)})`);
    str = str.replace(/\\lim/g, 'lim');
    str = str.replace(/\^\{([^{}]*)\}/g, '^($1)');
    str = str.replace(/_\{([^{}]*)\}/g, '_($1)');
    str = str.replace(/\^([a-zA-Z0-9+\-])/g, '^$1');

    const symbols = [
      [/\\alpha/g, 'α'], [/\\beta/g, 'β'], [/\\gamma/g, 'γ'], [/\\delta/g, 'δ'],
      [/\\epsilon/g, 'ε'], [/\\theta/g, 'θ'], [/\\lambda/g, 'λ'], [/\\mu/g, 'μ'],
      [/\\pi/g, 'π'], [/\\sigma/g, 'σ'], [/\\phi/g, 'φ'], [/\\omega/g, 'ω'],
      [/\\Delta/g, 'Δ'], [/\\Omega/g, 'Ω'],
      [/\\to/g, '→'], [/\\rightarrow/g, '→'], [/\\leftarrow/g, '←'],
      [/\\infty/g, '∞'], [/\\times/g, '×'], [/\\cdot/g, '·'],
      [/\\leq/g, '≤'], [/\\geq/g, '≥'], [/\\neq/g, '≠'], [/\\approx/g, '≈'],
      [/\\sin/g, 'sin'], [/\\cos/g, 'cos'], [/\\tan/g, 'tan'],
      [/\\ln/g, 'ln'], [/\\log/g, 'log'],
      [/\\int/g, '∫'], [/\\sum/g, 'Σ'],
      [/\\left/g, ''], [/\\right/g, '']
    ];
    symbols.forEach(([re, rep]) => { str = str.replace(re, rep); });
    str = str.replace(/\\[a-zA-Z]+/g, '').replace(/[{}]/g, '');
    return str;
  },

  formatShortTime(full) {
    if (!full) return '';
    const d = new Date(full.replace(/-/g, '/'));
    if (isNaN(d.getTime())) return full.substring(0, 10);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diffDays = Math.floor((today - target) / 86400000);
    if (diffDays === 0) return '今天 ' + full.substring(11, 16);
    if (diffDays === 1) return '昨天 ' + full.substring(11, 16);
    if (diffDays > 1 && diffDays < 7) return diffDays + ' 天前';
    return full.substring(5, 16);
  },

  filterNotes() {
    const keyword = (this.data.searchKeyword || '').trim().toLowerCase();
    const allNotes = this.data.notes || [];
    let filtered = allNotes;

    if (keyword) {
      filtered = allNotes.filter(note => {
        const title = (note.title || '').toLowerCase();
        const content = (note.previewText || note.content || '').toLowerCase();
        const author = (note.authorName || '').toLowerCase();
        return title.includes(keyword) || content.includes(keyword) || author.includes(keyword);
      });
    }

    this.setData({ filteredNotes: filtered }, () => this.computeDisplayNotes());
  },

  computeDisplayNotes() {
    const tab = this.data.currentTab;
    const list = this.data.filteredNotes || [];
    let display = list;
    if (tab === 'liked') display = list.filter(n => n.liked);
    if (tab === 'favorite') display = list.filter(n => n.favorited);
    this.setData({ displayNotes: display });
  },

  updateNoteByKeys(note, patch) {
    const match = n =>
      (note.shareId && n.shareId === note.shareId) ||
      (note.shareCode && n.shareCode === note.shareCode) ||
      (note.id && n.id === note.id);
    const updater = arr => arr.map(n => (match(n) ? { ...n, ...patch } : n));
    this.setData({
      notes: updater(this.data.notes),
      filteredNotes: updater(this.data.filteredNotes)
    }, () => this.computeDisplayNotes());
  },

  async toggleLike(e) {
    const { index } = e.currentTarget.dataset;
    const target = (this.data.displayNotes || [])[index];
    if (!target) return;

    const nextLiked = !target.liked;
    const nextCount = Math.max(0, (target.likeCount || 0) + (nextLiked ? 1 : -1));

    this.updateNoteByKeys(target, { liked: nextLiked, likeCount: nextCount });
    shareStats.updateStat(target, { liked: nextLiked, likeCount: nextCount });

    try {
      await request.post(LIKE_API, { shareId: target.shareId || target.shareCode, like: nextLiked ? 1 : 0 });
    } catch (err) {}
  },

  async toggleFavorite(e) {
    const { index } = e.currentTarget.dataset;
    const target = (this.data.displayNotes || [])[index];
    if (!target) return;

    const nextFav = !target.favorited;
    const nextCount = Math.max(0, (target.favoriteCount || 0) + (nextFav ? 1 : -1));

    this.updateNoteByKeys(target, { favorited: nextFav, favoriteCount: nextCount });
    shareStats.updateStat(target, { favorited: nextFav, favoriteCount: nextCount });

    try {
      await request.post(FAV_API, { shareId: target.shareId || target.shareCode, favorite: nextFav ? 1 : 0 });
    } catch (err) {}

    wx.showToast({ title: nextFav ? '已收藏' : '已取消收藏', icon: 'none' });
  },

  handleSearchInput(e) {
    this.setData({ searchKeyword: e.detail.value });
    clearTimeout(this._searchTimer);
    this._searchTimer = setTimeout(() => this.filterNotes(), 250);
  },

  clearSearch() {
    this.setData({ searchKeyword: '' });
    this.filterNotes();
  },

  loadMore() {
    if (!this.data.hasMore || this.data.loadingMore || this.data.loading) return;
    this.loadCommunityNotes(false);
  },

  goToDetail(e) {
    const shareCode = e.currentTarget.dataset.code;
    if (!shareCode) return;
    wx.navigateTo({ url: `/pages/shared-note/shared-note?code=${shareCode}` });
  },

  goToNotes() { wx.switchTab({ url: '/pages/notes/notes' }); },

  onPullDownRefresh() {
    this.setData({ page: 1, hasMore: true });
    this.loadCommunityNotes(true).then(() => wx.stopPullDownRefresh());
  },

  onReachBottom() { this.loadMore(); },

  onShareAppMessage() {
    return { title: '学习社区 - 课堂笔记助手', path: '/pages/community/community' };
  }
});