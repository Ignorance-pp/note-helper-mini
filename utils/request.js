// utils/request.js
const app = getApp();

const request = (options) => {
  return new Promise((resolve, reject) => {
    const token = wx.getStorageSync('token');
    
    const header = {
      'Content-Type': 'application/json',
      ...options.header
    };
    
    if (token) {
      header['Authorization'] = 'Bearer ' + token;
    }

    wx.request({
      url: app.globalData.baseUrl + options.url,
      method: options.method || 'GET',
      data: options.data,
      header: header,
      timeout: options.timeout || 30000,
      success(res) {
        console.log(`✅ 请求成功 [${options.url}]:`, res.statusCode);
        
        if (res.statusCode !== 200) {
          reject({
            code: res.statusCode,
            msg: `HTTP ${res.statusCode}`,
            data: null
          });
          return;
        }

        const data = res.data;
        console.log(`📦 响应数据 [${options.url}]:`, data);

        if (data && typeof data === 'object') {
          // 如果有 code 字段
          if (data.code !== undefined) {
            if (data.code === 200) {
              // ✅ 返回 data.data，如果没有则返回整个 data
              resolve(data.data !== undefined ? data.data : data);
            } else if (data.code === 401) {
              // ✅ 401 处理
              wx.removeStorageSync('token');
              wx.removeStorageSync('userId');
              wx.removeStorageSync('username');
              wx.showToast({ title: '登录已过期，请重新登录', icon: 'none' });
              setTimeout(() => {
                wx.reLaunch({ url: '/pages/login/login' });
              }, 1500);
              reject(data);
            } else {
              reject(data);
            }
          } else {
            // 没有 code 字段，直接当作成功数据返回
            resolve(data);
          }
        } else {
          resolve(data);
        }
      },
      fail(err) {
        console.error(`❌ 网络请求失败 [${options.url}]:`, err);
        wx.showToast({ title: '网络异常，请稍后重试', icon: 'none' });
        reject({
          code: -1,
          msg: '网络异常',
          data: null
        });
      }
    });
  });
};

// GET 请求
request.get = (url, data, options) => {
  return request({
    url,
    method: 'GET',
    data,
    ...options,
    showLoading: false
  });
};

// POST 请求
request.post = (url, data, options) => {
  return request({
    url,
    method: 'POST',
    data,
    ...options,
    showLoading: false
  });
};

// DELETE 请求
request.delete = (url, data, options) => {
  return request({
    url,
    method: 'DELETE',
    data,
    ...options,
    showLoading: false
  });
};

// upload 方法
request.upload = (url, filePath, formData, options) => {
  return new Promise((resolve, reject) => {
    const token = wx.getStorageSync('token');
    
    console.log('=== upload 请求 ===');
    console.log('URL:', url);
    console.log('Token:', token);
    console.log('formData:', formData);
    
    wx.uploadFile({
      url: app.globalData.baseUrl + url,
      filePath: filePath,
      name: 'image',
      formData: formData || {},
      header: {
        'Authorization': token ? 'Bearer ' + token : ''
      },
      success(res) {
        console.log('upload 原始响应:', res);
        console.log('upload 响应数据:', res.data);
        
        try {
          const data = JSON.parse(res.data);
          console.log('✅ 解析后的数据:', data);
          
          if (data.code !== undefined) {
            if (data.code === 200) {
              resolve(data.data !== undefined ? data.data : data);
            } else if (data.code === 401) {
              wx.removeStorageSync('token');
              wx.removeStorageSync('userId');
              wx.removeStorageSync('username');
              wx.showToast({ title: '请重新登录', icon: 'none' });
              setTimeout(() => {
                wx.reLaunch({ url: '/pages/login/login' });
              }, 1500);
              reject(data);
            } else {
              wx.showToast({ title: data.msg || '请求失败', icon: 'none' });
              reject(data);
            }
          } else {
            resolve(data);
          }
        } catch (e) {
          console.error('❌ 解析响应失败:', e);
          reject({
            code: -1,
            msg: '解析响应失败',
            data: null
          });
        }
      },
      fail(err) {
        console.error('❌ upload 网络失败:', err);
        wx.showToast({ title: '上传失败，请重试', icon: 'none' });
        reject({
          code: -1,
          msg: '上传失败',
          data: null
        });
      }
    });
  });
};

module.exports = request;