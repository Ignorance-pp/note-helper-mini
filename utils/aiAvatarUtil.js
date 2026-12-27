// utils/aiAvatarUtil.js
const SYS_MAP = {
  'sys_1': 'sys-blue',
  'sys_2': 'sys-purple',
  'sys_3': 'sys-orange',
  'sys_4': 'sys-green',
  'sys_5': 'sys-pink',
  'sys_6': 'sys-cyan',
  'sys_7': 'sys-red',
  'sys_8': 'sys-gold'
};

function parseAiAvatar(saved) {
  if (!saved || saved === 'default') {
    return { type: 'default', cls: 'sys-blue', url: '', style: '' };
  }
  if (SYS_MAP[saved]) {
    return { type: 'default', cls: SYS_MAP[saved], url: '', style: '' };
  }
  if (saved.startsWith('#') && saved.length === 7) {
    return { type: 'default', cls: '', url: '', style: `background: ${saved};` };
  }
  if (saved.startsWith('http') && !saved.includes('/__tmp__/')) {
    return { type: 'img', cls: '', url: saved, style: '' };
  }
  return { type: 'default', cls: 'sys-blue', url: '', style: '' };
}

module.exports = { parseAiAvatar };