// Zeichnet die gemeinsame Zielhilfe proportional in die originale Tischgeometrie.
(function () {
  function create(root, geometry) {
    var namespace = 'http://www.w3.org/2000/svg', svg = document.createElementNS(namespace, 'svg');
    function shape(tag, className) { var element = document.createElementNS(namespace, tag); element.setAttribute('class', className); svg.appendChild(element); return element; }
    var incoming = shape('line', 'pool-aim-incoming'), outgoing = shape('line', 'pool-aim-outgoing'), tangent = shape('line', 'pool-aim-tangent');
    var ghost = shape('circle', 'pool-aim-ghost'), target = shape('circle', 'pool-aim-target');
    svg.setAttribute('class', 'pool-aim-preview'); svg.setAttribute('viewBox', '0 0 ' + geometry.image.width + ' ' + geometry.image.height); svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false'); svg.style.display = 'none'; root.appendChild(svg);
    function point(value) { return { x: geometry.image.felt[0] + value.x / geometry.image.scale, y: geometry.image.felt[3] - value.y / geometry.image.scale }; }
    function line(element, from, to) {
      element.style.display = to ? '' : 'none'; if (!to) { return; }
      from = point(from); to = point(to);
      element.setAttribute('x1', from.x); element.setAttribute('y1', from.y); element.setAttribute('x2', to.x); element.setAttribute('y2', to.y);
    }
    function circle(element, value, radius) {
      element.style.display = value ? '' : 'none'; if (!value) { return; }
      value = point(value); element.setAttribute('cx', value.x); element.setAttribute('cy', value.y); element.setAttribute('r', radius / geometry.image.scale);
    }
    return { render: function (cue, aim, hidden, balls) {
      var preview = !hidden && cue && HogPoolAimGeometry.trace(cue, aim, balls || [], geometry);
      svg.style.display = preview ? '' : 'none'; if (!preview) { return; }
      line(incoming, preview.start, preview.contact); circle(ghost, preview.target && preview.contact, geometry.radius);
      circle(target, preview.target, geometry.radius * 1.12);
      line(outgoing, preview.target, preview.objectEnd); line(tangent, preview.contact, preview.cueEnd);
    } };
  }
  window.HogPoolAimRenderer = { create: create };
}());
