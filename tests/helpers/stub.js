function stub(modulePath, exports) {
  const resolved = require.resolve(modulePath);
  require.cache[resolved] = {
    id: resolved,
    filename: resolved,
    loaded: true,
    exports
  };
}

function clear(modulePaths) {
  modulePaths.forEach((modulePath) => {
    try {
      delete require.cache[require.resolve(modulePath)];
    } catch (error) {
      // The module may not have been loaded yet.
    }
  });
}

function mockRes() {
  return {
    locals: {},
    statusCode: 200,
    redirected: null,
    rendered: null,
    jsonBody: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    redirect(url) {
      this.redirected = url;
      return this;
    },
    render(view, data) {
      this.rendered = { view, data };
      return this;
    },
    json(body) {
      this.jsonBody = body;
      return this;
    }
  };
}

module.exports = {
  stub,
  clear,
  mockRes
};
