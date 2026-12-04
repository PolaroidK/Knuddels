// Navigation zwischen markierten Zeilen der gemeldeten Inhalte.

function markedLines(logIndex)
{
    return $('#log' + logIndex + ' div.content-type-section > p').filter('.hilite, .bsf').filter(':visible');
}

export function jumpToMarkedLine(logIndex, step)
{
    var $lines = markedLines(logIndex);
    var $nav = $('.markNav[data-log="' + logIndex + '"]');

    if(!$lines.length)
        return;

    var index = ($nav.data('markIndex') ?? -1) + step;

    if(index < 0)
        index = $lines.length - 1;
    else if(index >= $lines.length)
        index = 0;

    showMarkedLine(logIndex, index);
}

export function refreshMarkMap(logIndex)
{
    var log = document.getElementById('log' + logIndex);
    var $map = $('.markMap[data-log="' + logIndex + '"]');

    if(!log || !$map.length)
        return;

    var $lines = markedLines(logIndex);
    var style = window.getComputedStyle(log);
    var padTop = parseFloat(style.paddingTop) || 0;
    var borderTop = parseFloat(style.borderTopWidth) || 0;
    var content = log.scrollHeight - padTop - (parseFloat(style.paddingBottom) || 0);
    var track = $map.height() || 1;
    var logRect = log.getBoundingClientRect();

    $map.empty();

    if(content <= 0)
        return;

    $lines.each(function(i) {
        var offset = this.getBoundingClientRect().top - logRect.top + log.scrollTop - borderTop - padTop;
        var top = Math.round((offset / content) * (track - 4));

        $map.append('<span class="markMapEntry '
                  + ($(this).hasClass('bsf') ? 'markMapBsf' : 'markMapHilite')
                  + '" data-log="' + logIndex + '" data-index="' + i + '"'
                  + ' style="top: ' + Math.max(0, Math.min(track - 4, top)) + 'px"></span>');
    });

    $('.markNav[data-log="' + logIndex + '"] .markCount').text($lines.length + ' markiert');
    $('.markNav[data-log="' + logIndex + '"]').removeData('markIndex');
}

var markMapTimer = null;

// alle Leisten neu berechnen, gebündelt
export function refreshAllMarkMaps(delay)
{
    clearTimeout(markMapTimer);

    markMapTimer = setTimeout(function() {
        $('.log').each(function(i) { refreshMarkMap(i); });
    }, delay ?? 50);
}

// springt zu einer bestimmten markierten Zeile
export function showMarkedLine(logIndex, index)
{
    var $lines = markedLines(logIndex);
    var $nav = $('.markNav[data-log="' + logIndex + '"]');
    var log = document.getElementById('log' + logIndex);

    if(!$lines.length || !log || index < 0 || index >= $lines.length)
        return;

    $nav.data('markIndex', index);

    $lines.removeClass('markCurrent');
    $lines.eq(index).addClass('markCurrent');

    var line = $lines.get(index);

    if(log.scrollHeight > log.clientHeight + 1)
        log.scrollTo({ top: line.getBoundingClientRect().top - log.getBoundingClientRect().top + log.scrollTop - (log.clientHeight / 2) + (line.offsetHeight / 2), behavior: 'smooth' });
    else
        window.scrollTo({ top: $lines.eq(index).offset().top - (window.innerHeight / 2), behavior: 'smooth' });

    $nav.find('.markCount').text((index + 1) + ' / ' + $lines.length);

    $('.markMap[data-log="' + logIndex + '"] .markMapEntry').removeClass('markMapCurrent')
        .filter('[data-index="' + index + '"]').addClass('markMapCurrent');
}

export function addMarkNavigation()
{
    $('.log').each(function(index) {
        var $controls = $(this).prev('.filter-controls');

        if(!$controls.length || $controls.find('.markNav').length)
            return;

        var $log = $(this);

        if(!$log.parent().hasClass('markMapWrapper'))
        {
            $log.wrap('<div class="markMapWrapper"></div>');
            $log.after('<div class="markMap" data-log="' + index + '"></div>');
        }

        $controls.append(
            '<div class="markNavRow">'
          + '  <span class="markNav" data-log="' + index + '">'
          + '    <a href="#" class="markPrev" title="vorherige markierte Zeile">▲</a>'
          + '    <span class="markCount">' + markedLines(index).length + ' markiert</span>'
          + '    <a href="#" class="markNext" title="nächste markierte Zeile">▼</a>'
          + '  </span>'
          + '</div>'
        );

        refreshMarkMap(index);
    });

    if(!$(document).data('markMapBound'))
    {
        $(document).data('markMapBound', true);

        $(window).on('load resize', function() { refreshAllMarkMaps(150); });
        $('.log img').on('load error', function() { refreshAllMarkMaps(150); });

        setTimeout(function() { refreshAllMarkMaps(0); }, 500);
        setTimeout(function() { refreshAllMarkMaps(0); }, 2000);
    }
}
