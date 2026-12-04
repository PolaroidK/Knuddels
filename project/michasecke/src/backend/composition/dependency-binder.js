App._bindDeclaredDependencies = function() {
  var declarations = this.dependencyDeclarations || {}, app = this, methodName;
  function bind(methodName, dependencyNames) {
    var original = app[methodName], context = {};
    if (typeof original !== 'function') throw new Error('Deklarierte Methode fehlt: ' + methodName);
    for (var i = 0; i < dependencyNames.length; i++) (function(name) {
      Object.defineProperty(context, name, {
        configurable: false, enumerable: true,
        get: function() { return app[name]; }, set: function(value) { app[name] = value; }
      });
    })(dependencyNames[i]);
    app[methodName] = function() { return original.apply(context, arguments); };
  }
  for (methodName in declarations) if (Object.prototype.hasOwnProperty.call(declarations, methodName)) {
    bind(methodName, declarations[methodName]);
  }
};

App._bindDeclaredDependencies();
