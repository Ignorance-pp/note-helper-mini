// pages/shared-note/shared-note.js
const request = require('../../utils/request');
const { parseMarkdown } = require('../../utils/markdown');
const { parseAiAvatar } = require('../../utils/aiAvatarUtil');
const shareStats = require('../../utils/shareStats');

const LIKE_API = '/share/like';
const FAV_API = '/share/favorite';
const COMMENT_LIST_API = '/share/comment/list';
const COMMENT_ADD_API = '/share/comment/add';
const COMMENT_DEL_API = '/share/comment/delete';

Page({
  data: {
    loading: true,
    note: {},
    shareCode: '',
    error: '',
    showLoginTip: false,
    showAiChat: false,
    aiMessages: [],
    aiQuestion: '',
    scrollToView: '',
    isAiProcessing: false,
    liked: false,
    favorited: false,
    likeCount: 0,
    favoriteCount: 0,
    authorInitial: '学',
    isImageAvatar: false,
    avatarRaw: '',
    aiAvatarObj: { type: 'default', cls: 'sys-blue', url: '', style: '' },
    comments: [],
    commentInput: '',
    commentCount: 0,
    isSubmittingComment: false,
    currentUserId: ''
  },

  onLoad(options) {
    const token = wx.getStorageSync('token');
    if (!token) {
      this.setData({ loading: false, showLoginTip: true });
      return;
    }
    if (options.code) {
      this.setData({
        shareCode: options.code,
        currentUserId: wx.getStorageSync('userId') || ''
      });
      this.loadSharedNote(options.code);
    } else {
      this.setData({ loading: false, error: '无效的分享链接' });
    }
  },

  onShow() {
    this.refreshAiAvatar();
    this.syncLocalStats();
    this.loadLocalComments();
  },

  onUnload() {
    this.persistStats();
  },

  refreshAiAvatar() {
    const saved = wx.getStorageSync('aiAvatar') || 'default';
    this.setData({ aiAvatarObj: parseAiAvatar(saved) });
  },

  getStatTarget() {
    return { ...this.data.note, shareCode: this.data.shareCode };
  },

  persistStats() {
    const note = this.data.note || {};
    const shareId = note.shareId || this.data.shareCode;
    if (!shareId) return;

    shareStats.updateStat(this.getStatTarget(), {
      liked: this.data.liked,
      favorited: this.data.favorited,
      likeCount: this.data.likeCount,
      favoriteCount: this.data.favoriteCount,
      commentCount: this.data.commentCount
    });
  },

  syncLocalStats() {
    const s = shareStats.getStat(this.getStatTarget());
    if (!s || (s.liked === undefined && s.favorited === undefined)) return;
    this.setData({
      liked: s.liked !== undefined ? !!s.liked : this.data.liked,
      favorited: s.favorited !== undefined ? !!s.favorited : this.data.favorited,
      likeCount: s.likeCount !== undefined ? Number(s.likeCount) || 0 : this.data.likeCount,
      favoriteCount: s.favoriteCount !== undefined ? Number(s.favoriteCount) || 0 : this.data.favoriteCount,
      commentCount: s.commentCount !== undefined ? Number(s.commentCount) || 0 : this.data.commentCount
    });
  },

  safeFirstChar(str) {
    if (typeof str !== 'string' || !str.length) return '学';
    return str.substring(0, 1).toUpperCase();
  },

  async loadSharedNote(code) {
    try {
      const res = await request.get(`/share/${code}`);
      const raw = res || {};

      // 兼容后端 /share/{code} 返回结构
      const note = {
        ...raw,
        shareId: raw.shareId || raw.id,
        shareCode: raw.shareCode || code,
        title: raw.title || raw.noteTitle || '未命名笔记',
        content: raw.content || '',
        author: raw.author || raw.authorName || '匿名用户',
        authorName: raw.authorName || raw.author || '匿名用户',
        authorAvatar: raw.authorAvatar || raw.authorAvatarUrl || raw.avatar || raw.avatarUrl || ''
      };

      if (note.createTime) {
        note.createTime = String(note.createTime).replace('T', ' ').substring(0, 16);
      }

      const rawLines = (note.content || '暂无内容').split('\n').filter(line => line.trim() !== '');
      const parsedLines = rawLines.map(line => {
        const cleanLine = line.replace(/\{\{.*?\}\}/g, '').trim();
        return parseMarkdown(cleanLine);
      });
      note.parsedLines = parsedLines;

      const avatarRaw = note.authorAvatar || '';
      const isImageAvatar = typeof avatarRaw === 'string' && /^https?:\/\//.test(avatarRaw);

      const merged = shareStats.mergeNoteStat({ ...note, shareCode: code });

      this.setData({
        loading: false,
        note,
        authorInitial: this.safeFirstChar(note.authorName),
        isImageAvatar,
        avatarRaw,
        liked: merged.liked,
        favorited: merged.favorited,
        likeCount: merged.likeCount,
        favoriteCount: merged.favoriteCount,
        commentCount: merged.commentCount
      }, () => {
        this.loadComments(code);
      });
    } catch (e) {
      console.error('加载分享笔记失败', e);
      this.setData({ loading: false, error: '分享链接已过期或不存在' });
    }
  },

  loadLocalComments() {
    const list = shareStats.getComments(this.getStatTarget());
    if (list.length > 0) {
      this.setData({ comments: list, commentCount: list.length });
    }
  },

  saveLocalComments(list) {
    shareStats.saveComments(this.getStatTarget(), list);
  },

  async loadComments(code) {
    try {
      const res = await request.get(COMMENT_LIST_API, { shareCode: code || this.data.shareCode });
      const list = Array.isArray(res) ? res : [];
      if (list.length === 0) {
        this.loadLocalComments();
        return;
      }
      const normalized = list.map(c => ({
        ...c,
        createTime: c.createTime ? String(c.createTime).replace('T', ' ').substring(0, 16) : '',
        authorInitial: this.safeFirstChar(c.authorName || c.username || '学'),
        isMine: !!(c.userId && String(c.userId) === String(this.data.currentUserId))
      }));
      this.setData({ comments: normalized, commentCount: normalized.length });
      shareStats.saveComments(this.getStatTarget(), normalized);
      shareStats.updateStat(this.getStatTarget(), { commentCount: normalized.length });
    } catch (e) {
      this.loadLocalComments();
    }
  },

  handleCommentInput(e) {
    this.setData({ commentInput: e.detail.value });
  },

  async submitComment() {
    const content = (this.data.commentInput || '').trim();
    if (!content) return wx.showToast({ title: '请输入讨论内容', icon: 'none' });
    if (this.data.isSubmittingComment) return;

    this.setData({ isSubmittingComment: true });

    const username = wx.getStorageSync('username') || '我';
    const userId = wx.getStorageSync('userId') || '';
    const localComment = {
      id: 'local_' + Date.now(),
      content,
      authorName: username,
      userId,
      createTime: this.nowShort(),
      authorInitial: this.safeFirstChar(username),
      isMine: true
    };

    let added = localComment;

    try {
      const res = await request.post(COMMENT_ADD_API, {
        shareCode: this.data.shareCode,
        content
      });
      if (res && typeof res === 'object') {
        added = {
          ...res,
          createTime: res.createTime ? String(res.createTime).replace('T', ' ').substring(0, 16) : this.nowShort(),
          authorInitial: this.safeFirstChar(res.authorName || username),
          isMine: true
        };
      }
    } catch (e) {}

    const list = [...this.data.comments, added];
    this.setData({
      comments: list,
      commentCount: list.length,
      commentInput: '',
      isSubmittingComment: false
    });
    this.saveLocalComments(list);
    shareStats.updateStat(this.getStatTarget(), { commentCount: list.length });
    wx.showToast({ title: '已发表讨论', icon: 'success' });
  },

  async deleteComment(e) {
    const id = e.currentTarget.dataset.id;
    const index = e.currentTarget.dataset.index;
    if (!this.data.comments[index]) return;

    wx.showModal({
      title: '删除讨论',
      content: '确定删除这条讨论吗？',
      success: async res => {
        if (!res.confirm) return;
        try {
          await request.post(COMMENT_DEL_API, {
            shareCode: this.data.shareCode,
            commentId: id
          });
        } catch (err) {}

        const list = this.data.comments.filter((_, i) => i !== index);
        this.setData({ comments: list, commentCount: list.length });
        this.saveLocalComments(list);
        shareStats.updateStat(this.getStatTarget(), { commentCount: list.length });
        wx.showToast({ title: '已删除', icon: 'success' });
      }
    });
  },

  nowShort() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const h = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day} ${h}:${min}`;
  },

  async toggleLike() {
    const next = !this.data.liked;
    const fallbackCount = Math.max(0, (this.data.likeCount || 0) + (next ? 1 : -1));

    this.setData({ liked: next, likeCount: fallbackCount });
    shareStats.updateStat(this.getStatTarget(), { liked: next, likeCount: fallbackCount });

    try {
      const res = await request.post(LIKE_API, {
        shareId: this.data.note.shareId || this.data.shareCode,
        like: next ? 1 : 0
      });
      const serverCount = res && res.likeCount !== undefined ? Number(res.likeCount) || 0 : fallbackCount;
      const serverLiked = res && res.liked !== undefined ? !!res.liked : next;

      this.setData({ liked: serverLiked, likeCount: serverCount });
      shareStats.updateStat(this.getStatTarget(), { liked: serverLiked, likeCount: serverCount });
    } catch (e) {}
  },

  async toggleFavorite() {
    const next = !this.data.favorited;
    const fallbackCount = Math.max(0, (this.data.favoriteCount || 0) + (next ? 1 : -1));

    this.setData({ favorited: next, favoriteCount: fallbackCount });
    shareStats.updateStat(this.getStatTarget(), { favorited: next, favoriteCount: fallbackCount });

    try {
      const res = await request.post(FAV_API, {
        shareId: this.data.note.shareId || this.data.shareCode,
        favorite: next ? 1 : 0
      });
      const serverCount = res && res.favoriteCount !== undefined ? Number(res.favoriteCount) || 0 : fallbackCount;
      const serverFavorited = res && res.favorited !== undefined ? !!res.favorited : next;

      this.setData({ favorited: serverFavorited, favoriteCount: serverCount });
      shareStats.updateStat(this.getStatTarget(), { favorited: serverFavorited, favoriteCount: serverCount });
    } catch (e) {}

    wx.showToast({ title: next ? '已收藏' : '已取消收藏', icon: 'none' });
  },

  goToLogin() { wx.reLaunch({ url: '/pages/login/login' }); },
  goToHome() { wx.switchTab({ url: '/pages/index/index' }); },

  toggleAiChat() {
    this.refreshAiAvatar();
    this.setData({ showAiChat: !this.data.showAiChat });
  },
  closeAiChat() { this.setData({ showAiChat: false }); },
  handleAiInput(e) { this.setData({ aiQuestion: e.detail.value }); },

  async askAi() {
    const q = this.data.aiQuestion.trim();
    if (!q) return wx.showToast({ title: '请输入问题', icon: 'none' });
    if (this.data.isAiProcessing) return;

    let msgs = [...this.data.aiMessages];
    msgs.push({ type: 'user', content: q });
    this.setData({
      aiMessages: msgs,
      aiQuestion: '',
      isAiProcessing: true,
      scrollToView: `msg-${msgs.length - 1}`
    });

    wx.showLoading({ title: 'AI思考中...', mask: true });
    try {
      const noteTitle = this.data.note.title || '无标题';
      const noteContent = this.data.note.content || '';
      const promptWithContext = `【当前阅读的笔记内容】\n标题：${noteTitle}\n正文：${noteContent}\n\n【用户提问】${q}`;
      const res = await request.post('/rag/ask', {
        question: promptWithContext,
        noteId: '',
        userId: wx.getStorageSync('userId') || '1'
      });
      wx.hideLoading();
      const answer = typeof res === 'object' ? res.content : res;
      msgs = [...this.data.aiMessages];
      msgs.push({
        type: 'ai',
        content: answer || 'AI 暂时无法回答',
        parsedContent: parseMarkdown(answer || '')
      });
      this.setData({
        aiMessages: msgs,
        isAiProcessing: false,
        scrollToView: `msg-${msgs.length - 1}`
      });
    } catch (e) {
      wx.hideLoading();
      this.setData({ isAiProcessing: false });
      wx.showToast({ title: 'AI 提问失败', icon: 'none' });
    }
  },

  onShareAppMessage() {
    if (this.data.shareCode) {
      return {
        title: `${this.data.note.title || '分享的笔记'}`,
        path: `/pages/shared-note/shared-note?code=${this.data.shareCode}`
      };
    }
    return { title: '课堂笔记助手', path: '/pages/index/index' };
  }
});