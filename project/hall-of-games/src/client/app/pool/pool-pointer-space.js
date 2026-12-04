// Überträgt Zeigerpositionen auch durch eine gedrehte Gesamtansicht in Tischkoordinaten.
(function () {
  function linear(node) {
    var transform = window.getComputedStyle(node).transform, match = transform && transform.match(/^matrix(3d)?\(([^)]+)\)$/), values;
    if (!match) { return [1, 0, 0, 1]; }
    values = match[2].split(',').map(Number);
    return match[1] ? [values[0], values[1], values[4], values[5]] : values.slice(0, 4);
  }
  function point(root, event, geometry) {
    var node = root, a = 1, b = 0, c = 0, d = 1, matrix, next, rect, determinant, dx, dy, x, y;
    while (node) {
      matrix = linear(node);
      next = [matrix[0] * a + matrix[2] * b, matrix[1] * a + matrix[3] * b, matrix[0] * c + matrix[2] * d, matrix[1] * c + matrix[3] * d];
      a = next[0]; b = next[1]; c = next[2]; d = next[3]; node = node.parentElement;
    }
    rect = root.getBoundingClientRect(); determinant = a * d - b * c || 1;
    dx = event.clientX - (rect.left + rect.width / 2); dy = event.clientY - (rect.top + rect.height / 2);
    x = (root.clientWidth / 2 + (d * dx - c * dy) / determinant) / root.clientWidth * geometry.image.width;
    y = (root.clientHeight / 2 + (-b * dx + a * dy) / determinant) / root.clientHeight * geometry.image.height;
    return { x: (x - geometry.image.felt[0]) * geometry.image.scale, y: (geometry.image.felt[3] - y) * geometry.image.scale };
  }
  window.HogPoolPointerSpace = { point: point };
}());
