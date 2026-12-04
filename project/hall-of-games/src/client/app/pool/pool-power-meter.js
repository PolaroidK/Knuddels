// Rendert ausschließlich die sichtbare Kraftanzeige für den nächsten Stoß.
(function () {
  function create(host) {
    var meter = document.createElement('i'), fill = document.createElement('i'), label = document.createElement('span'), number = document.createElement('span');
    label.className = 'pool-power-label'; label.textContent = 'Stoßkraft'; number.className = 'pool-power-value'; number.textContent = '0 %'; number.setAttribute('aria-hidden', 'true');
    meter.className = 'pool-power-meter'; meter.setAttribute('role', 'progressbar'); meter.setAttribute('aria-label', 'Stoßkraft'); meter.setAttribute('aria-orientation', 'horizontal'); meter.setAttribute('aria-valuemin', '0'); meter.setAttribute('aria-valuemax', '100'); fill.className = 'pool-power-fill'; meter.appendChild(fill); host.appendChild(label); host.appendChild(number); host.appendChild(meter);
    return { setPower: function (value) { value = Math.max(0, Math.min(100, value)); fill.style.width = value + '%'; number.textContent = Math.round(value) + ' %'; meter.setAttribute('aria-valuenow', String(Math.round(value))); } };
  }
  window.HogPoolPowerMeter = { create: create };
}());
